"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import LanguageSettings from "@/features/language-settings/ui/language-settings";
import LiveControls from "@/features/live-subtitle/ui/live-controls";
import SubtitleList from "@/features/live-subtitle/ui/subtitle-list";
import { useSubtitleEvents } from "@/features/live-subtitle/model/use-subtitle-events";
import { PcmAudioCapture } from "@/shared/audio/pcm-audio-capture";
import { getLanguages } from "@/entities/language/api/language.api";
import { useAppSettings } from "@/shared/settings/SettingsProvider";
import { translate } from "@/shared/i18n";
import { VocabularyAnalyzeDialog } from "@/features/vocabulary/ui/VocabularyAnalyzeDialog";
import type { Language } from "@/entities/language/model/language.types";
import type { TranscriptSegment } from "@/entities/subtitle-session/model/subtitle-session.types";
import {
  createAiAudioClient,
  DEFAULT_BE1_AUDIO_CHUNK_URL,
  type AiAudioClient,
} from "@/shared/realtime/ai-audio-client";

import {
  createSubtitleSession,
  getSubtitleSession,
  startSubtitleSession,
  stopSubtitleSession,
} from "@/entities/subtitle-session/api/subtitle-session.api";

type LiveStatus =
  | "idle"
  | "starting"
  | "active"
  | "stopping"
  | "completed"
  | "failed";

const COMPLETION_TIMEOUT_MS = 60_000;

