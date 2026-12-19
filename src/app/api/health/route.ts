import { NextResponse } from "next/server";
import { rerouteLruCache } from "@/lib/lru-cache";

export const runtime = "nodejs";

export async function GET() {
  const rawKey = process.env.GEMINI_API_KEY?.trim();
  const keyConfigured = Boolean(rawKey && rawKey !== "your_new_gemini_api_key_here");

  return NextResponse.json(
    {
      status: "ok",
      service: "PuneRoute AI",
      city: "pune",
      keyConfigured,
      cacheEntries: rerouteLruCache.size(),
      timestamp: new Date().toISOString(),
    },
    { status: 200 }
  );
}
