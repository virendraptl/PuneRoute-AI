import crypto from "node:crypto";
import type { OutputLanguage, RerouteResult } from "@/types/reroute";

interface CacheEntry {
  value: RerouteResult;
  expiresAt: number;
  cachedAt: string;
}

const MAX_ENTRIES = 50;
const TTL_MS = 15 * 60 * 1000; // 15 minutes

class RerouteLRUCache {
  private map = new Map<string, CacheEntry>();

  get(key: string): { value: RerouteResult; cachedAt: string } | null {
    const entry = this.map.get(key);
    if (!entry) return null;

    if (Date.now() > entry.expiresAt) {
      this.map.delete(key);
      return null;
    }

    // Refresh recency for LRU
    this.map.delete(key);
    this.map.set(key, entry);
    return { value: entry.value, cachedAt: entry.cachedAt };
  }

  set(key: string, value: RerouteResult): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= MAX_ENTRIES) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) {
        this.map.delete(oldestKey);
      }
    }

    this.map.set(key, {
      value,
      expiresAt: Date.now() + TTL_MS,
      cachedAt: new Date().toISOString(),
    });
  }

  size(): number {
    return this.map.size;
  }
}

declare global {
  var __puneRouteLruCache: RerouteLRUCache | undefined;
}

export const rerouteLruCache: RerouteLRUCache =
  globalThis.__puneRouteLruCache ?? new RerouteLRUCache();

if (!globalThis.__puneRouteLruCache) {
  globalThis.__puneRouteLruCache = rerouteLruCache;
}

export function buildRerouteCacheKey(params: {
  origin: string;
  destination: string;
  incidentLocation?: string;
  coordsFingerprint?: string;
  departureTime: string;
  alertText: string;
  language: OutputLanguage;
  imageBase64?: string;
}): string {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  const imageHash = params.imageBase64
    ? crypto.createHash("sha256").update(params.imageBase64).digest("hex").slice(0, 16)
    : "no-img";

  const rawKey = [
    norm(params.origin),
    norm(params.destination),
    norm(params.incidentLocation || ""),
    params.coordsFingerprint || "",
    norm(params.departureTime),
    params.language,
    norm(params.alertText),
    imageHash,
  ].join("|");

  return crypto.createHash("sha256").update(rawKey).digest("hex");
}
