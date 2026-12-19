import { NextResponse } from "next/server";
import { z } from "zod";
import { DEMO_FALLBACK_RESPONSES, matchDemoPreset } from "@/data/presets";
import {
  REROUTE_MODEL,
  buildRerouteSystemInstruction,
  createGeminiClient,
  extractDiagnostic,
} from "@/lib/gemini";
import { buildRerouteCacheKey, rerouteLruCache } from "@/lib/lru-cache";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  REROUTE_JSON_SCHEMA,
  RerouteResultSchema,
  normalizeRerouteResult,
} from "@/lib/schema";
import type { OutputLanguage, RerouteApiResponse } from "@/types/reroute";

export const runtime = "nodejs";

const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BASE64_CHARS = 5_500_000; // ~4 MB decoded

const GeoPointSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  label: z.string().max(140).optional(),
});

const RequestBodySchema = z.object({
  origin: z.string().trim().max(180).default(""),
  destination: z.string().trim().max(180).default(""),
  originCoords: GeoPointSchema.optional(),
  destinationCoords: GeoPointSchema.optional(),
  incidentLocation: z.string().trim().max(180).optional(),
  incidentCoords: GeoPointSchema.optional(),
  departureTime: z.string().trim().max(32).default("18:30"),
  alertText: z.string().trim().max(1500).default(""),
  language: z.enum(["en", "hi", "mr"]).default("en"),
  imageBase64: z.string().max(MAX_IMAGE_BASE64_CHARS).optional(),
  imageMimeType: z.string().optional(),
  bypassCache: z.boolean().optional(),
  presetId: z.string().max(64).optional(),
});

