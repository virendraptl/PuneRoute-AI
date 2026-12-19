interface RateLimitBucket {
  timestamps: number[];
}

const WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const MAX_REQUESTS_PER_WINDOW = 40;

declare global {
  var __puneRouteRateBuckets: Map<string, RateLimitBucket> | undefined;
}

const buckets: Map<string, RateLimitBucket> =
  globalThis.__puneRouteRateBuckets ?? new Map<string, RateLimitBucket>();

if (!globalThis.__puneRouteRateBuckets) {
  globalThis.__puneRouteRateBuckets = buckets;
}

export function checkRateLimit(clientKey: string): {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
} {
  const now = Date.now();
  const bucket = buckets.get(clientKey) ?? { timestamps: [] };
  const recent = bucket.timestamps.filter((ts) => now - ts < WINDOW_MS);

  if (recent.length >= MAX_REQUESTS_PER_WINDOW) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((WINDOW_MS - (now - oldest)) / 1000));
    buckets.set(clientKey, { timestamps: recent });
    return { allowed: false, remaining: 0, retryAfterSec };
  }

  recent.push(now);
  buckets.set(clientKey, { timestamps: recent });

  // Prevent unbounded memory growth from random IPs
  if (buckets.size > 1000) {
    const firstKey = buckets.keys().next().value;
    if (firstKey) buckets.delete(firstKey);
  }

  return {
    allowed: true,
    remaining: MAX_REQUESTS_PER_WINDOW - recent.length,
    retryAfterSec: 0,
  };
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local-client";
}
