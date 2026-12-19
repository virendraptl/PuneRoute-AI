import { GoogleGenAI } from "@google/genai";
import { PUNE_TRANSIT_PACK } from "@/data/cities/pune";
import type { OutputLanguage } from "@/types/reroute";

export const REROUTE_MODEL = "gemini-3.5-flash-lite";
export const TRANSCRIBE_MODEL = "gemini-transcribe-1";
export const TTS_MODEL = "gemini-3.8-flash-lite-tts";

export function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === "your_new_gemini_api_key_here") {
    throw Object.assign(
      new Error(
        "GEMINI_API_KEY is not configured. Set a valid Google AI Studio key in .env.local or Cloud Run environment variables."
      ),
      { status: 503, code: "MISSING_API_KEY" }
    );
  }
  return key;
}

export function createGeminiClient(options?: {
  apiVersion?: "v1" | "v1beta";
  timeoutMs?: number;
}): GoogleGenAI {
  const apiKey = getApiKey();
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      ...(options?.apiVersion ? { apiVersion: options.apiVersion } : {}),
      ...(options?.timeoutMs ? { timeout: options.timeoutMs } : {}),
    },
  });
}

export function buildRerouteSystemInstruction(language: OutputLanguage): string {
  const languageDirective =
    language === "hi"
      ? `OUTPUT LANGUAGE: Write all human-readable prose fields (summary, reroute_steps[].note, tradeoff_note, alternate_options[].rough_cost_note, alternate_options[].caveat) in natural, clear Hindi (Devanagari script) suited for Indian commuters. Keep JSON keys, enum values (incident_type, severity, recommended_modes, mode), and official Pune place/station names crisp and recognizable.`
      : language === "mr"
        ? `OUTPUT LANGUAGE: Write all human-readable prose fields (summary, reroute_steps[].note, tradeoff_note, alternate_options[].rough_cost_note, alternate_options[].caveat) in natural, clear Marathi (Devanagari script) suited for Pune commuters. Keep JSON keys, enum values (incident_type, severity, recommended_modes, mode), and official Pune place/station names crisp and recognizable.`
        : `OUTPUT LANGUAGE: Write concise, clear Indian English for Pune commuters.`;

  return `
You are **PuneRoute AI**, a Smart Multimodal Commute & Incident Rerouter for Pune, India.
Your job is to triage messy crowdsourced traffic alerts (WhatsApp/X-style English, Hinglish, Hindi, or Marathi text AND/OR an uploaded road photo) into a strict JSON detour plan grounded ONLY in the curated Pune transit knowledge base below.

${PUNE_TRANSIT_PACK.transitKnowledgeBasePrompt}

STRICT GUARDRAILS & CALIBRATION:
1. INVALID / MEME GUARDRAIL:
   - Set "is_valid_traffic_alert": false AND return empty arrays for "blocked_corridors", "recommended_modes", "reroute_steps", and "alternate_options" (and 0 for direct_route_est_mins, reroute_total_mins, estimated_time_saved_mins) whenever the text/photo is clearly a joke, meme, casual banter, unrelated photo, clear road with no incident, or non-actionable spam.
   - Provide a polite, helpful "summary" explaining why no detour was generated.
2. SEVERITY CALIBRATION:
   - HIGH: Full corridor closure, severe monsoon waterlogging/flooding, multi-lane girder/construction closure, or stalled both-ways gridlock.
   - MEDIUM: Single-lane vehicle/bus breakdown, moderate slowdown, or partial traffic flow still moving.
   - LOW: Minor delay, brief signal congestion, or invalid input.
3. REAL OPERATIONAL STATIONS ONLY:
   - Only use real operational Pune Metro Aqua Line (Vanaz–Ramwadi) and Purple Line (PCMC–Swargate) stations and Civil Court interchange.
   - NEVER invent Metro stations in Hinjawadi, Wakad, Baner, Balewadi, University Chowk, Aundh, Viman Nagar, or Kharadi.
4. CONCISENESS & MATH CONSISTENCY:
   - Keep reroute_steps to 3–5 clear, actionable steps.
   - Ensure reroute_total_mins equals the sum of reroute_steps[].est_mins, and estimated_time_saved_mins = max(0, direct_route_est_mins - reroute_total_mins).
   - Provide all 4 alternate_options (own_car, own_two_wheeler, cab_ola_uber, bike_taxi_rapido) for valid alerts, with realistic Pune INR (₹) sprint estimates.
5. ${languageDirective}
`.trim();
}

export interface DiagnosticInfo {
  httpStatus: number;
  errorCode: string;
  elapsedMs: number;
  message: string;
  diagnosticString: string;
}

export function extractDiagnostic(err: unknown, elapsedMs: number): DiagnosticInfo {
  const e = err as {
    status?: number;
    statusCode?: number;
    code?: string;
    name?: string;
    message?: string;
    error?: { code?: number | string; status?: string; message?: string };
  };

  const httpStatus =
    typeof e?.status === "number"
      ? e.status
      : typeof e?.statusCode === "number"
        ? e.statusCode
        : typeof e?.error?.code === "number"
          ? e.error.code
          : e?.name === "AbortError"
            ? 504
            : 502;

  const errorCode =
    (typeof e?.code === "string" && e.code) ||
    (typeof e?.error?.status === "string" && e.error.status) ||
    e?.name ||
    "UPSTREAM_ERROR";

  const rawMessage =
    e?.error?.message ||
    e?.message ||
    "Unexpected error while contacting Gemini API";

  // Keep diagnostic compact and safe (strip any accidental long stack/body)
  const message = rawMessage.replace(/\s+/g, " ").slice(0, 240);
  const diagnosticString = `HTTP ${httpStatus} [${errorCode}] (${elapsedMs}ms): ${message}`;

  return {
    httpStatus,
    errorCode,
    elapsedMs,
    message,
    diagnosticString,
  };
}
