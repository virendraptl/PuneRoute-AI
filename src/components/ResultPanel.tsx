"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Bike,
  Bus,
  Car,
  Check,
  Clock,
  Code2,
  Copy,
  Footprints,
  Info,
  Loader2,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Square,
  TrainFront,
  Volume2,
  VolumeX,
} from "lucide-react";
import { RouteMapPreview } from "@/components/RouteMapPreview";
import {
  buildTtsReadAloudScript,
  buildWhatsAppShareText,
} from "@/lib/client-utils";
import type {
  AlternateModeSlug,
  GeoPoint,
  ModeSlug,
  RerouteApiResponse,
  SeverityLevel,
} from "@/types/reroute";

interface ResultPanelProps {
  response: RerouteApiResponse;
  origin: string;
  destination: string;
  originCoords?: GeoPoint;
  destinationCoords?: GeoPoint;
  incidentLocation?: string;
  incidentCoords?: GeoPoint;
  departureTime: string;
  isLoading: boolean;
  isDark: boolean;
  onRetryLive: () => void;
}

const SEVERITY_STYLES: Record<
  SeverityLevel,
  { badge: string; dot: string }
> = {
  HIGH: {
    badge:
      "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
    dot: "bg-rose-500",
  },
  MEDIUM: {
    badge:
      "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
    dot: "bg-amber-500",
  },
  LOW: {
    badge:
      "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700",
    dot: "bg-slate-400",
  },
};

const MODE_DISPLAY: Record<
  ModeSlug,
  { label: string; color: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  pune_metro: {
    label: "Pune Metro",
    color:
      "bg-sky-100 text-sky-900 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30",
    Icon: TrainFront,
  },
  auto: {
    label: "Auto",
    color:
      "bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
    Icon: Car,
  },
  pmpml_bus: {
    label: "PMPML Bus",
    color:
      "bg-rose-100 text-rose-900 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
    Icon: Bus,
  },
  walk: {
    label: "Walk",
    color:
      "bg-emerald-100 text-emerald-900 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
    Icon: Footprints,
  },
  cab: {
    label: "Cab",
    color:
      "bg-indigo-100 text-indigo-900 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30",
    Icon: Car,
  },
};

const ALT_MODE_DISPLAY: Record<
  AlternateModeSlug,
  { label: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  own_car: { label: "Own Car", Icon: Car },
  own_two_wheeler: { label: "Own Two-Wheeler", Icon: Bike },
  cab_ola_uber: { label: "Cab (Ola / Uber)", Icon: Car },
  bike_taxi_rapido: { label: "Bike Taxi (Rapido)", Icon: Bike },
};

