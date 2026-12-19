import type { OutputLanguage, RerouteResult } from "@/types/reroute";

export interface CompressedImage {
  base64: string;
  mimeType: string;
  previewUrl: string;
  originalKb: number;
  compressedKb: number;
  fileName: string;
}

export async function compressImageFile(file: File): Promise<CompressedImage> {
  const originalKb = Math.max(1, Math.round(file.size / 1024));

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid or corrupted image file."));
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Browser canvas unavailable for image compression."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        const mimeType = "image/jpeg";
        const compressedDataUrl = canvas.toDataURL(mimeType, 0.82);
        const base64 = compressedDataUrl.split(",")[1] || "";
        const compressedKb = Math.max(1, Math.round((base64.length * 3) / 4 / 1024));

        resolve({
          base64,
          mimeType,
          previewUrl: compressedDataUrl,
          originalKb,
          compressedKb,
          fileName: file.name,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

const RETRYABLE_STATUSES = new Set([502, 503, 504]);

export interface FetchWithRetryResult<T> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
  diagnostic?: string;
  elapsedMs: number;
  attempts: number;
}

/**
 * Forwards caller AbortSignal, enforces a 30000ms per-attempt timeout,
 * and retries once after 500ms backoff on timeout, network error, or 502/503/504.
 */
export async function fetchJsonWithRetry<T>(
  url: string,
  payload: unknown,
  options?: {
    signal?: AbortSignal;
    timeoutMs?: number;
    maxRetries?: number;
    backoffMs?: number;
  }
): Promise<FetchWithRetryResult<T>> {
  const timeoutMs = options?.timeoutMs ?? 30_000;
  const maxRetries = options?.maxRetries ?? 1;
  const backoffMs = options?.backoffMs ?? 500;
  const overallStart = performance.now();

  let lastStatus = 0;
  let lastError = "Network request failed";
  let lastDiagnostic = "";

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (options?.signal?.aborted) {
      return {
        ok: false,
        status: 499,
        error: "Request cancelled.",
        diagnostic: `HTTP 499 [CLIENT_ABORTED] (${Math.round(performance.now() - overallStart)}ms): Cancelled by user`,
        elapsedMs: Math.round(performance.now() - overallStart),
        attempts: attempt + 1,
      };
    }

    const attemptStart = performance.now();
    const attemptController = new AbortController();
    let timedOut = false;

    const onParentAbort = () => attemptController.abort();
    options?.signal?.addEventListener("abort", onParentAbort, { once: true });

    const timeoutId = setTimeout(() => {
      timedOut = true;
      attemptController.abort();
    }, timeoutMs);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: attemptController.signal,
      });

      clearTimeout(timeoutId);
      options?.signal?.removeEventListener("abort", onParentAbort);

      const attemptElapsed = Math.round(performance.now() - attemptStart);
      lastStatus = response.status;

      let parsedBody: Record<string, unknown> | null = null;
      const contentType = response.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        parsedBody = (await response.json()) as Record<string, unknown>;
      } else {
        const text = await response.text();
        parsedBody = {
          error: `Non-JSON response (HTTP ${response.status})`,
          diagnostic: `HTTP ${response.status} [NON_JSON] (${attemptElapsed}ms): ${text.slice(0, 140)}`,
        };
      }

      if (response.ok) {
        return {
          ok: true,
          status: response.status,
          data: parsedBody as T,
          elapsedMs: Math.round(performance.now() - overallStart),
          attempts: attempt + 1,
        };
      }

      lastError = String(parsedBody?.error || `Request failed with HTTP ${response.status}`);
      lastDiagnostic = String(
        parsedBody?.diagnostic ||
          `HTTP ${response.status} [API_ERROR] (${attemptElapsed}ms): ${lastError}`
      );

      console.error("[PuneRoute client] API error:", {
        url,
        attempt: attempt + 1,
        status: response.status,
        elapsedMs: attemptElapsed,
        diagnostic: lastDiagnostic,
      });

      if (RETRYABLE_STATUSES.has(response.status) && attempt < maxRetries) {
        await sleep(backoffMs, options?.signal);
        continue;
      }

      return {
        ok: false,
        status: response.status,
        error: lastError,
        diagnostic: lastDiagnostic,
        elapsedMs: Math.round(performance.now() - overallStart),
        attempts: attempt + 1,
      };
    } catch (err) {
      clearTimeout(timeoutId);
      options?.signal?.removeEventListener("abort", onParentAbort);

      const attemptElapsed = Math.round(performance.now() - attemptStart);

      if (options?.signal?.aborted) {
        return {
          ok: false,
          status: 499,
          error: "Request cancelled.",
          diagnostic: `HTTP 499 [CLIENT_ABORTED] (${attemptElapsed}ms): Cancelled by user`,
          elapsedMs: Math.round(performance.now() - overallStart),
          attempts: attempt + 1,
        };
      }

      const code = timedOut ? "CLIENT_TIMEOUT" : "NETWORK_ERROR";
      const message = timedOut
        ? `Request timed out after ${timeoutMs}ms`
        : err instanceof Error
          ? err.message
          : "Network error";

      lastStatus = timedOut ? 504 : 0;
      lastError = message;
      lastDiagnostic = `HTTP ${lastStatus || "NET"} [${code}] (${attemptElapsed}ms): ${message}`;

      console.error("[PuneRoute client] Fetch exception:", {
        url,
        attempt: attempt + 1,
        code,
        elapsedMs: attemptElapsed,
        message,
      });

      if (attempt < maxRetries) {
        await sleep(backoffMs, options?.signal);
        continue;
      }

      return {
        ok: false,
        status: lastStatus,
        error: lastError,
        diagnostic: lastDiagnostic,
        elapsedMs: Math.round(performance.now() - overallStart),
        attempts: attempt + 1,
      };
    }
  }

  return {
    ok: false,
    status: lastStatus,
    error: lastError,
    diagnostic: lastDiagnostic,
    elapsedMs: Math.round(performance.now() - overallStart),
    attempts: maxRetries + 1,
  };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const id = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(id);
        resolve();
      },
      { once: true }
    );
  });
}