export default function LiveSubtitlePage() {
  const { preferences } = useAppSettings();
  const t = (key: Parameters<typeof translate>[1]) => translate(preferences.displayLanguage, key);
  const [sourceLanguage, setSourceLanguage] = useState("");
  const [targetLanguages, setTargetLanguages] = useState<string[]>([]);
  const [languageOptions, setLanguageOptions] = useState<Language[]>([]);
  const [vocabularyTarget, setVocabularyTarget] = useState<{ segment: TranscriptSegment; term: string; source: string; target: string } | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [status, setStatus] = useState<LiveStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const captureRef = useRef<PcmAudioCapture | null>(null);
  const aiClientRef = useRef<AiAudioClient | null>(null);
  const completionTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    getLanguages()
      .then((availableLanguages) => {
        if (!active) return;
        setLanguageOptions(availableLanguages);
        const findCode = (value: string) => availableLanguages.find((language) => language.code === value || language.name.toLowerCase() === value.toLowerCase())?.code;
        const source = findCode(preferences.sourceLanguage) || "vi";
        const target = findCode(preferences.targetLanguage) || "en";
        setSourceLanguage(source);
        setTargetLanguages(target === source ? [] : [target]);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load language settings.");
      })
      .finally(() => { if (active) setSettingsLoading(false); });
    return () => { active = false; };
  }, [preferences.sourceLanguage, preferences.targetLanguage]);

  const mockMode =
    process.env.NODE_ENV !== "production" &&
    process.env.NEXT_PUBLIC_ENABLE_MOCK_MODE === "true";

  const handleSessionCompleted = useCallback(() => {
    if (completionTimeoutRef.current !== null) {
      window.clearTimeout(completionTimeoutRef.current);
      completionTimeoutRef.current = null;
    }
    setStatus((current) =>
      current === "stopping" || current === "failed"
        ? "completed"
        : "idle",
    );
  }, []);

  const {
    segments,
    connectionState,
    error: sseError,
    close: closeSse,
  } = useSubtitleEvents({
    sessionId,
    enabled:
      status === "starting" ||
      status === "active" ||
      status === "stopping",
    onSessionCompleted: handleSessionCompleted,
  });

  const handleStart = async () => {
    if (!sourceLanguage) {
      setError(t("selectSourceLanguage"));
      return;
    }
    if (targetLanguages.length === 0) {
      setError(t("selectTargetLanguage"));
      return;
    }
    if (targetLanguages.length > 2) {
      setError(t("maxTargetLanguages"));
      return;
    }
    if (
      new Set(targetLanguages).size !== targetLanguages.length ||
      targetLanguages.includes(sourceLanguage)
    ) {
      setError(
        t("invalidTargetLanguages"),
      );
      return;
    }

    setError(null);
    setStatus("starting");

    try {
      let aiClient: AiAudioClient | null = null;
      const pendingChunks: ArrayBuffer[] = [];

      if (!mockMode) {
        const capture = new PcmAudioCapture();
        captureRef.current = capture;
        await capture.start((chunk) => {
          if (aiClient) {
            aiClient.sendPcmChunk(chunk);
            return;
          }
          pendingChunks.push(chunk);
        });
      }

      const session = await createSubtitleSession({
        sourceLanguageCode: sourceLanguage,
        targetLanguageCodes: targetLanguages,
        autoDetectSourceLanguage: false,
      });

      const activeSession = await startSubtitleSession(session.id);

      setSessionId(activeSession.id);

      aiClient = createAiAudioClient(
        {
          audioChunkUrl:
            process.env.NEXT_PUBLIC_BE1_AUDIO_CHUNK_URL ||
            DEFAULT_BE1_AUDIO_CHUNK_URL,
          sessionId: activeSession.id,
          sourceLanguageCode: sourceLanguage,
          targetLanguageCodes: targetLanguages,
        },
        mockMode,
      );
      aiClientRef.current = aiClient;
      aiClient.onError?.((aiError) => setError(aiError.message));

      try {
        await aiClient.connect();
        if (!mockMode) {
          pendingChunks.forEach((chunk) => aiClient?.sendPcmChunk(chunk));
          pendingChunks.length = 0;
        }
        setStatus("active");
      } catch (aiError) {
        await captureRef.current?.stop();
        captureRef.current = null;
        setError(
          aiError instanceof Error
            ? aiError.message
            : "BE1 audio connection is unavailable.",
        );
        setStatus("active");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("failedToStartSession"));
      setStatus("idle");
      await captureRef.current?.stop();
      captureRef.current = null;
      aiClientRef.current = null;
    }
  };

  const handleStop = async () => {
    if (!sessionId) return;

    setStatus("stopping");
    setError(null);

    try {
      await captureRef.current?.stop();
      captureRef.current = null;
      let finalizeError: Error | null = null;
      try {
        await aiClientRef.current?.finalize();
      } catch (err) {
        finalizeError =
          err instanceof Error
            ? err
            : new Error("Failed to finish sending audio to BE1.");
      }
      await stopSubtitleSession(sessionId);
      aiClientRef.current?.close();
      aiClientRef.current = null;
      completionTimeoutRef.current = window.setTimeout(() => {
        void (async () => {
          try {
            const currentSession = await getSubtitleSession(sessionId);
            if (currentSession.status === "completed") {
              setStatus("completed");
              return;
            }

            setError(
              "BE1 did not confirm session completion. Please check the BE1 callback.",
            );
            setStatus("failed");
          } catch (recoveryError) {
            setError(
              recoveryError instanceof Error
                ? recoveryError.message
                : "Failed to verify session completion.",
            );
            setStatus("failed");
          } finally {
            completionTimeoutRef.current = null;
          }
        })();
      }, COMPLETION_TIMEOUT_MS);
      if (finalizeError) {
        setError(`Session stopped, but BE1 audio delivery failed: ${finalizeError.message}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t("failedToStopSession"));
      setStatus("active");
    }
  };

  useEffect(() => {
    return () => {
      if (completionTimeoutRef.current !== null) {
        window.clearTimeout(completionTimeoutRef.current);
      }
      void captureRef.current?.stop();
      aiClientRef.current?.close();
      closeSse();
    };
  }, [closeSse]);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {t("liveSubtitles")}
        </h1>
        <p className="mt-1 text-slate-500">
          {t("liveSubtitleDescription")}
        </p>
      </div>

      {settingsLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-500">{t("loadingLanguages")}</div>
      ) : <LanguageSettings
        sourceLanguage={sourceLanguage}
        targetLanguages={targetLanguages}
        displayLanguage={preferences.displayLanguage}
        onSourceChange={setSourceLanguage}
        onTargetLanguagesChange={setTargetLanguages}
        disabled={
          status === "starting" ||
          status === "active" ||
          status === "stopping"
        }
      />}

      <LiveControls
        status={status}
        onStart={handleStart}
        onStop={handleStop}
        connectionState={connectionState}
        startDisabled={settingsLoading}
        labels={{ title: t("liveControls"), start: t("start"), stop: t("stop"), starting: t("starting"), sse: "SSE" }}
      />

      {mockMode && (
        <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Mock/test mode: BE1 audio processing is disabled. Sessions and persisted subtitle events still use BE2/SSE.
        </div>
      )}

      {!mockMode && status === "active" && !error && (
        <div role="status" className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
          PCM audio chunks are being sent to BE1. Session management and subtitle events use BE2.
        </div>
      )}

      {(error || sseError) && (
        <div role="alert" className="break-words rounded-lg bg-red-50 p-4 text-red-600">
          {error || sseError}
        </div>
      )}

      <SubtitleList segments={segments} showSource={preferences.showSource} showTranslated={preferences.showTranslated} fontSize={preferences.fontSize} autoScroll={preferences.autoScroll} title={t("realtimeSubtitles")} emptyText={t("subtitlesEmpty")} addLabel={t("addToNotebook")} originalLabel={t("originalSubtitle")} sourceLanguageCode={sourceLanguage} onAnalyze={(segment, term, fromLanguage, toLanguage) => setVocabularyTarget({ segment, term, source: fromLanguage || sourceLanguage, target: toLanguage || targetLanguages[0] || "" })} />
      {vocabularyTarget && sessionId && <VocabularyAnalyzeDialog initialTerm={vocabularyTarget.term} context={vocabularyTarget.segment.text} languages={languageOptions} initialSource={vocabularyTarget.source} initialTarget={vocabularyTarget.target} sessionId={sessionId} segmentId={vocabularyTarget.segment.id} onClose={() => setVocabularyTarget(null)}/>}
    </div>
  );
}
