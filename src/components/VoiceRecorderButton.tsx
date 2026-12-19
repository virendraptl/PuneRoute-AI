"use client";

import React, { useEffect, useRef, useState } from "react";
import { Mic, Square, Loader2 } from "lucide-react";
import type { OutputLanguage } from "@/types/reroute";

interface VoiceRecorderButtonProps {
  language: OutputLanguage;
  disabled?: boolean;
  onTranscript: (text: string) => void;
  onError: (message: string) => void;
}

const MAX_RECORD_SECONDS = 45;

export function VoiceRecorderButton({
  language,
  disabled,
  onTranscript,
  onError,
}: VoiceRecorderButtonProps) {
  const [state, setState] = useState<"idle" | "recording" | "transcribing">("idle");
  const [seconds, setSeconds] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const stopRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  };

  const startRecording = async () => {
    onError("");
    if (
      typeof window === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      onError("Voice recording is not supported in this browser. Please type your alert.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const preferredMimes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ];
      const chosenMime =
        preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || "";

      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;

        const blobMime = recorder.mimeType || chosenMime || "audio/webm";
        const audioBlob = new Blob(chunksRef.current, { type: blobMime });
        chunksRef.current = [];

        if (audioBlob.size < 400) {
          setState("idle");
          onError("Recording was too short. Tap the mic and speak your Pune traffic alert.");
          return;
        }

        setState("transcribing");
        try {
          const base64 = await blobToBase64(audioBlob);
          const res = await fetch("/api/transcribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: blobMime,
              language: "auto",
            }),
          });

          const body = (await res.json()) as {
            transcript?: string;
            warning?: string;
            error?: string;
            diagnostic?: string;
          };

          if (!res.ok) {
            onError(body.error || body.diagnostic || "Voice transcription failed.");
          } else if (body.transcript) {
            onTranscript(body.transcript);
          } else if (body.warning) {
            onError(body.warning);
          } else {
            onError("No speech detected. Please try again.");
          }
        } catch (err) {
          onError(
            err instanceof Error
              ? `Voice upload failed: ${err.message}`
              : "Voice upload failed."
          );
        } finally {
          setState("idle");
          setSeconds(0);
        }
      };

      recorder.start();
      setState("recording");
      setSeconds(0);

      timerRef.current = setInterval(() => {
        setSeconds((prev) => {
          if (prev + 1 >= MAX_RECORD_SECONDS) {
            stopRecording();
            return MAX_RECORD_SECONDS;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      onError("Microphone permission denied. Allow mic access or type your alert.");
      setState("idle");
    }
  };

  const langBadge =
    language === "mr" ? "मराठी / EN" : language === "hi" ? "हिंदी / EN" : "EN / HI / MR";

  if (state === "recording") {
    return (
      <button
        type="button"
        onClick={stopRecording}
        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400 bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-700"
        title="Stop recording and transcribe with Gemini Transcribe 1"
      >
        <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
        <Square className="h-3 w-3 fill-current" />
        Stop ({seconds}s)
      </button>
    );
  }

  if (state === "transcribing") {
    return (
      <button
        type="button"
        disabled
        className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-300 bg-cyan-50 px-3 py-1.5 text-xs font-semibold text-cyan-800 dark:border-cyan-500/40 dark:bg-cyan-950/60 dark:text-cyan-300"
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Transcribing...
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={startRecording}
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-cyan-500 hover:bg-cyan-50 hover:text-cyan-900 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-cyan-400 dark:hover:bg-cyan-950/60 dark:hover:text-cyan-200"
      title={`Speak alert in Marathi, Hindi, Hinglish, or English (${langBadge}) — powered by Gemini Transcribe 1`}
    >
      <Mic className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
      <span>Voice Alert</span>
      <span className="hidden rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-900 dark:text-slate-400 sm:inline">
        {langBadge}
      </span>
    </button>
  );
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not encode audio recording."));
    reader.onloadend = () => {
      const result = reader.result as string;
      const base64 = result.split(",")[1] || "";
      resolve(base64);
    };
    reader.readAsDataURL(blob);
  });
}