const MODE_LABELS: Record<string, string> = {
  auto: "Auto",
  pune_metro: "Pune Metro",
  pmpml_bus: "PMPML Bus",
  walk: "Walk",
  cab: "Cab",
};

export function buildWhatsAppShareText(
  result: RerouteResult,
  origin: string,
  destination: string,
  departureTime: string
): string {
  if (!result.is_valid_traffic_alert) {
    return `PuneRoute AI: ${result.summary}`;
  }

  const lines: string[] = [
    `*PuneRoute AI — Multimodal Detour Alert*`,
    `Route: ${origin || "Pune"} -> ${destination || "Destination"} (${departureTime})`,
    `Severity: *${result.severity}* (${result.incident_type.toUpperCase()}) | Est. Saved: *~${result.estimated_time_saved_mins} mins*`,
    "",
    result.summary,
    "",
    `*Recommended Steps (${result.reroute_total_mins} mins vs ~${result.direct_route_est_mins} mins direct):*`,
  ];

  for (const s of result.reroute_steps) {
    const modeLabel = MODE_LABELS[s.mode] ?? s.mode;
    lines.push(`${s.step}. [${modeLabel}] ${s.from} -> ${s.to} (~${s.est_mins}m) — ${s.note}`);
  }

  lines.push("");
  lines.push(`Note: ${result.tradeoff_note}`);
  lines.push(`_(Curated Pune sprint sample data, not live GTFS/Maps telemetry)_`);

  return lines.join("\n");
}

export function buildTtsReadAloudScript(
  result: RerouteResult,
  origin: string,
  destination: string,
  language: OutputLanguage
): string {
  if (!result.is_valid_traffic_alert) {
    return result.summary;
  }

  if (language === "hi") {
    const stepLines = result.reroute_steps
      .map(
        (s) =>
          `कदम ${s.step}: ${s.from} से ${s.to}, लगभग ${s.est_mins} मिनट। ${s.note}`
      )
      .join(" ");
    return `पुणे रूट एआई अपडेट। ${result.summary} कुल अनुमानित समय ${result.reroute_total_mins} मिनट, जिससे लगभग ${result.estimated_time_saved_mins} मिनट बच सकते हैं। ${stepLines}`.slice(
      0,
      1150
    );
  }

  if (language === "mr") {
    const stepLines = result.reroute_steps
      .map(
        (s) =>
          `टप्पा ${s.step}: ${s.from} ते ${s.to}, सुमारे ${s.est_mins} मिनिटे. ${s.note}`
      )
      .join(" ");
    return `पुणे रूट एआय अपडेट. ${result.summary} एकूण अंदाजे वेळ ${result.reroute_total_mins} मिनिटे, ज्यामुळे सुमारे ${result.estimated_time_saved_mins} मिनिटे वाचू शकतात. ${stepLines}`.slice(
      0,
      1150
    );
  }

  const stepLines = result.reroute_steps
    .map((s) => `Step ${s.step}: ${s.from} to ${s.to}, about ${s.est_mins} minutes. ${s.note}`)
    .join(" ");

  return `PuneRoute AI update for ${origin || "your trip"} to ${destination || "your destination"}. Severity ${result.severity}. ${result.summary} Estimated time saved is ${result.estimated_time_saved_mins} minutes. ${stepLines}`.slice(
    0,
    1150
  );
}

/**
 * Parses direct "lat, lng" strings OR Google Maps URLs containing @lat,lng, ?q=lat,lng, or !3dlat!4dlng.
 */
export function parseCoordinatesInput(
  raw: string
): { lat: number; lng: number } | null {
  const text = raw.trim();
  if (!text) return null;

  // 1. Google Maps !3dLAT!4dLNG pattern (exact place pin in full Google Maps URLs)
  const bangMatch = text.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (bangMatch) {
    const lat = Number(bangMatch[1]);
    const lng = Number(bangMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  // 2. Google Maps @LAT,LNG or ?q=LAT,LNG pattern
  const atMatch = text.match(/(?:@|[?&](?:q|ll)=)(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    const lat = Number(atMatch[1]);
    const lng = Number(atMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  // 3. Direct "lat, lng" or "lat lng"
  const directMatch = text.match(
    /^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/
  );
  if (directMatch) {
    const lat = Number(directMatch[1]);
    const lng = Number(directMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  return null;
}

function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}
