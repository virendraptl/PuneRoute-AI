import { NextResponse } from "next/server";
import { z } from "zod";
import { TTS_MODEL, createGeminiClient, extractDiagnostic } from "@/lib/gemini";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

const TtsBodySchema = z.object({
  text: z.string().trim().min(5).max(1200),
  language: z.enum(["en", "hi", "mr"]).default("en"),
});

export async function POST(request: Request) {
  const startedAt = Date.now();

  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`tts:${ip}`);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: "Too many audio read-aloud requests. Please wait a moment.",
          diagnostic: `HTTP 429 [RATE_LIMITED] (${Date.now() - startedAt}ms)`,
        },
        { status: 429 }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    const parsed = TtsBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid TTS text payload.",
          diagnostic: `HTTP 400 [VALIDATION_ERROR] (${Date.now() - startedAt}ms)`,
        },
        { status: 400 }
      );
    }

    const { text, language } = parsed.data;
    const styleHint =
      language === "mr"
        ? "Clear, warm, helpful Marathi commuter transit announcement at a steady pace"
        : language === "hi"
          ? "Clear, warm, helpful Hindi commuter transit announcement at a steady pace"
          : "Clear, calm, helpful Indian English commuter transit announcement at a steady pace";

    const client = createGeminiClient({
      apiVersion: "v1beta",
      timeoutMs: 25_000,
    });

    const interaction = await client.interactions.create({
      model: TTS_MODEL,
      input: [
        {
          type: "user_input",
          content: [
            {
              type: "text",
              text,
              annotations: [
                {
                  type: "speech_metadata",
                  style: styleHint,
                },
              ],
            },
          ],
        },
      ],
      response_format: {
        type: "audio",
        mime_type: "audio/wav",
      },
      generation_config: {
        speech_config: [{ voice: "Kore" }],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    const elapsedMs = Date.now() - startedAt;

    if (!audio?.data) {
      throw Object.assign(new Error("TTS model returned no audio data."), {
        status: 502,
        code: "EMPTY_TTS_AUDIO",
      });
    }

    return NextResponse.json(
      {
        audioBase64: audio.data,
        mimeType: audio.mime_type || "audio/wav",
        model: TTS_MODEL,
        elapsedMs,
      },
      { status: 200 }
    );
  } catch (err) {
    const elapsedMs = Date.now() - startedAt;
    const diag = extractDiagnostic(err, elapsedMs);
    console.error("[/api/tts] Failed:", diag);
    return NextResponse.json(
      {
        error: "Could not synthesize voice read-aloud right now.",
        diagnostic: diag.diagnosticString,
      },
      { status: diag.httpStatus >= 400 && diag.httpStatus < 600 ? diag.httpStatus : 502 }
    );
  }
}
