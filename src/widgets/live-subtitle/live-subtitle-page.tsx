"use client";

import { useEffect, useState } from "react";
import LanguageSettings from "@/features/language-settings/ui/language-settings";
import LiveControls from "@/features/live-subtitle/ui/live-controls";
import SubtitleList from "@/features/live-subtitle/ui/subtitle-list";

import {
  createSubtitleSession,
  startSubtitleSession,
  stopSubtitleSession,
  getSubtitleSegments,
} from "@/entities/subtitle-session/api/subtitle-session.api";

import type {
  TranscriptSegment,
} from "@/entities/subtitle-session/model/subtitle-session.types";

type LiveStatus = "idle" | "starting" | "active" | "stopping";

export default function LiveSubtitlePage() {
  const [sourceLanguage, setSourceLanguage] = useState("vi");
  const [targetLanguages, setTargetLanguages] = useState<string[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [status, setStatus] = useState<LiveStatus>("idle");
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [error, setError] = useState<string | null>(null);

  const handleStart = async () => {
    if (!sourceLanguage || targetLanguages.length === 0) {
      setError("Please select a source and at least one target language.");
      return;
    }

    if (targetLanguages.length > 2) {
      setError("You can select a maximum of 2 target languages.");
      return;
    }

    setError(null);
    setStatus("starting");

    try {
      const session = await createSubtitleSession({
        sourceLanguageCode: sourceLanguage,
        targetLanguageCodes: targetLanguages,
        autoDetectSourceLanguage: false,
      });

      const activeSession = await startSubtitleSession(session.id);

      setSessionId(activeSession.id);
      setSegments([]);
      setStatus("active");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start session");
      setStatus("idle");
    }
  };

  const handleStop = async () => {
    if (!sessionId) return;

    setStatus("stopping");
    setError(null);

    try {
      await stopSubtitleSession(sessionId);
      setStatus("idle");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to stop session");
      setStatus("active");
    }
  };

  useEffect(() => {
    if (!sessionId || status !== "active") return;

    const loadSegments = async () => {
      try {
        const data = await getSubtitleSegments(sessionId);
        setSegments(data);
      } catch (err) {
        console.error("Failed to load segments:", err);
      }
    };

    void loadSegments();

    const interval = setInterval(() => {
      void loadSegments();
    }, 2000);

    return () => clearInterval(interval);
  }, [sessionId, status]);

  return (
    <main className="min-h-screen bg-slate-50 px-6 py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Live Subtitles
          </h1>
          <p className="mt-1 text-slate-500">
            Real-time multilingual subtitle generation
          </p>
        </div>

        <LanguageSettings
          sourceLanguage={sourceLanguage}
          targetLanguages={targetLanguages}
          onSourceChange={setSourceLanguage}
          onTargetLanguagesChange={setTargetLanguages}
          disabled={status !== "idle"}
        />

        <LiveControls
          status={status}
          onStart={handleStart}
          onStop={handleStop}
        />

        {error && (
          <div role="alert" className="rounded-lg bg-red-50 p-4 text-red-600">
            {error}
          </div>
        )}

        <SubtitleList segments={segments} />
      </div>
    </main>
  );
}