export async function POST(request: Request) {
  const startedAt = Date.now();

  try {
    // 1. Lightweight per-IP rate limiting for public Cloud Run safety
    const ip = getClientIp(request);
    const rate = checkRateLimit(`reroute:${ip}`);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: "Too many requests. Please wait a moment before trying again.",
          diagnostic: `HTTP 429 [RATE_LIMITED] (${Date.now() - startedAt}ms): Retry after ${rate.retryAfterSec}s`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSec) },
        }
      );
    }

    // 2. Parse & validate request JSON
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        {
          error: "Invalid JSON request body.",
          diagnostic: `HTTP 400 [INVALID_JSON] (${Date.now() - startedAt}ms): Could not parse request body`,
        },
        { status: 400 }
      );
    }

    const parsed = RequestBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid request parameters.",
          diagnostic: `HTTP 400 [VALIDATION_ERROR] (${Date.now() - startedAt}ms): ${parsed.error.issues[0]?.message ?? "Check inputs"}`,
        },
        { status: 400 }
      );
    }

    const {
      origin,
      destination,
      originCoords,
      destinationCoords,
      incidentLocation,
      incidentCoords,
      departureTime,
      alertText,
      language,
      imageBase64,
      imageMimeType,
      bypassCache,
      presetId,
    } = parsed.data;

    if (!alertText && !imageBase64) {
      return NextResponse.json(
        {
          error: "Please enter a traffic alert, record a voice alert, or upload a road photo.",
          diagnostic: `HTTP 400 [EMPTY_ALERT] (${Date.now() - startedAt}ms): Both alertText and image are empty`,
        },
        { status: 400 }
      );
    }

    if (imageBase64) {
      if (!imageMimeType || !ALLOWED_IMAGE_MIMES.has(imageMimeType)) {
        return NextResponse.json(
          {
            error: "Unsupported image type. Please upload JPEG, PNG, or WebP.",
            diagnostic: `HTTP 400 [UNSUPPORTED_IMAGE] (${Date.now() - startedAt}ms): MIME=${imageMimeType ?? "none"}`,
          },
          { status: 400 }
        );
      }
    }

    const effectiveOrigin = origin || "Infer origin from traffic alert";
    const effectiveDestination = destination || "Infer destination from traffic alert";

    const fmtCoord = (c?: { lat: number; lng: number }) =>
      c ? `${c.lat.toFixed(4)},${c.lng.toFixed(4)}` : "";

    const coordsFingerprint = [
      fmtCoord(originCoords),
      fmtCoord(destinationCoords),
      fmtCoord(incidentCoords),
    ].join(";");

    // 3. Check in-memory LRU cache (only for non-fallback responses, skipped on Retry Live Analysis)
    const cacheKey = buildRerouteCacheKey({
      origin: effectiveOrigin,
      destination: effectiveDestination,
      incidentLocation: incidentLocation || "",
      coordsFingerprint,
      departureTime,
      alertText,
      language,
      imageBase64,
    });

    if (!bypassCache) {
      const hit = rerouteLruCache.get(cacheKey);
      if (hit) {
        const elapsedMs = Date.now() - startedAt;
        const responsePayload: RerouteApiResponse = {
          data: hit.value,
          meta: {
            source: "lru_cache",
            model: REROUTE_MODEL,
            elapsedMs,
            language,
            cachedAt: hit.cachedAt,
          },
        };
        return NextResponse.json(responsePayload, { status: 200 });
      }
    }

    // 4. Call Gemini 3.5 Flash-Lite via Interactions API with strict JSON schema
    try {
      const client = createGeminiClient({ timeoutMs: 25_000 });
      const systemInstruction = buildRerouteSystemInstruction(language as OutputLanguage);

      const userPrompt = [
        `Origin: ${effectiveOrigin}${originCoords ? ` (GPS: ${originCoords.lat.toFixed(5)}, ${originCoords.lng.toFixed(5)})` : ""}`,
        `Destination: ${effectiveDestination}${destinationCoords ? ` (GPS: ${destinationCoords.lat.toFixed(5)}, ${destinationCoords.lng.toFixed(5)})` : ""}`,
        incidentLocation || incidentCoords
          ? `Exact Blocked / Incident Location: ${incidentLocation || "Pinned coordinates"}${incidentCoords ? ` (GPS: ${incidentCoords.lat.toFixed(5)}, ${incidentCoords.lng.toFixed(5)})` : ""}`
          : "",
        `Departure Time: ${departureTime || "18:30"} (Pune IST)`,
        `Crowdsourced Traffic Alert Text: ${alertText || "(No text — analyze the attached road photo)"}`,
        imageBase64
          ? "An optional road photo is attached. Inspect it for flooding, breakdowns, lane closures, or confirm if it is unrelated/meme."
          : "",
        "Return strict JSON matching the schema.",
      ]
        .filter(Boolean)
        .join("\n");

      const inputParts: Array<
        | { type: "text"; text: string }
        | { type: "image"; data: string; mime_type: string }
      > = [{ type: "text", text: userPrompt }];

      if (imageBase64 && imageMimeType) {
        inputParts.push({
          type: "image",
          data: imageBase64,
          mime_type: imageMimeType,
        });
      }

      const interaction = await client.interactions.create({
        model: REROUTE_MODEL,
        system_instruction: systemInstruction,
        input: inputParts,
        generation_config: {
          thinking_level: "minimal",
          max_output_tokens: 1400,
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: REROUTE_JSON_SCHEMA as unknown as Record<string, unknown>,
        },
        store: false,
      });

      const rawOutput = interaction.output_text?.trim();
      if (!rawOutput) {
        throw Object.assign(new Error("Gemini returned an empty response body."), {
          status: 502,
          code: "EMPTY_MODEL_OUTPUT",
        });
      }

      const parsedJson = JSON.parse(rawOutput);
      const validated = RerouteResultSchema.parse(parsedJson);
      const normalized = normalizeRerouteResult(validated);

      // Cache successful live response in LRU (never cache demo fallbacks)
      rerouteLruCache.set(cacheKey, normalized);

      const elapsedMs = Date.now() - startedAt;
      const responsePayload: RerouteApiResponse = {
        data: normalized,
        meta: {
          source: "live",
          model: REROUTE_MODEL,
          elapsedMs,
          language,
        },
      };

      return NextResponse.json(responsePayload, { status: 200 });
    } catch (sdkError) {
      const elapsedMs = Date.now() - startedAt;
      const diag = extractDiagnostic(sdkError, elapsedMs);

      console.error("[/api/reroute] Live Gemini call failed:", {
        httpStatus: diag.httpStatus,
        errorCode: diag.errorCode,
        elapsedMs: diag.elapsedMs,
        message: diag.message,
      });

      // Serve DEMO_FALLBACK_RESPONSES if request matches a sprint preset (and DO NOT cache in LRU)
      const matchedPreset = matchDemoPreset(origin, destination, alertText, presetId);
      if (matchedPreset && !imageBase64) {
        const fallbackData = DEMO_FALLBACK_RESPONSES[matchedPreset.id];
        if (fallbackData) {
          const fallbackPayload: RerouteApiResponse = {
            data: fallbackData,
            meta: {
              source: "demo_fallback",
              model: REROUTE_MODEL,
              elapsedMs,
              language,
              presetId: matchedPreset.id,
              diagnostic: diag.diagnosticString,
            },
          };
          return NextResponse.json(fallbackPayload, { status: 200 });
        }
      }

      return NextResponse.json(
        {
          error:
            "Live Gemini analysis failed for this custom route. Check your API key or try again.",
          diagnostic: diag.diagnosticString,
        },
        { status: diag.httpStatus >= 400 && diag.httpStatus < 600 ? diag.httpStatus : 502 }
      );
    }
  } catch (fatalError) {
    const elapsedMs = Date.now() - startedAt;
    const diag = extractDiagnostic(fatalError, elapsedMs);
    console.error("[/api/reroute] Unhandled route error:", diag);
    return NextResponse.json(
      {
        error: "Unexpected server error while processing reroute request.",
        diagnostic: diag.diagnosticString,
      },
      { status: 500 }
    );
  }
}
