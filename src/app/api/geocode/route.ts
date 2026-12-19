import { NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import type { CityPlace } from "@/types/reroute";

export const runtime = "nodejs";

// Bounding box tightly framing Pune Metropolitan Region (PCMC -> Wagholi, Hinjawadi -> Katraj)
const PUNE_BBOX = { minLng: 73.65, maxLng: 74.05, minLat: 18.38, maxLat: 18.7 };
const PUNE_VIEWBOX = `${PUNE_BBOX.minLng},${PUNE_BBOX.maxLat},${PUNE_BBOX.maxLng},${PUNE_BBOX.minLat}`;
const CACHE_TTL_MS = 10 * 60 * 1000;

interface GeocodeCacheEntry {
  results: CityPlace[];
  expiresAt: number;
}

declare global {
  var __puneGeocodeCache: Map<string, GeocodeCacheEntry> | undefined;
}

const geoCache: Map<string, GeocodeCacheEntry> =
  globalThis.__puneGeocodeCache ?? new Map<string, GeocodeCacheEntry>();

if (!globalThis.__puneGeocodeCache) {
  globalThis.__puneGeocodeCache = geoCache;
}

function isInPune(lat: number, lng: number): boolean {
  return (
    lat >= PUNE_BBOX.minLat &&
    lat <= PUNE_BBOX.maxLat &&
    lng >= PUNE_BBOX.minLng &&
    lng <= PUNE_BBOX.maxLng
  );
}

interface NominatimItem {
  display_name?: string;
  name?: string;
  lat?: string;
  lon?: string;
  address?: {
    road?: string;
    suburb?: string;
    neighbourhood?: string;
    city_district?: string;
    city?: string;
    town?: string;
    postcode?: string;
    amenity?: string;
    building?: string;
  };
}

function formatNominatimItem(item: NominatimItem): CityPlace | null {
  const lat = Number(item.lat);
  const lng = Number(item.lon);
  if (Number.isNaN(lat) || Number.isNaN(lng)) return null;

  const addr = item.address ?? {};
  const primary =
    item.name ||
    addr.amenity ||
    addr.building ||
    addr.road ||
    addr.neighbourhood ||
    addr.suburb ||
    (item.display_name?.split(",")[0] ?? "Pune Location");

  const parts = [
    primary,
    addr.road && addr.road !== primary ? addr.road : null,
    addr.neighbourhood && addr.neighbourhood !== primary ? addr.neighbourhood : null,
    addr.suburb && addr.suburb !== primary ? addr.suburb : null,
    addr.city || addr.town || "Pune",
    addr.postcode || null,
  ].filter(Boolean) as string[];

  const deduped = parts.filter((part, idx) => idx === 0 || part !== parts[idx - 1]);
  const area = addr.suburb || addr.neighbourhood || addr.city_district || "Pune";

  return {
    name: primary,
    address: deduped.join(", "),
    area,
    category: "live_address",
    lat,
    lng,
  };
}

/**
 * Optional Google Places API (New) text search when GOOGLE_MAPS_API_KEY is configured.
 * Covers private company offices, IT parks, and societies across Pune.
 */
async function searchGooglePlaces(query: string): Promise<CityPlace[]> {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (!apiKey) return [];

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask":
          "places.displayName,places.formattedAddress,places.location",
      },
      body: JSON.stringify({
        textQuery: `${query}, Pune, Maharashtra`,
        maxResultCount: 5,
        locationRestriction: {
          rectangle: {
            low: { latitude: PUNE_BBOX.minLat, longitude: PUNE_BBOX.minLng },
            high: { latitude: PUNE_BBOX.maxLat, longitude: PUNE_BBOX.maxLng },
          },
        },
      }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!res.ok) return [];

    const json = (await res.json()) as {
      places?: Array<{
        displayName?: { text?: string };
        formattedAddress?: string;
        location?: { latitude?: number; longitude?: number };
      }>;
    };

    const out: CityPlace[] = [];
    for (const p of json.places ?? []) {
      const lat = p.location?.latitude;
      const lng = p.location?.longitude;
      if (typeof lat !== "number" || typeof lng !== "number") continue;
      const name = p.displayName?.text || query;
      const address = p.formattedAddress || `${name}, Pune`;
      out.push({
        name,
        address,
        area: "Pune",
        category: "live_address",
        lat,
        lng,
      });
    }
    return out;
  } catch {
    clearTimeout(timeoutId);
    return [];
  }
}

