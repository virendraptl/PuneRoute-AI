"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeftRight,
  Clock,
  CloudRain,
  ImagePlus,
  Languages,
  Loader2,
  MapPin,
  Navigation,
  Sparkles,
  TrainFront,
  X,
  Zap,
} from "lucide-react";
import { PlaceAutocomplete } from "@/components/PlaceAutocomplete";
import { ResultPanel } from "@/components/ResultPanel";
import { VoiceRecorderButton } from "@/components/VoiceRecorderButton";
import { PUNE_TRANSIT_PACK } from "@/data/cities/pune";
import {
  DEMO_FALLBACK_RESPONSES,
  DEMO_PRESETS,
  type DemoPreset,
  matchDemoPreset,
} from "@/data/presets";
import {
  type CompressedImage,
  compressImageFile,
  fetchJsonWithRetry,
} from "@/lib/client-utils";
import type {
  OutputLanguage,
  RerouteApiResponse,
  RerouteRequestPayload,
} from "@/types/reroute";

const LANGUAGE_OPTIONS: Array<{ id: OutputLanguage; label: string; native: string }> = [
  { id: "en", label: "English", native: "EN" },
  { id: "hi", label: "Hindi", native: "हिंदी" },
  { id: "mr", label: "Marathi", native: "मराठी" },
];

