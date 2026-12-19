"use client";

import React, { useId, useMemo, useRef, useState } from "react";
import { MapPin, TrainFront, Building2, Navigation } from "lucide-react";
import type { CityPlace, PlaceCategory } from "@/types/reroute";

interface PlaceAutocompleteProps {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  places: CityPlace[];
  iconTone?: "origin" | "destination";
}

const CATEGORY_META: Record<
  PlaceCategory,
  { label: string; badgeClass: string }
> = {
  metro_interchange: {
    label: "Metro Hub",
    badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-200",
  },
  metro_aqua: {
    label: "Aqua Metro",
    badgeClass: "bg-cyan-100 text-cyan-800 border-cyan-200",
  },
  metro_purple: {
    label: "Purple Metro",
    badgeClass: "bg-purple-100 text-purple-800 border-purple-200",
  },
  it_park: {
    label: "IT Park",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
  },
  junction: {
    label: "Junction",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
  },
  suburb: {
    label: "Area",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
};

function CategoryIcon({ category }: { category: PlaceCategory }) {
  if (
    category === "metro_aqua" ||
    category === "metro_purple" ||
    category === "metro_interchange"
  ) {
    return <TrainFront className="h-3.5 w-3.5 shrink-0 text-slate-500" />;
  }
  if (category === "it_park") {
    return <Building2 className="h-3.5 w-3.5 shrink-0 text-amber-600" />;
  }
  if (category === "junction") {
    return <Navigation className="h-3.5 w-3.5 shrink-0 text-rose-600" />;
  }
  return <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-500" />;
}

export function PlaceAutocomplete({
  label,
  placeholder,
  value,
  onChange,
  places,
  iconTone = "origin",
}: PlaceAutocompleteProps) {
  const inputId = useId();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const filtered = useMemo(() => {
    const query = value.trim().toLowerCase();
    if (!query) {
      return places.slice(0, 10);
    }
    const matches = places.filter((p) => {
      if (p.name.toLowerCase().includes(query)) return true;
      if (p.area.toLowerCase().includes(query)) return true;
      if (p.aliases?.some((a) => a.toLowerCase().includes(query))) return true;
      return false;
    });
    // Sort prefix matches first
    matches.sort((a, b) => {
      const aStarts = a.name.toLowerCase().startsWith(query) ? 0 : 1;
      const bStarts = b.name.toLowerCase().startsWith(query) ? 0 : 1;
      return aStarts - bStarts;
    });
    return matches.slice(0, 10);
  }, [places, value]);

  const selectPlace = (placeName: string) => {
    onChange(placeName);
    setIsOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setIsOpen(true);
      setActiveIndex(0);
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filtered.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? filtered.length - 1 : prev - 1));
      }
    } else if (e.key === "Enter" && isOpen && activeIndex >= 0 && filtered[activeIndex]) {
      e.preventDefault();
      selectPlace(filtered[activeIndex].name);
    } else if (e.key === "Escape") {
      setIsOpen(false);
      setActiveIndex(-1);
    }
  };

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
      <label
        htmlFor={inputId}
        className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600"
      >
        <span
          className={`inline-block h-2 w-2 rounded-full ${
            iconTone === "origin" ? "bg-cyan-600" : "bg-orange-500"
          }`}
        />
        {label}
      </label>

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
            onChange(e.target.value);
            setIsOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 shadow-xs transition focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
        />
      </div>

      {isOpen && filtered.length > 0 && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-40 mt-1.5 max-h-64 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl"
        >
          {filtered.map((place, index) => {
            const meta = CATEGORY_META[place.category];
            const isActive = index === activeIndex;
            return (
              <li
                key={place.name}
                id={`${listboxId}-opt-${index}`}
                role="option"
                aria-selected={isActive}
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectPlace(place.name);
                }}
                onMouseEnter={() => setActiveIndex(index)}
                className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition ${
                  isActive ? "bg-cyan-50 text-slate-950" : "text-slate-800 hover:bg-slate-50"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <CategoryIcon category={place.category} />
                  <div className="min-w-0">
                    <div className="truncate font-medium">{place.name}</div>
                    <div className="truncate text-[11px] text-slate-500">{place.area}</div>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                >
                  {meta.label}
                </span>
              </li>
            );
          })}
          <li className="border-t border-slate-100 px-2.5 py-1.5 text-[11px] text-slate-400">
            Tip: You can also type any custom Pune address or landmark.
          </li>
        </ul>
      )}
    </div>
  );
}
