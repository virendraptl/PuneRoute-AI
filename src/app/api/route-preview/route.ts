import { NextResponse } from "next/server";
import { z } from "zod";
import { PUNE_TRANSIT_PACK, resolveCuratedPunePlace } from "@/data/cities/pune";
import type {
  GeoPoint,
  ModeSlug,
  RoutePreviewGeometry,
  RoutePreviewSegment,
} from "@/types/reroute";

export const runtime = "nodejs";

const GeoPointSchema = z.object({
  lat: z.number(),
  lng: z.number(),
  label: z.string().optional(),
});

const PreviewRequestSchema = z.object({
  origin: z.string().default(""),
  destination: z.string().default(""),
  originCoords: GeoPointSchema.optional(),
  destinationCoords: GeoPointSchema.optional(),
  incidentLocation: z.string().optional(),
  incidentCoords: GeoPointSchema.optional(),
  blockedCorridors: z.array(z.string()).default([]),
  affectedLandmarks: z.array(z.string()).default([]),
  rerouteSteps: z
    .array(
      z.object({
        step: z.number(),
        mode: z.enum(["auto", "pune_metro", "pmpml_bus", "walk", "cab"]),
        from: z.string(),
        to: z.string(),
        est_mins: z.number(),
      })
    )
    .default([]),
});

// Ordered operational station names for accurate elevated viaduct Metro polylines
const AQUA_LINE_STATIONS = [
  "Vanaz Metro Station",
  "Anand Nagar Metro Station",
  "Ideal Colony Metro Station",
  "Nal Stop Metro Station",
  "Garware College Metro Station",
  "Deccan Gymkhana Metro Station",
  "Chhatrapati Sambhaji Udyan Metro",
  "PMC Metro Station",
  "Civil Court Metro (Aqua ↔ Purple Interchange)",
  "Mangalwar Peth Metro Station",
  "Pune Railway Station Metro",
  "Ruby Hall Clinic Metro",
  "Bund Garden Metro Station",
  "Yerwada Metro Station",
  "Kalyani Nagar Metro Station",
  "Ramwadi Metro Station",
];

const PURPLE_LINE_STATIONS = [
  "PCMC Metro Station",
  "Sant Tukaram Nagar Metro",
  "Bhosari (Nashik Phata) Metro",
  "Kasarwadi Metro Station",
  "Phugewadi Metro Station",
  "Dapodi Metro Station",
  "Bopodi Metro Station",
  "Khadki Metro Station",
  "Shivajinagar Metro Station",
  "Civil Court Metro (Aqua ↔ Purple Interchange)",
  "Kasba Peth Metro Station",
  "Mandai Metro Station",
  "Swargate Metro Station",
];

const PUNE_CENTER: GeoPoint = { lat: 18.5284, lng: 73.8548, label: "Pune Central" };

async function queryNominatimSingle(query: string): Promise<GeoPoint | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 2000);
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&viewbox=73.65,18.70,74.05,18.38&bounded=1&limit=1&q=${encodeURIComponent(
      `${query}, Pune`
    )}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "PuneRoute-AI/1.0 (Pune Commute Rerouter)" },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ lat?: string; lon?: string }>;
    const first = data[0];
    if (!first?.lat || !first?.lon) return null;
    return { lat: Number(first.lat), lng: Number(first.lon), label: query };
  } catch {
    clearTimeout(timeoutId);
    return null;
  }
}

async function geocodeFallback(query: string): Promise<GeoPoint | null> {
  if (!query || query.length < 3) return null;

  const direct = await queryNominatimSingle(query);
  if (direct) return direct;

  // Progressive comma-segment fallback (e.g., "Coditas, Nyati Tech Park, Wadgaon Sheri")
  if (query.includes(",")) {
    const parts = query
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);
    for (let i = 1; i < parts.length; i++) {
      const sub = parts.slice(i).join(", ");
      const curated = resolveCuratedPunePlace(sub);
      if (curated) {
        return { lat: curated.lat, lng: curated.lng, label: parts[0] };
      }
      const hit = await queryNominatimSingle(sub);
      if (hit) {
        return { lat: hit.lat, lng: hit.lng, label: parts[0] };
      }
    }
  }
  return null;
}

async function resolvePoint(
  text: string,
  explicit?: GeoPoint,
  allowNetworkFallback = false
): Promise<GeoPoint | null> {
  if (explicit && Number.isFinite(explicit.lat) && Number.isFinite(explicit.lng)) {
    return { ...explicit, label: explicit.label || text };
  }
  const curated = resolveCuratedPunePlace(text);
  if (curated) {
    return { lat: curated.lat, lng: curated.lng, label: curated.name };
  }
  if (allowNetworkFallback) {
    return geocodeFallback(text);
  }
  return null;
}