export function ResultPanel({
  response,
  origin,
  destination,
  originCoords,
  destinationCoords,
  incidentLocation,
  incidentCoords,
  departureTime,
  isLoading,
  isDark,
  onRetryLive,
}: ResultPanelProps) {
  const { data, meta } = response;
  const [showRawJson, setShowRawJson] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  // Voice Read-Aloud is OFF by default — user must explicitly opt in
  const [voiceOptIn, setVoiceOptIn] = useState(false);
  const [ttsState, setTtsState] = useState<"idle" | "loading" | "playing">("idle");
  const [ttsError, setTtsError] = useState("");
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setTtsState("idle");
  };

  useEffect(() => {
    stopAudio();
    setTtsError("");
  }, [response]);

  useEffect(() => {
    if (!voiceOptIn) {
      stopAudio();
      setTtsError("");
    }
  }, [voiceOptIn]);

  useEffect(() => {
    return () => {
      stopAudio();
    };
  }, []);

  const handlePlayTts = async () => {
    if (!voiceOptIn) return;
    if (ttsState === "playing") {
      stopAudio();
      return;
    }

    setTtsError("");
    setTtsState("loading");

    try {
      const script = buildTtsReadAloudScript(data, origin, destination, meta.language);
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: script, language: meta.language }),
      });

      const body = (await res.json()) as {
        audioBase64?: string;
        mimeType?: string;
        error?: string;
        diagnostic?: string;
      };

      if (!res.ok || !body.audioBase64) {
        setTtsError(body.error || body.diagnostic || "Voice read-aloud unavailable.");
        setTtsState("idle");
        return;
      }

      const binary = atob(body.audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }

      const blob = new Blob([bytes], { type: body.mimeType || "audio/wav" });
      const url = URL.createObjectURL(blob);
      audioUrlRef.current = url;

      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => stopAudio();
      audio.onerror = () => {
        setTtsError("Audio playback failed in this browser.");
        stopAudio();
      };

      await audio.play();
      setTtsState("playing");
    } catch (err) {
      setTtsError(
        err instanceof Error ? err.message : "Could not play voice read-aloud."
      );
      stopAudio();
    }
  };

  const shareText = buildWhatsAppShareText(data, origin, destination, departureTime);
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      // Clipboard blocked in insecure context
    }
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const severityStyle = SEVERITY_STYLES[data.severity];
  const confidencePct = Math.round(data.confidence * 100);

  const directMins = data.direct_route_est_mins;
  const rerouteMins = data.reroute_total_mins;
  const maxBarMins = Math.max(directMins, rerouteMins, 1);
  const directPct = Math.round((directMins / maxBarMins) * 100);
  const reroutePct = Math.max(12, Math.round((rerouteMins / maxBarMins) * 100));

  return (
    <div className="space-y-4">
      {/* Fallback Diagnostic Banner */}
      {meta.source === "demo_fallback" && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950 shadow-xs dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-100"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <span>Showing cached sprint response</span>
              </div>
              <p className="text-xs text-amber-900 dark:text-amber-200/90">
                Live Gemini analysis fell back to the curated Pune sprint preset response.
              </p>
              {meta.diagnostic && (
                <p className="mt-1 rounded-lg bg-amber-100/80 px-2.5 py-1.5 font-mono text-[11px] text-amber-950 break-all dark:bg-amber-950/80 dark:text-amber-200">
                  Diagnostic: {meta.diagnostic}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={isLoading}
              onClick={onRetryLive}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-amber-700 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
              Retry Live Analysis
            </button>
          </div>
        </div>
      )}

      {/* Main Triage Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
        {/* Top Status & Metadata Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            {meta.source === "live" && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Live
              </span>
            )}
            {meta.source === "lru_cache" && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300">
                <span className="h-2 w-2 rounded-full bg-sky-400" />
                Cached (session)
              </span>
            )}
            {meta.source === "demo_fallback" && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                Showing cached sprint response
              </span>
            )}

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${severityStyle.badge}`}
            >
              <span className={`h-2 w-2 rounded-full ${severityStyle.dot}`} />
              {data.severity} SEVERITY
            </span>

            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <Sparkles className="h-3 w-3 text-cyan-600 dark:text-cyan-400" />
              {confidencePct}% confidence
            </span>

            <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-semibold capitalize text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {data.incident_type.replace("_", " ")}
            </span>
          </div>

          <div className="flex items-center gap-2 text-[11px] font-medium text-slate-400 dark:text-slate-500">
            <span>{meta.model}</span>
            <span>•</span>
            <span>{meta.elapsedMs}ms</span>
          </div>
        </div>

        {/* Guardrail Invalid Alert State */}
        {!data.is_valid_traffic_alert ? (
          <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-500/30 dark:bg-indigo-950/40">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-indigo-700 dark:text-indigo-400" />
              <div className="space-y-1.5">
                <h3 className="text-sm font-bold text-indigo-950 dark:text-indigo-200">
                  Guardrail Triggered — Not a Valid Traffic Incident
                </h3>
                <p className="text-sm leading-relaxed text-indigo-900 dark:text-indigo-200/90">
                  {data.summary}
                </p>
                {data.tradeoff_note && (
                  <p className="text-xs text-indigo-700 dark:text-indigo-300/80">
                    {data.tradeoff_note}
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Summary */}
            <p className="mt-4 text-sm leading-relaxed font-medium text-slate-800 dark:text-slate-200">
              {data.summary}
            </p>

            {/* Blocked Corridors & Affected Landmarks */}
            {(data.blocked_corridors.length > 0 || data.affected_landmarks.length > 0) && (
              <div className="mt-3.5 space-y-2">
                {data.blocked_corridors.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-rose-700 dark:text-rose-400">
                      Blocked:
                    </span>
                    {data.blocked_corridors.map((corridor) => (
                      <span
                        key={corridor}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200"
                      >
                        {corridor}
                      </span>
                    ))}
                  </div>
                )}
                {data.affected_landmarks.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Landmarks:
                    </span>
                    {data.affected_landmarks.map((lm) => (
                      <span
                        key={lm}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {lm}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Hero KPI Card: Estimated Time Saved + Comparison Bar */}
            <div className="mt-5 rounded-2xl border border-slate-800 bg-slate-950 p-5 text-white shadow-inner dark:border-cyan-500/20 dark:bg-slate-950">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
                    Estimated Time Saved
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-4xl font-extrabold tracking-tight text-white">
                      {data.estimated_time_saved_mins}
                    </span>
                    <span className="text-base font-semibold text-slate-300">mins</span>
                  </div>
                </div>

                {data.recommended_modes.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {data.recommended_modes.map((slug) => {
                      const modeInfo = MODE_DISPLAY[slug];
                      const Icon = modeInfo.Icon;
                      return (
                        <span
                          key={slug}
                          className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-slate-100 ring-1 ring-white/15"
                        >
                          <Icon className="h-3.5 w-3.5 text-cyan-300" />
                          {modeInfo.label}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Comparison Bar */}
              <div className="mt-5 space-y-3">
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-300">
                      Direct Highway / Blocked Road
                    </span>
                    <span className="font-bold text-rose-400">~{directMins} mins</span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-rose-500 to-orange-500 transition-all duration-500"
                      style={{ width: `${directPct}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-cyan-200">
                      PuneRoute Multimodal Detour
                    </span>
                    <span className="font-bold text-emerald-400">~{rerouteMins} mins</span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all duration-500"
                      style={{ width: `${reroutePct}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* AI for India Action Bar: Opt-in Voice Read-Aloud (OFF by default) + WhatsApp Share */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/70">
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 select-none dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={voiceOptIn}
                    onChange={(e) => setVoiceOptIn(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 accent-cyan-500 dark:border-slate-600"
                  />
                  {voiceOptIn ? (
                    <Volume2 className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
                  )}
                  <span>Enable Voice Read-Aloud</span>
                </label>

                {voiceOptIn && (
                  <button
                    type="button"
                    disabled={ttsState === "loading"}
                    onClick={handlePlayTts}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold shadow-2xs transition ${
                      ttsState === "playing"
                        ? "bg-rose-600 text-white hover:bg-rose-700"
                        : "bg-cyan-600 text-white hover:bg-cyan-700 dark:bg-cyan-500 dark:text-slate-950 dark:hover:bg-cyan-400"
                    } disabled:opacity-60`}
                  >
                    {ttsState === "loading" ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Generating audio...
                      </>
                    ) : ttsState === "playing" ? (
                      <>
                        <Square className="h-3 w-3 fill-current" />
                        Stop Audio
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5" />
                        Listen to Reroute
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-2xs transition hover:bg-emerald-700"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  Share on WhatsApp
                </a>
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {copiedSummary ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            {ttsError && (
              <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-200">
                {ttsError}
              </p>
            )}
          </>
        )}
      </div>

      {/* Geo-Accurate Route Detour Snapshot Preview (Red Blocked vs Green/Blue Optimized) */}
      {data.is_valid_traffic_alert && (
        <RouteMapPreview
          result={data}
          origin={origin}
          destination={destination}
          originCoords={originCoords}
          destinationCoords={destinationCoords}
          incidentLocation={incidentLocation}
          incidentCoords={incidentCoords}
          isDark={isDark}
        />
      )}

      {/* Step-by-Step Multimodal Reroute Timeline */}
      {data.is_valid_traffic_alert && data.reroute_steps.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Step-by-Step Multimodal Reroute
            </h3>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Clock className="h-3.5 w-3.5" />
              Total ~{rerouteMins} mins
            </span>
          </div>

          <ol className="relative space-y-3 border-l-2 border-slate-200 pl-5 dark:border-slate-700">
            {data.reroute_steps.map((step) => {
              const modeInfo = MODE_DISPLAY[step.mode];
              const Icon = modeInfo.Icon;
              const isMetro = step.mode === "pune_metro";
              return (
                <li
                  key={`${step.step}-${step.from}`}
                  className="relative rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <span
                    className={`absolute -left-[31px] top-4 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-[11px] font-bold text-white shadow-xs dark:border-slate-900 ${
                      isMetro ? "bg-sky-500" : "bg-emerald-600"
                    }`}
                  >
                    {step.step}
                  </span>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${modeInfo.color}`}
                      >
                        <Icon className="h-3 w-3" />
                        {modeInfo.label}
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {step.from}{" "}
                        <span className="font-normal text-slate-400 dark:text-slate-500">
                          →
                        </span>{" "}
                        {step.to}
                      </span>
                    </div>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-slate-800 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700">
                      ~{step.est_mins} min
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {step.note}
                  </p>
                </li>
              );
            })}
          </ol>

          {data.tradeoff_note && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-cyan-200 bg-cyan-50/70 p-3.5 text-xs text-cyan-950 dark:border-cyan-500/30 dark:bg-cyan-950/40 dark:text-cyan-100">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-700 dark:text-cyan-400" />
              <div>
                <span className="font-bold">Commuter Tradeoff & Caveat: </span>
                {data.tradeoff_note}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Compact Alternate Modes Comparison Strip */}
      {data.is_valid_traffic_alert && data.alternate_options.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Estimated Sprint Comparison
            </h3>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
              not live Ola/Uber/Maps telemetry
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {data.alternate_options.map((opt) => {
              const metaOpt = ALT_MODE_DISPLAY[opt.mode];
              const Icon = metaOpt.Icon;
              return (
                <div
                  key={opt.mode}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                        <Icon className="h-3.5 w-3.5 text-slate-600 dark:text-slate-400" />
                        {metaOpt.label}
                      </span>
                      <span className="rounded-md bg-white px-2 py-0.5 text-xs font-extrabold text-slate-900 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700">
                        ~{opt.est_mins} min
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                      {opt.route_corridor}
                    </p>
                  </div>

                  <div className="mt-2.5 space-y-1 border-t border-slate-200/80 pt-2 text-[11px] dark:border-slate-800">
                    <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                      Est. cost: {opt.rough_cost_note}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">{opt.caveat}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* View Raw JSON Toggle (For Judges) */}
      <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setShowRawJson((prev) => !prev)}
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 transition hover:text-cyan-700 dark:text-slate-300 dark:hover:text-cyan-400"
          >
            <Code2 className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
            {showRawJson ? "Hide Raw JSON" : "View Raw JSON"}
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              Strict Schema
            </span>
          </button>

          {showRawJson && (
            <button
              type="button"
              onClick={handleCopyJson}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {copiedJson ? (
                <>
                  <Check className="h-3 w-3 text-emerald-500" />
                  Copied JSON
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  Copy JSON
                </>
              )}
            </button>
          )}
        </div>

        {showRawJson && (
          <pre className="mt-3 max-h-96 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-cyan-200">
            {JSON.stringify(data, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}
