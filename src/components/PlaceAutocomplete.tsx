"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Building2,
  Check,
  Crosshair,
  Globe,
  Loader2,
  MapPin,
  Navigation,
  Pin,
  TrainFront,
  X,
} from "lucide-react";
import { parseCoordinatesInput } from "@/lib/client-utils";
import type { CityPlace, GeoPoint, PlaceCategory } from "@/types/reroute";

interface PlaceAutocompleteProps {
  label: string;
  placeholder: string;
  value: string;
  coords?: GeoPoint;
  onChange: (value: string, coords?: GeoPoint) => void;
  places: CityPlace[];
  iconTone?: "origin" | "destination" | "incident";
  allowGps?: boolean;
  showCoordsToggle?: boolean;
}

const CATEGORY_META: Record<
  PlaceCategory,
  { label: string; badgeClass: string }
> = {
  metro_interchange: {
    label: "Metro Hub",
    badgeClass:
      "bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-500/20 dark:text-indigo-300 dark:border-indigo-500/30",
  },
  metro_aqua: {
    label: "Aqua Metro",
    badgeClass:
      "bg-cyan-100 text-cyan-800 border-cyan-200 dark:bg-cyan-500/20 dark:text-cyan-300 dark:border-cyan-500/30",
  },
  metro_purple: {
    label: "Purple Metro",
    badgeClass:
      "bg-purple-100 text-purple-800 border-purple-200 dark:bg-purple-500/20 dark:text-purple-300 dark:border-purple-500/30",
  },
  it_park: {
    label: "IT Park",
    badgeClass:
      "bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/30",
  },
  junction: {
    label: "Junction",
    badgeClass:
      "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/30",
  },
  suburb: {
    label: "Address",
    badgeClass:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
  },
  live_address: {
    label: "Pune Street",
    badgeClass:
      "bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/30",
  },
};

function CategoryIcon({ category }: { category: PlaceCategory }) {
  if (
    category === "metro_aqua" ||
    category === "metro_purple" ||
    category === "metro_interchange"
  ) {
    return <TrainFront className="h-3.5 w-3.5 shrink-0 text-cyan-600 dark:text-cyan-400" />;
  }
  if (category === "it_park") {
    return <Building2 className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />;
  }
  if (category === "junction") {
    return <Navigation className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />;
  }
  if (category === "live_address") {
    return <Globe className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />;
  }
  return <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />;
}

