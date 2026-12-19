"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Download,
  ExternalLink,
  Loader2,
  Map as MapIcon,
  Minus,
  Plus,
  RotateCcw,
} from "lucide-react";
import type {
  GeoPoint,
  RerouteResult,
  RoutePreviewGeometry,
} from "@/types/reroute";

interface RouteMapPreviewProps {
  result: RerouteResult;
  origin: string;
  destination: string;
  originCoords?: GeoPoint;
  destinationCoords?: GeoPoint;
  incidentLocation?: string;
  incidentCoords?: GeoPoint;
  isDark: boolean;
}

const CANVAS_W = 880;
const CANVAS_H = 440;
const TILE_SIZE = 256;
const MIN_ZOOM = 10;
const MAX_ZOOM = 17;

const tileImageCache = new Map<string, HTMLImageElement>();

function loadTile(url: string): Promise<HTMLImageElement | null> {
  const cached = tileImageCache.get(url);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), 4000);
    img.onload = () => {
      clearTimeout(timer);
      if (tileImageCache.size > 160) {
        const firstKey = tileImageCache.keys().next().value;
        if (firstKey) tileImageCache.delete(firstKey);
      }
      tileImageCache.set(url, img);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

function latLngToWorld(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const x = ((lng + 180) / 360) * scale;
  const sinLat = Math.sin((lat * Math.PI) / 180);
  const y =
    (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function chooseBestZoom(
  minLat: number,
  maxLat: number,
  minLng: number,
  maxLng: number,
  width: number,
  height: number
): number {
  const padW = width * 0.74;
  const padH = height * 0.7;

  for (let z = 15; z >= 10; z--) {
    const p1 = latLngToWorld(maxLat, minLng, z);
    const p2 = latLngToWorld(minLat, maxLng, z);
    const dx = Math.abs(p2.x - p1.x);
    const dy = Math.abs(p2.y - p1.y);
    if (dx <= padW && dy <= padH) {
      return z;
    }
  }
  return 11;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function rectsOverlap(a: Rect, b: Rect, pad = 6): boolean {
  return !(
    a.x + a.w + pad < b.x ||
    b.x + b.w + pad < a.x ||
    a.y + a.h + pad < b.y ||
    b.y + b.h + pad < a.y
  );
}

function loadTileWithFallback(
  primaryUrl: string,
  fallbackUrl: string
): Promise<{ img: HTMLImageElement; isPrimary: boolean } | null> {
  return loadTile(primaryUrl).then((img) => {
    if (img) return { img, isPrimary: true };
    return loadTile(fallbackUrl).then((fb) =>
      fb ? { img: fb, isPrimary: false } : null
    );
  });
}

function drawPinLabel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  badge: string,
  text: string,
  bgColor: string,
  textColor: string,
  isDark: boolean,
  placedBoxes: Rect[]
) {
  const shortText = text.length > 26 ? `${text.slice(0, 24)}…` : text;
  ctx.save();
  ctx.font = "600 11.5px system-ui, -apple-system, sans-serif";
  const textW = ctx.measureText(shortText).width;
  const pillW = Math.min(230, textW + 24);
  const pillH = 26;

  // Register the pin circle itself as an occupied box so other labels avoid covering it
  const pinBox: Rect = { x: x - 12, y: y - 12, w: 24, h: 24 };

  const candidates: Array<{ x: number; y: number }> = [
    { x: x + 15, y: y - pillH / 2 }, // right
    { x: x - pillW - 15, y: y - pillH / 2 }, // left
    { x: x - pillW / 2, y: y + 17 }, // below
    { x: x - pillW / 2, y: y - pillH - 17 }, // above
    { x: x + 15, y: y - pillH - 14 }, // up-right
    { x: x + 15, y: y + 14 }, // down-right
    { x: x - pillW - 15, y: y - pillH - 14 }, // up-left
    { x: x - pillW - 15, y: y + 14 }, // down-left
  ];

  const clampPos = (cx: number, cy: number) => ({
    x: Math.max(12, Math.min(CANVAS_W - pillW - 12, cx)),
    y: Math.max(12, Math.min(CANVAS_H - pillH - 36, cy)),
  });

  let chosen = clampPos(candidates[0].x, candidates[0].y);
  for (const cand of candidates) {
    const clamped = clampPos(cand.x, cand.y);
    const box: Rect = { x: clamped.x, y: clamped.y, w: pillW, h: pillH };
    const collides = placedBoxes.some((b) => rectsOverlap(box, b, 6));
    const hitsOwnPin = rectsOverlap(box, pinBox, 2);
    if (!collides && !hitsOwnPin) {
      chosen = clamped;
      break;
    }
  }

  placedBoxes.push(pinBox);
  placedBoxes.push({ x: chosen.x, y: chosen.y, w: pillW, h: pillH });

  // Subtle leader line from pin center to label pill center
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(chosen.x + pillW / 2, chosen.y + pillH / 2);
  ctx.strokeStyle = bgColor;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Outer circle marker
  ctx.beginPath();
  ctx.arc(x, y, 11, 0, Math.PI * 2);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = isDark ? "#0f172a" : "#ffffff";
  ctx.stroke();

  // Letter inside pin
  ctx.fillStyle = textColor;
  ctx.font = "800 11px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(badge, x, y + 0.5);

  // Label pill
  drawRoundedRect(ctx, chosen.x, chosen.y, pillW, pillH, 8);
  ctx.fillStyle = isDark ? "rgba(15, 23, 42, 0.94)" : "rgba(255, 255, 255, 0.96)";
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = bgColor;
  ctx.stroke();

  ctx.fillStyle = isDark ? "#f8fafc" : "#0f172a";
  ctx.font = "600 11.5px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(shortText, chosen.x + 11, chosen.y + pillH / 2 + 0.5, pillW - 20);
  ctx.restore();
}

export function RouteMapPreview({
  result,
  origin,
  destination,
  originCoords,
  destinationCoords,
  incidentLocation,
  incidentCoords,
  isDark,
}: RouteMapPreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origDx: number;
    origDy: number;
  }>({ active: false, startX: 0, startY: 0, origDx: 0, origDy: 0 });

  const [geometry, setGeometry] = useState<RoutePreviewGeometry | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tilesLoaded, setTilesLoaded] = useState(false);
  const [zoomOffset, setZoomOffset] = useState(0);
  const [panOffset, setPanOffset] = useState({ dx: 0, dy: 0 });
  const [isDraggingMap, setIsDraggingMap] = useState(false);

  // Compute natural route bounds & base zoom once per geometry
  const boundsInfo = useMemo(() => {
    if (!geometry) return null;
    const allCoords: Array<[number, number]> = [
      [geometry.origin.lat, geometry.origin.lng],
      [geometry.destination.lat, geometry.destination.lng],
      ...geometry.blockedPath,
      ...geometry.optimizedSegments.flatMap((s) => s.coordinates),
    ];
    if (geometry.blockedPoint) {
      allCoords.push([geometry.blockedPoint.lat, geometry.blockedPoint.lng]);
    }

    let minLat = Infinity;
    let maxLat = -Infinity;
    let minLng = Infinity;
    let maxLng = -Infinity;
    for (const [lat, lng] of allCoords) {
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
    }

    if (maxLat - minLat < 0.008) {
      minLat -= 0.004;
      maxLat += 0.004;
    }
    if (maxLng - minLng < 0.008) {
      minLng -= 0.004;
      maxLng += 0.004;
    }

    const baseZoom = chooseBestZoom(
      minLat,
      maxLat,
      minLng,
      maxLng,
      CANVAS_W,
      CANVAS_H
    );

    return {
      centerLat: (minLat + maxLat) / 2,
      centerLng: (minLng + maxLng) / 2,
      baseZoom,
    };
  }, [geometry]);

  const effectiveZoom = boundsInfo
    ? Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, boundsInfo.baseZoom + zoomOffset))
    : 12;

  const isViewModified =
    zoomOffset !== 0 || panOffset.dx !== 0 || panOffset.dy !== 0;

  const handleZoomIn = () => {
    if (!boundsInfo || effectiveZoom >= MAX_ZOOM) return;
    setZoomOffset((prev) => prev + 1);
    setPanOffset((prev) => ({ dx: prev.dx * 2, dy: prev.dy * 2 }));
  };

  const handleZoomOut = () => {
    if (!boundsInfo || effectiveZoom <= MIN_ZOOM) return;
    setZoomOffset((prev) => prev - 1);
    setPanOffset((prev) => ({ dx: prev.dx / 2, dy: prev.dy / 2 }));
  };

  const handleResetView = () => {
    setZoomOffset(0);
    setPanOffset({ dx: 0, dy: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!geometry) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origDx: panOffset.dx,
      origDy: panOffset.dy,
    };
    setIsDraggingMap(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.active) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = rect.width > 0 ? CANVAS_W / rect.width : 1;
    const scaleY = rect.height > 0 ? CANVAS_H / rect.height : 1;
    const deltaX = (e.clientX - dragStateRef.current.startX) * scaleX;
    const deltaY = (e.clientY - dragStateRef.current.startY) * scaleY;
    setPanOffset({
      dx: dragStateRef.current.origDx + deltaX,
      dy: dragStateRef.current.origDy + deltaY,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.active) return;
    dragStateRef.current.active = false;
    setIsDraggingMap(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer already released
    }
  };

  // Fetch route geometry from /api/route-preview whenever reroute changes
  useEffect(() => {
    if (!result.is_valid_traffic_alert) return;

    const controller = new AbortController();
    setLoading(true);
    setError("");
    setZoomOffset(0);
    setPanOffset({ dx: 0, dy: 0 });

    fetch("/api/route-preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        origin,
        destination,
        originCoords,
        destinationCoords,
        incidentLocation,
        incidentCoords,
        blockedCorridors: result.blocked_corridors,
        affectedLandmarks: result.affected_landmarks,
        rerouteSteps: result.reroute_steps.map((s) => ({
          step: s.step,
          mode: s.mode,
          from: s.from,
          to: s.to,
          est_mins: s.est_mins,
        })),
      }),
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Map preview error"))))
      .then((data: RoutePreviewGeometry) => {
        setGeometry(data);
        setLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Could not load route preview");
        setLoading(false);
      });

    return () => controller.abort();
  }, [result, origin, destination, originCoords, destinationCoords, incidentLocation, incidentCoords]);

  // Render slippy map tiles + Red blocked route + Green/Blue optimized route onto canvas
  useEffect(() => {
    if (!geometry || !boundsInfo || !canvasRef.current) return;
    let cancelled = false;

    const canvas = canvasRef.current;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = CANVAS_W * dpr;
    canvas.height = CANVAS_H * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const zoom = effectiveZoom;
    const rawCenterWorld = latLngToWorld(
      boundsInfo.centerLat,
      boundsInfo.centerLng,
      zoom
    );
    const centerWorld = {
      x: rawCenterWorld.x - panOffset.dx,
      y: rawCenterWorld.y - panOffset.dy,
    };

    const project = (lat: number, lng: number) => {
      const w = latLngToWorld(lat, lng, zoom);
      return {
        x: CANVAS_W / 2 + (w.x - centerWorld.x),
        y: CANVAS_H / 2 + (w.y - centerWorld.y),
      };
    };

    const drawRoutesAndOverlays = () => {
      // 1. Original Blocked Route in Crimson Red (dashed)
      if (geometry.blockedPath.length >= 2) {
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // Soft red outer glow
        ctx.beginPath();
        geometry.blockedPath.forEach(([lat, lng], i) => {
          const p = project(lat, lng);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.strokeStyle = "rgba(244, 63, 94, 0.28)";
        ctx.lineWidth = 10;
        ctx.stroke();

        // Dashed crimson core
        ctx.setLineDash([10, 8]);
        ctx.strokeStyle = "#f43f5e";
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.restore();
      }

      // 2. Optimized Multimodal Route Segments (Emerald Green for road/feeder/walk, Electric Blue for Pune Metro)
      for (const seg of geometry.optimizedSegments) {
        if (seg.coordinates.length < 2) continue;
        const isMetro = seg.mode === "pune_metro";
        const strokeColor = isMetro ? "#38bdf8" : "#10b981";
        const glowColor = isMetro
          ? "rgba(56, 189, 248, 0.34)"
          : "rgba(16, 185, 129, 0.32)";

        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        ctx.beginPath();
        seg.coordinates.forEach(([lat, lng], i) => {
          const p = project(lat, lng);
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.strokeStyle = glowColor;
        ctx.lineWidth = isMetro ? 12 : 10;
        ctx.stroke();

        if (seg.mode === "walk") {
          ctx.setLineDash([4, 6]);
        }
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = isMetro ? 5 : 4.5;
        ctx.stroke();

        // Draw subtle station dots along Metro elevated viaduct
        if (isMetro && seg.coordinates.length > 2) {
          for (let i = 1; i < seg.coordinates.length - 1; i++) {
            const p = project(seg.coordinates[i][0], seg.coordinates[i][1]);
            ctx.beginPath();
            ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
            ctx.fillStyle = "#ffffff";
            ctx.fill();
            ctx.lineWidth = 1.5;
            ctx.strokeStyle = "#0284c7";
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 3. Intermediate Transfer Step Numbers
      for (let i = 0; i < geometry.optimizedSegments.length; i++) {
        const seg = geometry.optimizedSegments[i];
        if (i === 0 || seg.coordinates.length < 1) continue;
        const [lat, lng] = seg.coordinates[0];
        const p = project(lat, lng);
        const isMetro = seg.mode === "pune_metro";
        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, 9.5, 0, Math.PI * 2);
        ctx.fillStyle = isMetro ? "#0284c7" : "#059669";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = isDark ? "#0f172a" : "#ffffff";
        ctx.stroke();

        ctx.fillStyle = "#ffffff";
        ctx.font = "800 10px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(seg.step), p.x, p.y + 0.5);
        ctx.restore();
      }

      // 4 & 5. Pins with collision-aware label placement (Origin A, Destination B, Blocked !)
      const placedBoxes: Rect[] = [];

      const oPt = project(geometry.origin.lat, geometry.origin.lng);
      const dPt = project(geometry.destination.lat, geometry.destination.lng);
      const bPt = geometry.blockedPoint
        ? project(geometry.blockedPoint.lat, geometry.blockedPoint.lng)
        : null;

      // Pre-seed pin circle boxes so no label overlaps another pin circle
      placedBoxes.push({ x: oPt.x - 12, y: oPt.y - 12, w: 24, h: 24 });
      placedBoxes.push({ x: dPt.x - 12, y: dPt.y - 12, w: 24, h: 24 });
      if (bPt) {
        placedBoxes.push({ x: bPt.x - 12, y: bPt.y - 12, w: 24, h: 24 });
      }

      drawPinLabel(
        ctx,
        oPt.x,
        oPt.y,
        "A",
        geometry.origin.label || origin || "Origin",
        "#10b981",
        "#ffffff",
        isDark,
        placedBoxes
      );

      drawPinLabel(
        ctx,
        dPt.x,
        dPt.y,
        "B",
        geometry.destination.label || destination || "Destination",
        "#f97316",
        "#ffffff",
        isDark,
        placedBoxes
      );

      if (geometry.blockedPoint && bPt) {
        drawPinLabel(
          ctx,
          bPt.x,
          bPt.y,
          "!",
          `Blocked: ${geometry.blockedPoint.label || "Incident"}`,
          "#e11d48",
          "#ffffff",
          isDark,
          placedBoxes
        );
      }

      // 6. Subtle Map Attribution Pill (Bottom-Right with safe margin)
      ctx.save();
      const attrText = "PuneRoute AI Snapshot • © OpenStreetMap contributors";
      ctx.font = "500 10px system-ui, -apple-system, sans-serif";
      const tw = ctx.measureText(attrText).width;
      drawRoundedRect(ctx, CANVAS_W - tw - 22, CANVAS_H - 28, tw + 14, 18, 5);
      ctx.fillStyle = isDark ? "rgba(15, 23, 42, 0.84)" : "rgba(255, 255, 255, 0.88)";
      ctx.fill();
      ctx.fillStyle = isDark ? "#cbd5e1" : "#475569";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(attrText, CANVAS_W - 15, CANVAS_H - 19);
      ctx.restore();
    };

    const drawGridBackdrop = () => {
      ctx.fillStyle = isDark ? "#0b1220" : "#eef2f6";
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.strokeStyle = isDark ? "rgba(148, 163, 184, 0.08)" : "rgba(15, 23, 42, 0.07)";
      ctx.lineWidth = 1;
      for (let x = 0; x < CANVAS_W; x += 44) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, CANVAS_H);
        ctx.stroke();
      }
      for (let y = 0; y < CANVAS_H; y += 44) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CANVAS_W, y);
        ctx.stroke();
      }
    };

    // Draw instant fallback grid + routes first so there is zero blank flash
    drawGridBackdrop();
    drawRoutesAndOverlays();

    // Load free OpenStreetMap Standard tiles (zero API key, no watermark)
    // with automatic Esri Dark Gray / Street fallback if any OSM tile fails
    const topLeftWorldX = centerWorld.x - CANVAS_W / 2;
    const topLeftWorldY = centerWorld.y - CANVAS_H / 2;
    const minTileX = Math.floor(topLeftWorldX / TILE_SIZE);
    const maxTileX = Math.floor((topLeftWorldX + CANVAS_W) / TILE_SIZE);
    const minTileY = Math.floor(topLeftWorldY / TILE_SIZE);
    const maxTileY = Math.floor((topLeftWorldY + CANVAS_H) / TILE_SIZE);
    const maxIndex = Math.pow(2, zoom);

    const tileJobs: Array<{
      dx: number;
      dy: number;
      promise: Promise<{ img: HTMLImageElement; isPrimary: boolean } | null>;
    }> = [];

    for (let tx = minTileX; tx <= maxTileX; tx++) {
      for (let ty = minTileY; ty <= maxTileY; ty++) {
        if (ty < 0 || ty >= maxIndex) continue;
        const wrappedX = ((tx % maxIndex) + maxIndex) % maxIndex;
        const osmUrl = `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${ty}.png`;
        const esriFallbackUrl = isDark
          ? `https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/${zoom}/${ty}/${wrappedX}`
          : `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${zoom}/${ty}/${wrappedX}`;
        tileJobs.push({
          dx: tx * TILE_SIZE - topLeftWorldX,
          dy: ty * TILE_SIZE - topLeftWorldY,
          promise: loadTileWithFallback(osmUrl, esriFallbackUrl),
        });
      }
    }

    Promise.all(tileJobs.map((j) => j.promise)).then((results) => {
      if (cancelled) return;
      let anyTile = false;
      drawGridBackdrop();
      results.forEach((res, idx) => {
        if (res) {
          anyTile = true;
          const job = tileJobs[idx];
          ctx.save();
          // Apply dark-map filter only to light OSM tiles in Dark Mode (Esri dark fallback is already dark)
          if (isDark && res.isPrimary) {
            ctx.filter =
              "invert(94%) hue-rotate(180deg) brightness(86%) contrast(94%) saturate(75%)";
          }
          ctx.drawImage(res.img, job.dx, job.dy, TILE_SIZE, TILE_SIZE);
          ctx.restore();
        }
      });
      // Subtle contrast veil in dark mode so red/green/blue polylines pop crisply
      if (anyTile && isDark) {
        ctx.fillStyle = "rgba(2, 6, 23, 0.2)";
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }
      drawRoutesAndOverlays();
      setTilesLoaded(anyTile);
    });

    return () => {
      cancelled = true;
    };
  }, [geometry, boundsInfo, effectiveZoom, panOffset, isDark, origin, destination]);

  if (!result.is_valid_traffic_alert) return null;

  const handleDownloadSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.download = "puneroute-detour-snapshot.png";
      link.href = dataUrl;
      link.click();
    } catch {
      // Canvas tainted fallback
    }
  };

  const mapsOrigin = geometry
    ? `${geometry.origin.lat.toFixed(5)},${geometry.origin.lng.toFixed(5)}`
    : origin;
  const mapsDest = geometry
    ? `${geometry.destination.lat.toFixed(5)},${geometry.destination.lng.toFixed(5)}`
    : destination;
  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
    mapsOrigin
  )}&destination=${encodeURIComponent(mapsDest)}&travelmode=transit`;

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <MapIcon className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Route Detour Snapshot Preview
          </h3>
          {geometry && (
            <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {geometry.snappedByOsrm ? "Road-snapped" : "Geo-projected"}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!geometry}
            onClick={handleDownloadSnapshot}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            title="Download route comparison as a PNG snapshot"
          >
            <Download className="h-3.5 w-3.5" />
            Save PNG
          </button>
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-2.5 py-1 text-xs font-bold text-white transition hover:bg-cyan-700 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open in Maps
          </a>
        </div>
      </div>

      {/* Canvas Preview with Floating Zoom & Pan Controls */}
      <div className="relative aspect-[2/1] w-full bg-slate-100 dark:bg-slate-950">
        {loading && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-slate-950/60 text-xs font-semibold text-slate-200 backdrop-blur-xs">
            <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
            <span>Rendering Pune route snapshot…</span>
          </div>
        )}
        {error && !loading && (
          <div className="absolute inset-0 z-20 flex items-center justify-center gap-2 p-4 text-xs text-rose-500">
            <AlertTriangle className="h-4 w-4" />
            <span>{error}</span>
          </div>
        )}

        {/* Zoom In / Zoom Out / Reset Fit Controls */}
        {geometry && !loading && (
          <div className="absolute right-3 top-3 z-10 flex flex-col overflow-hidden rounded-xl border border-slate-300/80 bg-white/90 shadow-lg backdrop-blur-md dark:border-slate-700/80 dark:bg-slate-900/90">
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={effectiveZoom >= MAX_ZOOM}
              aria-label="Zoom in map"
              title="Zoom in"
              className="flex h-8 w-8 items-center justify-center text-slate-800 transition hover:bg-cyan-50 hover:text-cyan-700 disabled:cursor-not-allowed disabled:opacity-35 dark:text-slate-100 dark:hover:bg-slate-800 dark:hover:text-cyan-400"
            >
              <Plus className="h-4 w-4" />
            </button>
            <div className="border-y border-slate-200 px-1 py-0.5 text-center font-mono text-[10px] font-bold text-slate-500 dark:border-slate-800 dark:text-slate-400">
              z{effectiveZoom}
            </div>
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={effectiveZoom <= MIN_ZOOM}
              aria-label="Zoom out map"
              title="Zoom out"
              className="flex h-8 w-8 items-center justify-center text-slate-800 transition hover:bg-cyan-50 hover:text-cyan-700 disabled:cursor-not-allowed disabled:opacity-35 dark:text-slate-100 dark:hover:bg-slate-800 dark:hover:text-cyan-400"
            >
              <Minus className="h-4 w-4" />
            </button>
            {isViewModified && (
              <button
                type="button"
                onClick={handleResetView}
                aria-label="Reset map zoom and position"
                title="Reset to fit full route"
                className="flex h-8 w-8 items-center justify-center border-t border-slate-200 text-cyan-700 transition hover:bg-cyan-50 dark:border-slate-800 dark:text-cyan-400 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          aria-label="Route comparison map snapshot showing blocked route in red and optimized multimodal detour in green and blue"
          className={`h-full w-full touch-none object-cover select-none ${
            isDraggingMap ? "cursor-grabbing" : "cursor-grab"
          }`}
        />
      </div>

      {/* Legend Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/80 px-4 py-2.5 text-[11px] dark:border-slate-800 dark:bg-slate-950/60">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-semibold text-rose-700 dark:text-rose-400">
            <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-rose-500" />
            Blocked Direct Route (~{result.direct_route_est_mins}m)
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
            <span className="inline-block h-1 w-5 rounded-full bg-emerald-500" />
            Optimized Road / Feeder
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-sky-700 dark:text-sky-400">
            <span className="inline-block h-1 w-5 rounded-full bg-sky-400" />
            Pune Metro Elevated Leg
          </span>
        </div>
        <span className="text-[10px] text-slate-500 dark:text-slate-400">
          {tilesLoaded ? "Snapshot preview (not live traffic)" : "Schematic geo-preview"}
        </span>
      </div>
    </div>
  );
}