export function PuneRouteApp() {
  const [origin, setOrigin] = useState("Hinjawadi Phase 1");
  const [destination, setDestination] = useState("Viman Nagar");
  const [departureTime, setDepartureTime] = useState("18:30");
  const [alertText, setAlertText] = useState("");
  const [language, setLanguage] = useState<OutputLanguage>("en");

  const [image, setImage] = useState<CompressedImage | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [loadingSeconds, setLoadingSeconds] = useState(0);
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    diagnostic?: string;
  } | null>(null);
  const [voiceMessage, setVoiceMessage] = useState("");
  const [response, setResponse] = useState<RerouteApiResponse | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const loadingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (loadingTimerRef.current) clearInterval(loadingTimerRef.current);
    };
  }, []);

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setErrorBanner({
        message: "Please upload a valid road photo (JPEG, PNG, or WebP).",
      });
      return;
    }
    try {
      setErrorBanner(null);
      const compressed = await compressImageFile(file);
      setImage(compressed);
    } catch (err) {
      setErrorBanner({
        message:
          err instanceof Error ? err.message : "Could not process uploaded image.",
      });
    }
  };

  const applyPreset = (preset: DemoPreset) => {
    setOrigin(preset.origin);
    setDestination(preset.destination);
    setDepartureTime(preset.departureTime);
    setAlertText(preset.alertText);
    setImage(null);
    setErrorBanner(null);
    setVoiceMessage("");
  };

  const handleSwapPlaces = () => {
    setOrigin(destination);
    setDestination(origin);
  };

  const runAnalysis = async (options?: {
    bypassCache?: boolean;
    overridePayload?: Partial<RerouteRequestPayload>;
  }) => {
    const reqOrigin = (options?.overridePayload?.origin ?? origin).trim();
    const reqDestination = (options?.overridePayload?.destination ?? destination).trim();
    const reqDeparture = (options?.overridePayload?.departureTime ?? departureTime).trim();
    const reqAlert = (options?.overridePayload?.alertText ?? alertText).trim();
    const reqLang = options?.overridePayload?.language ?? language;

    if (!reqAlert && !image) {
      setErrorBanner({
        message:
          "Please paste a Pune traffic alert, tap Voice Alert to speak, or upload a road photo.",
      });
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setLoadingSeconds(0);
    setErrorBanner(null);

    if (loadingTimerRef.current) clearInterval(loadingTimerRef.current);
    loadingTimerRef.current = setInterval(() => {
      setLoadingSeconds((s) => s + 1);
    }, 1000);

    const payload: RerouteRequestPayload = {
      origin: reqOrigin,
      destination: reqDestination,
      departureTime: reqDeparture || "18:30",
      alertText: reqAlert,
      language: reqLang,
      ...(image
        ? { imageBase64: image.base64, imageMimeType: image.mimeType }
        : {}),
      ...(options?.bypassCache ? { bypassCache: true } : {}),
    };

    const result = await fetchJsonWithRetry<RerouteApiResponse>(
      "/api/reroute",
      payload,
      {
        signal: controller.signal,
        timeoutMs: 30_000,
        maxRetries: 1,
        backoffMs: 500,
      }
    );

    if (loadingTimerRef.current) {
      clearInterval(loadingTimerRef.current);
      loadingTimerRef.current = null;
    }
    setIsLoading(false);

    if (result.ok && result.data) {
      setResponse(result.data);
      return;
    }

    if (result.status === 499) {
      // User cancelled
      return;
    }

    // Client-side network/502 fallback for the 4 sprint presets (never cached in server LRU)
    const matchedPreset = matchDemoPreset(reqOrigin, reqDestination, reqAlert);
    if (matchedPreset && !image) {
      const fallback = DEMO_FALLBACK_RESPONSES[matchedPreset.id];
      if (fallback) {
        setResponse({
          data: fallback,
          meta: {
            source: "demo_fallback",
            model: "gemini-3.5-flash-lite",
            elapsedMs: result.elapsedMs,
            language: reqLang,
            presetId: matchedPreset.id,
            diagnostic: result.diagnostic,
          },
        });
        return;
      }
    }

    setErrorBanner({
      message: result.error || "Unable to complete traffic reroute analysis.",
      diagnostic: result.diagnostic,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runAnalysis();
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setIsLoading(false);
  };

  const primaryPreset = DEMO_PRESETS[0];
  const backupPresets = DEMO_PRESETS.slice(1);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Pune Metro Aqua + Purple Signature Top Bar */}
      <div className="h-1.5 w-full bg-gradient-to-r from-cyan-600 via-purple-600 to-orange-500" />

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950 text-cyan-400 shadow-xs">
              <TrainFront className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-slate-950">
                  PuneRoute <span className="text-cyan-700">AI</span>
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full border border-cyan-200 bg-cyan-50 px-2 py-0.5 text-[11px] font-bold text-cyan-800">
                  <MapPin className="h-3 w-3" />
                  Pune • Active
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Smart Multimodal Commute & Incident Rerouter • AI for India
              </p>
            </div>
          </div>

          {/* Output Language Switcher */}
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1 text-xs font-semibold text-slate-500 sm:inline-flex">
              <Languages className="h-3.5 w-3.5" />
              Output:
            </span>
            <div
              role="group"
              aria-label="Output language"
              className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLanguage(opt.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                    language === opt.id
                      ? "bg-white text-slate-950 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {opt.native}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* Curated Sprint Data Notice Strip */}
      <div className="border-b border-slate-200/80 bg-slate-100/80">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-[11px] text-slate-600 sm:px-6">
          <span>
            <strong>Curated Pune Sprint Knowledge Base:</strong> Operational Aqua Line (Vanaz–Ramwadi) & Purple Line (PCMC–Swargate via Civil Court), PMPML feeders & autos — not live GTFS.
          </span>
          <span className="font-semibold text-slate-500">
            Powered by Gemini 3.5 Flash-Lite + Transcribe 1 + 3.8 TTS
          </span>
        </div>
      </div>

      {/* Main Responsive Two-Column Layout */}
      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Left / Top Panel: Inputs, Presets, Voice & Photo */}
        <section className="lg:col-span-5">
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            {/* Hero Demo Preset + 3 Backup Presets */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => applyPreset(primaryPreset)}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-orange-300 bg-gradient-to-r from-orange-500 to-amber-500 px-4 py-3 text-left text-white shadow-sm transition hover:from-orange-600 hover:to-amber-600"
              >
                <div className="flex items-center gap-2.5">
                  <CloudRain className="h-5 w-5 shrink-0" />
                  <div>
                    <div className="text-sm font-extrabold">
                      {primaryPreset.label}
                    </div>
                    <div className="text-[11px] text-orange-50">
                      Hinjawadi Phase 1 → Viman Nagar • 18:30 Monsoon Alert
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide">
                  1-Click
                </span>
              </button>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {backupPresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="flex flex-col items-start rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:border-cyan-400 hover:bg-cyan-50/60"
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wide text-cyan-700">
                      {preset.badge}
                    </span>
                    <span className="mt-0.5 text-xs font-bold text-slate-800">
                      {preset.shortLabel}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Origin & Destination with Swap */}
              <div className="space-y-3">
                <PlaceAutocomplete
                  label="Origin"
                  placeholder="e.g., Hinjawadi Phase 1, Baner, Kothrud..."
                  value={origin}
                  onChange={setOrigin}
                  places={PUNE_TRANSIT_PACK.places}
                  iconTone="origin"
                />

                <div className="flex items-center justify-end -my-1">
                  <button
                    type="button"
                    onClick={handleSwapPlaces}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                    title="Swap Origin and Destination"
                  >
                    <ArrowLeftRight className="h-3 w-3" />
                    Swap
                  </button>
                </div>

                <PlaceAutocomplete
                  label="Destination"
                  placeholder="e.g., Viman Nagar, Kharadi, Shivajinagar..."
                  value={destination}
                  onChange={setDestination}
                  places={PUNE_TRANSIT_PACK.places}
                  iconTone="destination"
                />
              </div>

              {/* Departure Time */}
              <div>
                <label
                  htmlFor="departure-time"
                  className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  <Clock className="h-3.5 w-3.5 text-slate-500" />
                  Departure Time (IST)
                </label>
                <input
                  id="departure-time"
                  type="time"
                  value={departureTime}
                  onChange={(e) => setDepartureTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 shadow-xs transition focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                />
              </div>

              {/* Crowdsourced Alert Text + Voice Recorder */}
              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="alert-text"
                    className="text-xs font-semibold uppercase tracking-wide text-slate-600"
                  >
                    WhatsApp / X Traffic Alert
                  </label>
                  <VoiceRecorderButton
                    language={language}
                    disabled={isLoading}
                    onTranscript={(transcript) => {
                      setVoiceMessage("Voice alert transcribed with Pune landmark vocabulary.");
                      setAlertText((prev) =>
                        prev.trim() ? `${prev.trim()} ${transcript}` : transcript
                      );
                    }}
                    onError={(msg) => setVoiceMessage(msg)}
                  />
                </div>

                <textarea
                  id="alert-text"
                  rows={4}
                  value={alertText}
                  onChange={(e) => setAlertText(e.target.value)}
                  placeholder='Paste or speak an alert in English, Hinglish, Hindi, or Marathi — e.g. "Heavy waterlogging near Wakad bridge, traffic stalled both ways..."'
                  className="w-full resize-y rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-xs transition focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                />
                {voiceMessage && (
                  <p className="mt-1.5 text-xs font-medium text-cyan-800">
                    {voiceMessage}
                  </p>
                )}
              </div>

              {/* Optional Road Photo Dropzone */}
              <div>
                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Road Photo (Optional — Multimodal Vision)
                </span>

                {image ? (
                  <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <div className="flex items-center gap-3">
                      <img
                        src={image.previewUrl}
                        alt="Uploaded road condition preview"
                        className="h-16 w-20 rounded-lg object-cover ring-1 ring-slate-200"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold text-slate-800">
                          {image.fileName}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          Compressed {image.originalKb} KB → {image.compressedKb} KB for fast analysis
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setImage(null);
                          if (fileInputRef.current) fileInputRef.current.value = "";
                        }}
                        className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-50 hover:text-rose-600"
                        aria-label="Remove uploaded road photo"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      void handleFileSelected(e.dataTransfer.files?.[0]);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-5 text-center transition ${
                      isDragging
                        ? "border-cyan-500 bg-cyan-50"
                        : "border-slate-300 bg-slate-50/70 hover:border-cyan-400 hover:bg-cyan-50/30"
                    }`}
                  >
                    <ImagePlus className="h-5 w-5 text-slate-400" />
                    <span className="mt-1.5 text-xs font-semibold text-slate-700">
                      Drop a road photo or tap to upload / capture
                    </span>
                    <span className="mt-0.5 text-[11px] text-slate-400">
                      JPEG, PNG, or WebP • Auto-resized client-side
                    </span>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => void handleFileSelected(e.target.files?.[0])}
                    />
                  </div>
                )}
              </div>

              {/* Error Banner */}
              {errorBanner && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900"
                >
                  <div className="flex items-start gap-2 font-semibold">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{errorBanner.message}</span>
                  </div>
                  {errorBanner.diagnostic && (
                    <p className="mt-1.5 rounded bg-rose-100/80 px-2 py-1 font-mono text-[10px] text-rose-950 break-all">
                      {errorBanner.diagnostic}
                    </p>
                  )}
                </div>
              )}

              {/* Analyze & Reroute CTA */}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-950 px-5 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-cyan-800 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Analyzing Pune Corridors ({loadingSeconds}s)...
                    </>
                  ) : (
                    <>
                      <Navigation className="h-4 w-4 text-cyan-300" />
                      Analyze & Reroute
                    </>
                  )}
                </button>

                {isLoading && (
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </div>
        </section>

        {/* Right / Main Panel: Reroute Results */}
        <section className="lg:col-span-7">
          {response ? (
            <ResultPanel
              response={response}
              origin={origin}
              destination={destination}
              departureTime={departureTime}
              isLoading={isLoading}
              onRetryLive={() => void runAnalysis({ bypassCache: true })}
            />
          ) : (
            <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 rounded-full border border-cyan-200 bg-cyan-50 px-3 py-1 text-xs font-bold text-cyan-800">
                  <Sparkles className="h-3.5 w-3.5" />
                  Ready for Live Pune Commute Triage
                </div>

                <h2 className="text-2xl font-extrabold tracking-tight text-slate-950">
                  Turn messy WhatsApp & X traffic alerts into a clean Pune Metro + feeder detour.
                </h2>

                <p className="text-sm leading-relaxed text-slate-600">
                  Click{" "}
                  <strong className="text-orange-600">
                    Load Wakad Waterlogging Demo
                  </strong>{" "}
                  on the left, record a voice alert in{" "}
                  <strong>Marathi, Hindi, Hinglish, or English</strong>, or drop a road photo to get a strict-schema severity triage and multimodal reroute.
                </p>

                <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <TrainFront className="h-4 w-4 text-purple-600" />
                      Real Pune Metro KB
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      Grounded in operational Aqua (Vanaz–Ramwadi) & Purple (PCMC–Swargate) lines via Civil Court.
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <Zap className="h-4 w-4 text-cyan-600" />
                      Multimodal + Voice
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      Text, road photos, and voice alerts (with Pune landmark vocabulary) + opt-in TTS read-aloud.
                    </p>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <AlertCircle className="h-4 w-4 text-amber-600" />
                      Guardrail Calibrated
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      Rejects jokes, memes, and unrelated photos cleanly without fabricating fake detours.
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-400">
                <span>60+ Pune IT parks, suburbs, junctions & operational Metro stations</span>
                <span>In-session LRU cache (15m TTL) + Demo Fallbacks</span>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