export function PlaceAutocomplete({
  label,
  placeholder,
  value,
  coords,
  onChange,
  places,
  iconTone = "origin",
  allowGps = false,
  showCoordsToggle = false,
}: PlaceAutocompleteProps) {
  const inputId = useId();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [liveResults, setLiveResults] = useState<CityPlace[]>([]);
  const [isSearchingLive, setIsSearchingLive] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [gpsNotice, setGpsNotice] = useState("");
  const [showCoordsBox, setShowCoordsBox] = useState(false);
  const [coordsInput, setCoordsInput] = useState("");
  const [coordsError, setCoordsError] = useState("");

  // Keep inline coordinates box synced when coords change via GPS or dropdown selection
  useEffect(() => {
    if (coords) {
      setCoordsInput(`${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`);
      setCoordsError("");
    } else if (!showCoordsBox) {
      setCoordsInput("");
    }
  }, [coords, showCoordsBox]);

  // Local curated matches (supports full substring AND multi-token queries like "Coditas, Nyati tech park, wadgaon sheri")
  const localMatches = useMemo(() => {
    const query = value.trim().toLowerCase();
    if (!query) {
      return places.slice(0, 8);
    }

    const tokens = query
      .split(/[\s,/-]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2 && t !== "pune" && t !== "road" && t !== "park");

    const scored: Array<{ place: CityPlace; score: number }> = [];

    for (const p of places) {
      const haystack = [
        p.name,
        p.address,
        p.area,
        ...(p.aliases ?? []),
      ]
        .join(" ")
        .toLowerCase();

      let score = 0;
      if (p.name.toLowerCase().startsWith(query) || p.address.toLowerCase().startsWith(query)) {
        score += 100;
      } else if (haystack.includes(query)) {
        score += 70;
      } else if (tokens.length > 0) {
        let matchedTokens = 0;
        for (const token of tokens) {
          if (haystack.includes(token)) matchedTokens++;
        }
        if (matchedTokens >= 2 || (tokens.length === 1 && matchedTokens === 1)) {
          score += matchedTokens * 20;
        }
      }

      if (score > 0) {
        scored.push({ place: p, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 7).map((item) => item.place);
  }, [places, value]);

  // Debounced live Pune-bounded street address search via /api/geocode
  useEffect(() => {
    const q = value.trim();
    if (!isOpen || q.length < 3) {
      setLiveResults([]);
      setIsSearchingLive(false);
      return;
    }

    // Skip network search if value already equals a known exact address
    if (places.some((p) => p.address.toLowerCase() === q.toLowerCase())) {
      setLiveResults([]);
      setIsSearchingLive(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearchingLive(true);
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as { results?: CityPlace[] };
        setLiveResults(data.results ?? []);
      } catch {
        // Ignore aborts / offline gracefully
      } finally {
        if (!controller.signal.aborted) setIsSearchingLive(false);
      }
    }, 380);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, isOpen, places]);

  const combined = useMemo(() => {
    const seen = new Set(localMatches.map((p) => p.address.toLowerCase()));
    const extra = liveResults.filter((r) => !seen.has(r.address.toLowerCase()));
    return [...localMatches, ...extra].slice(0, 10);
  }, [localMatches, liveResults]);

  const selectPlace = (place: CityPlace) => {
    onChange(place.address, {
      lat: place.lat,
      lng: place.lng,
      label: place.name,
    });
    setIsOpen(false);
    setActiveIndex(-1);
    setGpsNotice("");
  };

  const handleUseGps = () => {
    setGpsNotice("");
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsNotice("GPS not supported in this browser.");
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const res = await fetch(
            `/api/geocode?lat=${encodeURIComponent(latitude)}&lng=${encodeURIComponent(
              longitude
            )}`
          );
          const data = (await res.json()) as { results?: CityPlace[] };
          const first = data.results?.[0];
          if (first) {
            onChange(first.address, {
              lat: latitude,
              lng: longitude,
              label: first.name,
            });
          } else {
            onChange(`${latitude.toFixed(5)}, ${longitude.toFixed(5)} (Pune)`, {
              lat: latitude,
              lng: longitude,
              label: "Current Location",
            });
          }
        } catch {
          onChange(`${latitude.toFixed(5)}, ${longitude.toFixed(5)} (Pune)`, {
            lat: latitude,
            lng: longitude,
            label: "Current Location",
          });
        } finally {
          setIsLocating(false);
        }
      },
      () => {
        setGpsNotice("Location permission denied.");
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setIsOpen(true);
      setActiveIndex(0);
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (combined.length > 0) {
        setActiveIndex((prev) => (prev + 1) % combined.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (combined.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? combined.length - 1 : prev - 1));
      }
    } else if (
      e.key === "Enter" &&
      isOpen &&
      activeIndex >= 0 &&
      combined[activeIndex]
    ) {
      e.preventDefault();
      selectPlace(combined[activeIndex]);
    } else if (e.key === "Escape") {
      setIsOpen(false);
      setActiveIndex(-1);
    }
  };

  const handleCoordsChange = (raw: string) => {
    setCoordsInput(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      setCoordsError("");
      onChange(value, undefined);
      return;
    }

    const parsed = parseCoordinatesInput(trimmed);
    if (!parsed) {
      setCoordsError("Enter lat, lng (e.g. 18.5452, 73.9143) or paste a Google Maps URL.");
      return;
    }

    setCoordsError("");
    const shortLabel = value.trim()
      ? value.trim().split(",")[0]
      : `${parsed.lat.toFixed(4)}, ${parsed.lng.toFixed(4)}`;
    onChange(value || `${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)} (Pune)`, {
      lat: parsed.lat,
      lng: parsed.lng,
      label: shortLabel,
    });
  };

  const dotClass =
    iconTone === "origin"
      ? "bg-emerald-500"
      : iconTone === "incident"
        ? "bg-rose-500"
        : "bg-orange-500";

  return (
    <div
      ref={containerRef}
      className="relative"
      onBlur={(e) => {
        if (!containerRef.current?.contains(e.relatedTarget as Node | null)) {
          setIsOpen(false);
          setActiveIndex(-1);
        }
      }}
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400"
        >
          <span className={`inline-block h-2 w-2 rounded-full ${dotClass}`} />
          {label}
        </label>

        <div className="flex items-center gap-1.5">
          {showCoordsToggle && (
            <button
              type="button"
              onClick={() => setShowCoordsBox((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold transition ${
                coords
                  ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              }`}
              title="Enter exact latitude, longitude or paste a Google Maps URL"
            >
              {coords ? <Check className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
              {coords ? "Pin Coords" : "Coords"}
            </button>
          )}

          {allowGps && (
            <button
              type="button"
              disabled={isLocating}
              onClick={handleUseGps}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-cyan-700 transition hover:bg-cyan-50 disabled:opacity-50 dark:text-cyan-400 dark:hover:bg-cyan-950/60"
              title="Detect current Pune location using GPS"
            >
              {isLocating ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Crosshair className="h-3 w-3" />
              )}
              Use GPS
            </button>
          )}
        </div>
      </div>

      <div className="relative">
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-activedescendant={
            isOpen && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined
          }
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            onChange(e.target.value, undefined);
            setIsOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 shadow-xs transition focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-cyan-400"
        />
      </div>

      {gpsNotice && (
        <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">{gpsNotice}</p>
      )}

      {showCoordsToggle && showCoordsBox && (
        <div className="mt-1.5 rounded-xl border border-slate-200 bg-slate-50/80 p-2 dark:border-slate-800 dark:bg-slate-950/70">
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={coordsInput}
              onChange={(e) => handleCoordsChange(e.target.value)}
              placeholder="Optional: 18.5452, 73.9143 or paste Google Maps URL"
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-800 placeholder:font-sans placeholder:text-slate-400 focus:border-cyan-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:placeholder:text-slate-500"
            />
            {coordsInput && (
              <button
                type="button"
                onClick={() => handleCoordsChange("")}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                title="Clear coordinates"
                aria-label="Clear coordinates"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {coordsError ? (
            <p className="mt-1 text-[10px] text-rose-600 dark:text-rose-400">
              {coordsError}
            </p>
          ) : coords ? (
            <p className="mt-1 text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
              Exact pin locked: {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
            </p>
          ) : (
            <p className="mt-1 text-[10px] text-slate-400 dark:text-slate-500">
              Supports <code className="font-mono">lat, lng</code> or full Google Maps link for meter-level accuracy.
            </p>
          )}
        </div>
      )}

      {isOpen && (combined.length > 0 || isSearchingLive) && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-40 mt-1.5 max-h-72 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
        >
          {combined.map((place, index) => {
            const meta = CATEGORY_META[place.category];
            const isActive = index === activeIndex;
            return (
              <li
                key={`${place.category}-${place.address}`}
                id={`${listboxId}-opt-${index}`}
                role="option"
                aria-selected={isActive}
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectPlace(place);
                }}
                onMouseEnter={() => setActiveIndex(index)}
                className={`flex cursor-pointer items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition ${
                  isActive
                    ? "bg-cyan-50 text-slate-950 dark:bg-cyan-950/60 dark:text-white"
                    : "text-slate-800 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/80"
                }`}
              >
                <div className="flex min-w-0 items-start gap-2">
                  <span className="mt-0.5">
                    <CategoryIcon category={place.category} />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                      {place.name}
                    </div>
                    <div className="line-clamp-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {place.address}
                    </div>
                  </div>
                </div>
                <span
                  className={`mt-0.5 shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                >
                  {meta.label}
                </span>
              </li>
            );
          })}

          {isSearchingLive && (
            <li className="flex items-center gap-2 px-2.5 py-2 text-[11px] text-cyan-700 dark:text-cyan-400">
              <Loader2 className="h-3 w-3 animate-spin" />
              Searching Pune street addresses…
            </li>
          )}

          <li className="border-t border-slate-100 px-2.5 py-1.5 text-[11px] text-slate-400 dark:border-slate-800 dark:text-slate-500">
            Type any Pune building, society, or road for live street search.
          </li>
        </ul>
      )}
    </div>
  );
}