function getMetroTrackCoords(fromName: string, toName: string): Array<[number, number]> | null {
  const fromPlace = resolveCuratedPunePlace(fromName);
  const toPlace = resolveCuratedPunePlace(toName);
  if (!fromPlace || !toPlace) return null;

  for (const line of [AQUA_LINE_STATIONS, PURPLE_LINE_STATIONS]) {
    const i1 = line.indexOf(fromPlace.name);
    const i2 = line.indexOf(toPlace.name);
    if (i1 !== -1 && i2 !== -1) {
      const slice = i1 <= i2 ? line.slice(i1, i2 + 1) : line.slice(i2, i1 + 1).reverse();
      const coords: Array<[number, number]> = [];
      for (const stName of slice) {
        const place = PUNE_TRANSIT_PACK.places.find((p) => p.name === stName);
        if (place) coords.push([place.lat, place.lng]);
      }
      if (coords.length >= 2) return coords;
    }
  }
  return null;
}

/**
 * Fetches road-following polyline from public OSRM with tight timeout.
 * Returns null if unreachable so caller smoothly falls back to geo-projected curves.
 */
async function fetchOsrmPolyline(
  points: GeoPoint[],
  profile: "driving" | "foot" = "driving"
): Promise<Array<[number, number]> | null> {
  if (points.length < 2) return null;
  const coordStr = points.map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(";");
  const url = `https://router.project-osrm.org/route/v1/${profile}/${coordStr}?overview=simplified&geometries=geojson`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 2800);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "PuneRoute-AI/1.0" },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      routes?: Array<{ geometry?: { coordinates?: Array<[number, number]> } }>;
    };
    const rawCoords = json.routes?.[0]?.geometry?.coordinates;
    if (!rawCoords || rawCoords.length < 2) return null;
    // GeoJSON returns [lng, lat] -> convert to [lat, lng]
    return rawCoords.map(([lng, lat]) => [lat, lng]);
  } catch {
    clearTimeout(timeoutId);
    return null;
  }
}

