import { NextResponse } from "next/server";
import { z } from "zod";
import { PUNE_TRANSIT_PACK } from "@/data/cities/pune";
import {
  TRANSCRIBE_MODEL,
  createGeminiClient,
  extractDiagnostic,
} from "@/lib/gemini";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

const MAX_AUDIO_BASE64_CHARS = 8_000_000; // ~6 MB audio clip

const TranscribeBodySchema = z.object({
  audioBase64: z.string().min(20).max(MAX_AUDIO_BASE64_CHARS),
  mimeType: z.string().min(5).max(80).default("audio/webm"),
  language: z.enum(["en", "hi", "mr", "auto"]).default("auto"),
});

function normalizeAudioMime(rawMime: string): string {
  // Strip codec parameters like "audio/webm;codecs=opus" -> "audio/webm"
  const base = rawMime.split(";")[0]?.trim().toLowerCase() || "audio/webm";
  const allowed = new Set([
    "audio/webm",
    "audio/wav",
    "audio/mp3",
    "audio/mpeg",
    "audio/mp4",
    "audio/ogg",
    "audio/flac",
    "audio/aac",
  ]);
  return allowed.has(base) ? base : "audio/webm";
}

export async function POST(request: Request) {
  const startedAt = Date.now();

  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`transcribe:${ip}`);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: "Too many voice requests. Please wait a moment.",
          diagnostic: `HTTP 429 [RATE_LIMITED] (${Date.now() - startedAt}ms)`,
        },
        { status: 429 }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON body." },
        { status: 400 }
      );
    }

    const parsed = TranscribeBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid audio payload. Please record a short voice alert (under 45s).",
          diagnostic: `HTTP 400 [VALIDATION_ERROR] (${Date.now() - startedAt}ms)`,
        },
        { status: 400 }
      );
    }

    const { audioBase64, mimeType, language } = parsed.data;
    const cleanMime = normalizeAudioMime(mimeType);

    // Language hints help code-switched Pune commuters (Marathi / Hindi / English)
    const languageCodes =
      language === "mr"
        ? ["mr-IN", "en-IN"]
        : language === "hi"
          ? ["hi-IN", "en-IN"]
          : language === "en"
            ? ["en-IN", "hi-IN", "mr-IN"]
            : []; // empty = automatic language detection across 93 languages

    const client = createGeminiClient({
      apiVersion: "v1beta",
      timeoutMs: 25_000,
    });

    const interaction = await client.interactions.create({
      model: TRANSCRIBE_MODEL,
      input: [
        {
          type: "audio",
          data: audioBase64,
          mime_type: cleanMime,
        },
      ],
      generation_config: {
        transcription_config: {
          mode: "smart",
          custom_vocabulary: PUNE_TRANSIT_PACK.customVocabulary,
          ...(languageCodes.length > 0 ? { language_codes: languageCodes } : {}),
        },
      },
      store: false,
    });

    const transcript = (interaction.output_text ?? "").trim();
    const elapsedMs = Date.now() - startedAt;

    if (!transcript) {
      return NextResponse.json(
        {
          transcript: "",
          model: TRANSCRIBE_MODEL,
          elapsedMs,
          warning: "No speech detected in the recording. Please speak clearly and try again.",
        },
        { status: 200 }
      );
    }

    return NextResponse.json(
      {
        transcript,
        model: TRANSCRIBE_MODEL,
        elapsedMs,
      },
      { status: 200 }
    );
  } catch (err) {
    const elapsedMs = Date.now() - startedAt;
    const diag = extractDiagnostic(err, elapsedMs);
    console.error("[/api/transcribe] Failed:", diag);
    return NextResponse.json(
      {
        error: "Voice transcription failed. You can still type or paste your traffic alert.",
        diagnostic: diag.diagnosticString,
      },
      { status: diag.httpStatus >= 400 && diag.httpStatus < 600 ? diag.httpStatus : 502 }
    );
  }
}