async function searchNominatim(query: string): Promise<CityPlace[]> {
  const searchUrl =
    `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=in` +
    `&viewbox=${PUNE_VIEWBOX}&bounded=1&limit=5&q=${encodeURIComponent(`${query}, Pune`)}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(searchUrl, {
      headers: {
        "User-Agent": "PuneRoute-AI/1.0 (Pune Commute Rerouter)",
        "Accept-Language": "en",
      },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!res.ok) return [];

    const items = (await res.json()) as NominatimItem[];
    return items
      .map(formatNominatimItem)
      .filter((p): p is CityPlace => p !== null);
  } catch {
    clearTimeout(timeoutId);
    return [];
  }
}

async function searchPhoton(query: string): Promise<CityPlace[]> {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(
    `${query} Pune`
  )}&lat=18.5204&lon=73.8567&limit=5`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "PuneRoute-AI/1.0 (Pune Commute Rerouter)" },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!res.ok) return [];

    const json = (await res.json()) as {
      features?: Array<{
        geometry?: { coordinates?: [number, number] };
        properties?: {
          name?: string;
          street?: string;
          district?: string;
          locality?: string;
          city?: string;
          postcode?: string;
        };
      }>;
    };

    const out: CityPlace[] = [];
    for (const f of json.features ?? []) {
      const coords = f.geometry?.coordinates;
      if (!coords || coords.length < 2) continue;
      const [lng, lat] = coords;
      if (!isInPune(lat, lng)) continue;

      const props = f.properties ?? {};
      const name = props.name || props.street || props.district || "Pune Location";
      const parts = [
        name,
        props.street && props.street !== name ? props.street : null,
        props.locality && props.locality !== name ? props.locality : null,
        props.district && props.district !== name ? props.district : null,
        props.city || "Pune",
        props.postcode || null,
      ].filter(Boolean) as string[];

      const deduped = parts.filter((part, idx) => idx === 0 || part !== parts[idx - 1]);
      out.push({
        name,
        address: deduped.join(", "),
        area: props.district || props.locality || "Pune",
        category: "live_address",
        lat,
        lng,
      });
    }
    return out;
  } catch {
    clearTimeout(timeoutId);
    return [];
  }
}

function dedupePlaces(places: CityPlace[]): CityPlace[] {
  const seen = new Set<string>();
  const result: CityPlace[] = [];
  for (const p of places) {
    const key = p.address.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(p);
  }
  return result.slice(0, 6);
}

export async function GET(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`geocode:${ip}`);
    if (!rate.allowed) {
      return NextResponse.json({ results: [], rateLimited: true }, { status: 200 });
    }

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim();
    const latParam = searchParams.get("lat");
    const lngParam = searchParams.get("lng");

    // 1. Reverse geocoding for "Use GPS"
    if (latParam && lngParam) {
      const lat = Number(latParam);
      const lng = Number(lngParam);
      if (Number.isNaN(lat) || Number.isNaN(lng)) {
        return NextResponse.json({ results: [] }, { status: 400 });
      }

      const revUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        lat
      )}&lon=${encodeURIComponent(lng)}&addressdetails=1`;

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);
      try {
        const res = await fetch(revUrl, {
          headers: {
            "User-Agent": "PuneRoute-AI/1.0 (Pune Commute Rerouter)",
            "Accept-Language": "en",
          },
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        if (!res.ok) return NextResponse.json({ results: [] }, { status: 200 });

        const item = (await res.json()) as NominatimItem;
        const formatted = formatNominatimItem({
          ...item,
          lat: String(lat),
          lon: String(lng),
        });
        return NextResponse.json(
          { results: formatted ? [formatted] : [] },
          { status: 200 }
        );
      } catch {
        clearTimeout(timeoutId);
        return NextResponse.json({ results: [] }, { status: 200 });
      }
    }

    // 2. Forward Pune-bounded street / building / office search
    if (q.length < 3 || q.length > 140) {
      return NextResponse.json({ results: [] }, { status: 200 });
    }

    const cacheKey = q.toLowerCase();
    const cached = geoCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return NextResponse.json({ results: cached.results, cached: true }, { status: 200 });
    }

    // Tier A: Optional Google Places API (New) if GOOGLE_MAPS_API_KEY is configured
    const googleHits = await searchGooglePlaces(q);
    if (googleHits.length > 0) {
      const results = dedupePlaces(googleHits);
      geoCache.set(cacheKey, { results, expiresAt: Date.now() + CACHE_TTL_MS });
      return NextResponse.json({ results, provider: "google_places" }, { status: 200 });
    }

    // Tier B: Parallel Photon (fuzzy prefix autocomplete) + OSM Nominatim
    const [photonHits, nomHits] = await Promise.all([
      searchPhoton(q),
      searchNominatim(q),
    ]);
    let combined = dedupePlaces([...nomHits, ...photonHits]);

    // Tier C: Progressive comma-segment fallback for private offices/buildings
    // e.g. "Coditas, Nyati tech park, wadgaon sheri" -> resolves "wadgaon sheri" and preserves user's prefix!
    if (combined.length === 0 && q.includes(",")) {
      const segments = q
        .split(",")
        .map((s) => s.trim())
        .filter((s) => s.length >= 2);

      for (let start = 1; start < segments.length; start++) {
        const subQuery = segments.slice(start).join(", ");
        const [subNom, subPhoton] = await Promise.all([
          searchNominatim(subQuery),
          searchPhoton(subQuery),
        ]);
        const subMatches = dedupePlaces([...subNom, ...subPhoton]);
        if (subMatches.length > 0) {
          const anchor = subMatches[0];
          const prefix = segments.slice(0, start).join(", ");
          const customPlace: CityPlace = {
            name: prefix,
            address: `${prefix}, ${anchor.area}, Pune`,
            area: anchor.area,
            category: "live_address",
            lat: anchor.lat,
            lng: anchor.lng,
          };
          combined = dedupePlaces([customPlace, ...subMatches]);
          break;
        }
      }
    }

    geoCache.set(cacheKey, { results: combined, expiresAt: Date.now() + CACHE_TTL_MS });
    if (geoCache.size > 200) {
      const firstKey = geoCache.keys().next().value;
      if (firstKey) geoCache.delete(firstKey);
    }

    return NextResponse.json({ results: combined }, { status: 200 });
  } catch {
    return NextResponse.json({ results: [] }, { status: 200 });
  }
}