function buildCurvedFallback(points: GeoPoint[]): Array<[number, number]> {
  if (points.length < 2) return points.map((p) => [p.lat, p.lng]);
  const out: Array<[number, number]> = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const midLat = (a.lat + b.lat) / 2;
    const midLng = (a.lng + b.lng) / 2;
    const dLat = b.lat - a.lat;
    const dLng = b.lng - a.lng;
    // Gentle perpendicular curve offset so fallback looks distinct from straight sticks
    const ctrlLat = midLat - dLng * 0.12;
    const ctrlLng = midLng + dLat * 0.12;

    const steps = 12;
    for (let tStep = i === 0 ? 0 : 1; tStep <= steps; tStep++) {
      const t = tStep / steps;
      const lat =
        (1 - t) * (1 - t) * a.lat + 2 * (1 - t) * t * ctrlLat + t * t * b.lat;
      const lng =
        (1 - t) * (1 - t) * a.lng + 2 * (1 - t) * t * ctrlLng + t * t * b.lng;
      out.push([lat, lng]);
    }
  }
  return out;
}

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const parsed = PreviewRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid preview payload" }, { status: 400 });
    }

    const {
      origin,
      destination,
      originCoords,
      destinationCoords,
      incidentLocation,
      incidentCoords,
      blockedCorridors,
      affectedLandmarks,
      rerouteSteps,
    } = parsed.data;

    // 1. Resolve Origin & Destination
    const resolvedOrigin =
      (await resolvePoint(origin, originCoords, true)) ?? PUNE_CENTER;
    const resolvedDest =
      (await resolvePoint(destination, destinationCoords, true)) ?? {
        lat: 18.5679,
        lng: 73.9143,
        label: destination || "Destination",
      };

    // 2. Resolve primary blocked choke point:
    // Priority: exact user incidentCoords -> incidentLocation -> affectedLandmarks -> blockedCorridors
    let blockedPoint: GeoPoint | undefined;
    if (
      incidentCoords &&
      Number.isFinite(incidentCoords.lat) &&
      Number.isFinite(incidentCoords.lng)
    ) {
      blockedPoint = {
        lat: incidentCoords.lat,
        lng: incidentCoords.lng,
        label: incidentCoords.label || incidentLocation || "Pinned Incident",
      };
    } else if (incidentLocation && incidentLocation.trim().length >= 3) {
      const resolvedIncident = await resolvePoint(incidentLocation, undefined, true);
      if (resolvedIncident) {
        blockedPoint = {
          ...resolvedIncident,
          label: incidentLocation,
        };
      }
    }

    if (!blockedPoint) {
      for (const candidate of [...affectedLandmarks, ...blockedCorridors]) {
        const found = resolveCuratedPunePlace(candidate);
        if (found) {
          blockedPoint = {
            lat: found.lat,
            lng: found.lng,
            label: candidate,
          };
          break;
        }
      }
    }

    // 3. Build Original Blocked Road Path (Red) via OSRM or curved fallback
    const blockedWaypoints: GeoPoint[] = blockedPoint
      ? [resolvedOrigin, blockedPoint, resolvedDest]
      : [resolvedOrigin, resolvedDest];

    let snappedCount = 0;

    const blockedPromise = fetchOsrmPolyline(blockedWaypoints, "driving").then((line) => {
      if (line) {
        snappedCount++;
        return line;
      }
      return buildCurvedFallback(blockedWaypoints);
    });

    // 4. Resolve every Multimodal Reroute Step (Green/Blue)
    // Anchor first step's "from" to resolvedOrigin and last step's "to" to resolvedDest
    const stepEndpoints: Array<{
      step: number;
      mode: ModeSlug;
      fromLabel: string;
      toLabel: string;
      estMins: number;
      fromPt: GeoPoint;
      toPt: GeoPoint;
    }> = [];

    let prevPt: GeoPoint = resolvedOrigin;
    for (let idx = 0; idx < rerouteSteps.length; idx++) {
      const s = rerouteSteps[idx];
      const isFirst = idx === 0;
      const isLast = idx === rerouteSteps.length - 1;

      const fromPt = isFirst
        ? resolvedOrigin
        : (await resolvePoint(s.from)) ?? prevPt;
      const toPt = isLast
        ? resolvedDest
        : (await resolvePoint(s.to)) ??
          // Interpolate sensibly toward destination if an intermediate text label wasn't in KB
          {
            lat: fromPt.lat + (resolvedDest.lat - fromPt.lat) * 0.45,
            lng: fromPt.lng + (resolvedDest.lng - fromPt.lng) * 0.45,
            label: s.to,
          };

      stepEndpoints.push({
        step: s.step,
        mode: s.mode,
        fromLabel: s.from,
        toLabel: s.to,
        estMins: s.est_mins,
        fromPt,
        toPt,
      });
      prevPt = toPt;
    }

    const segmentPromises = stepEndpoints.map(async (seg): Promise<RoutePreviewSegment> => {
      if (seg.mode === "pune_metro") {
        const metroCoords = getMetroTrackCoords(seg.fromLabel, seg.toLabel);
        if (metroCoords) {
          return {
            step: seg.step,
            mode: seg.mode,
            fromLabel: seg.fromLabel,
            toLabel: seg.toLabel,
            estMins: seg.estMins,
            coordinates: metroCoords,
          };
        }
        return {
          step: seg.step,
          mode: seg.mode,
          fromLabel: seg.fromLabel,
          toLabel: seg.toLabel,
          estMins: seg.estMins,
          coordinates: [
            [seg.fromPt.lat, seg.fromPt.lng],
            [seg.toPt.lat, seg.toPt.lng],
          ],
        };
      }

      // Skip OSRM for zero-distance interchange walks (e.g. Civil Court platform switch)
      const dist =
        Math.hypot(seg.toPt.lat - seg.fromPt.lat, seg.toPt.lng - seg.fromPt.lng);
      if (dist < 0.0015) {
        return {
          step: seg.step,
          mode: seg.mode,
          fromLabel: seg.fromLabel,
          toLabel: seg.toLabel,
          estMins: seg.estMins,
          coordinates: [
            [seg.fromPt.lat, seg.fromPt.lng],
            [seg.toPt.lat, seg.toPt.lng],
          ],
        };
      }

      const osrm = await fetchOsrmPolyline(
        [seg.fromPt, seg.toPt],
        seg.mode === "walk" ? "foot" : "driving"
      );
      if (osrm) {
        snappedCount++;
        return {
          step: seg.step,
          mode: seg.mode,
          fromLabel: seg.fromLabel,
          toLabel: seg.toLabel,
          estMins: seg.estMins,
          coordinates: osrm,
        };
      }

      return {
        step: seg.step,
        mode: seg.mode,
        fromLabel: seg.fromLabel,
        toLabel: seg.toLabel,
        estMins: seg.estMins,
        coordinates: buildCurvedFallback([seg.fromPt, seg.toPt]),
      };
    });

    const [blockedPath, optimizedSegments] = await Promise.all([
      blockedPromise,
      Promise.all(segmentPromises),
    ]);

    const geometry: RoutePreviewGeometry = {
      origin: resolvedOrigin,
      destination: resolvedDest,
      blockedPoint,
      blockedPath,
      optimizedSegments,
      snappedByOsrm: snappedCount > 0,
    };

    return NextResponse.json(geometry, { status: 200 });
  } catch (err) {
    console.error("[/api/route-preview] Error:", err);
    return NextResponse.json(
      { error: "Could not compute route map preview." },
      { status: 500 }
    );
  }
}
