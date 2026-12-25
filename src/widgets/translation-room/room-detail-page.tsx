"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Mic, MicOff } from "lucide-react";
import {
  endTranslationRoom,
  getTranslationRoom,
  leaveTranslationRoom,
  selectRoomLanguage,
  startTranslationRoom,
} from "@/entities/translation-room/api/translation-room.api";
import { stopSubtitleSession } from "@/entities/subtitle-session/api/subtitle-session.api";
import type { TranslationRoom } from "@/entities/translation-room/model/translation-room.types";
import { PcmAudioCapture } from "@/shared/audio/pcm-audio-capture";
import {
  createAiAudioClient,
  DEFAULT_BE1_AUDIO_CHUNK_URL,
  type AiAudioClient,
} from "@/shared/realtime/ai-audio-client";
import { useRoomEvents } from "@/features/translation-room/model/use-room-events";

type MicrophoneState =
  | "idle"
  | "starting"
  | "active"
  | "stopping"
  | "stop-failed"
  | "ended";

interface RoomDetailPageProps {
  roomId: string;
}

export default function RoomDetailPage({ roomId }: RoomDetailPageProps) {
  const router = useRouter();
  const [room, setRoom] = useState<TranslationRoom | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [microphoneState, setMicrophoneState] =
    useState<MicrophoneState>("idle");
  const [microphoneMuted, setMicrophoneMuted] = useState(false);
  const captureRef = useRef<PcmAudioCapture | null>(null);
  const aiClientRef = useRef<AiAudioClient | null>(null);
  const microphoneStateRef = useRef<MicrophoneState>("idle");
  const microphoneOperationRef = useRef(false);
  const microphoneSessionIdRef = useRef<string | null>(null);

  const updateMicrophoneState = (state: MicrophoneState) => {
    microphoneStateRef.current = state;
    setMicrophoneState(state);
  };

  const fetchRoom = useCallback(async () => {
    try {
      const current = await getTranslationRoom(roomId);
      setRoom(current);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load room.");
    }
  }, [roomId]);

  useEffect(() => {
    queueMicrotask(() => void fetchRoom());
  }, [fetchRoom]);

  useEffect(() => {
    const sessionId = room?.mySession?.id ?? null;
    if (!sessionId || microphoneSessionIdRef.current === sessionId) return;

    microphoneSessionIdRef.current = sessionId;
    updateMicrophoneState("idle");
  }, [room?.mySession?.id]);

  useEffect(() => {
    if (!room || (room.status !== "waiting" && room.status !== "active")) {
      return;
    }
    const interval = window.setInterval(() => void fetchRoom(), 2_000);
    return () => window.clearInterval(interval);
  }, [room, fetchRoom]);

  const {
    events,
    connectionState,
    error: eventsError,
  } = useRoomEvents({
    roomId,
    enabled: room?.status === "active",
    onCompleted: () => void fetchRoom(),
  });

  const handleLanguage = async (sourceLanguageCode: string) => {
    setError(null);
    try {
      setRoom(
        await selectRoomLanguage(roomId, sourceLanguageCode),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to select language.");
    }
  };

  const handleStartRoom = async () => {
    setError(null);
    try {
      setRoom(await startTranslationRoom(roomId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start room.");
    }
  };

  const handleEndRoom = async () => {
    setError(null);
    try {
      await endTranslationRoom(roomId);
      await fetchRoom();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to end room.");
    }
  };

  const handleLeave = async () => {
    setError(null);
    try {
      await captureRef.current?.stop();
      captureRef.current = null;
      aiClientRef.current?.close();
      aiClientRef.current = null;
      setMicrophoneMuted(false);
      await leaveTranslationRoom(roomId);
      router.push("/translation-rooms");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to leave room.");
    }
  };

  const handleStartAudio = async () => {
    if (!room?.mySession) return;
    if (
      microphoneOperationRef.current ||
      microphoneStateRef.current !== "idle"
    ) {
      return;
    }

    const session = room.mySession;
    microphoneOperationRef.current = true;
    updateMicrophoneState("starting");
    setError(null);
    const mockMode =
      process.env.NODE_ENV !== "production" &&
      process.env.NEXT_PUBLIC_ENABLE_MOCK_MODE === "true";
    const pendingChunks: ArrayBuffer[] = [];
    let aiClient: AiAudioClient | null = null;

    try {
      if (!mockMode) {
        const capture = new PcmAudioCapture();
        captureRef.current = capture;
        await capture.start((chunk) => {
          if (aiClient) aiClient.sendPcmChunk(chunk);
          else pendingChunks.push(chunk);
        });
      }

      aiClient = createAiAudioClient(
        {
          audioChunkUrl:
            process.env.NEXT_PUBLIC_BE1_AUDIO_CHUNK_URL ||
            DEFAULT_BE1_AUDIO_CHUNK_URL,
          sessionId: session.id,
          sourceLanguageCode: session.sourceLanguageCode,
          targetLanguageCodes: session.targetLanguageCodes,
        },
        mockMode,
      );
      aiClientRef.current = aiClient;
      aiClient.onError?.((err) => setError(err.message));
      await aiClient.connect();
      pendingChunks.forEach((chunk) => aiClient?.sendPcmChunk(chunk));
      pendingChunks.length = 0;
      setMicrophoneMuted(false);
      updateMicrophoneState("active");
    } catch (err) {
      const capture = captureRef.current;
      captureRef.current = null;
      try {
        await capture?.stop();
      } catch {
        // Preserve the startup error while still releasing the audio client.
      }
      aiClientRef.current?.close();
      aiClientRef.current = null;
      setMicrophoneMuted(false);
      updateMicrophoneState("idle");
      setError(err instanceof Error ? err.message : "Unable to start microphone.");
    } finally {
      microphoneOperationRef.current = false;
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !microphoneMuted;
    captureRef.current?.setMuted(nextMuted);
    setMicrophoneMuted(nextMuted);
  };

  const handleStopAudio = async () => {
    const sessionId = room?.mySession?.id;
    const currentState = microphoneStateRef.current;
    if (
      !sessionId ||
      microphoneOperationRef.current ||
      (currentState !== "active" && currentState !== "stop-failed")
    ) {
      return;
    }

    microphoneOperationRef.current = true;
    updateMicrophoneState("stopping");
    setError(null);
    let deliveryError: Error | null = null;
    let captureError: Error | null = null;

    try {
      const capture = captureRef.current;
      captureRef.current = null;
      try {
        await capture?.stop();
      } catch (err) {
        captureError =
          err instanceof Error ? err : new Error("Could not stop microphone capture.");
      }

      const aiClient = aiClientRef.current;
      aiClientRef.current = null;
      if (aiClient) {
        try {
          await aiClient.finalize();
        } catch (err) {
          deliveryError =
            err instanceof Error
              ? err
              : new Error("Failed to finish sending audio to BE1.");
        } finally {
          aiClient.close();
        }
      }

      await stopSubtitleSession(sessionId);
      aiClientRef.current = null;
      setMicrophoneMuted(false);
      updateMicrophoneState("ended");
      if (captureError || deliveryError) {
        const detail = captureError?.message ?? deliveryError?.message;
        setError(`Microphone session ended, but audio delivery had an error: ${detail}`);
      }
    } catch (err) {
      aiClientRef.current?.close();
      aiClientRef.current = null;
      setMicrophoneMuted(false);
      updateMicrophoneState("stop-failed");
      setError(err instanceof Error ? err.message : "Unable to stop microphone.");
    } finally {
      microphoneOperationRef.current = false;
    }
  };

  useEffect(() => {
    return () => {
      void captureRef.current?.stop();
      aiClientRef.current?.close();
    };
  }, []);

  if (!room) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-slate-500">
        Loading room...
      </div>
    );
  }

  const isHost = room.myParticipant.role === "host";
  const selectedLanguage = room.myParticipant.sourceLanguageCode;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{room.name}</h1>
          <p className="mt-1 text-slate-500">
            Room code: <strong>{room.roomCode}</strong> · {room.status}
          </p>
        </div>
        <div className="flex gap-2">
          {room.status === "waiting" && isHost && (
            <button
              type="button"
              onClick={() => void handleStartRoom()}
              className="rounded-lg bg-violet-600 px-4 py-2 text-white"
            >
              Start room
            </button>
          )}
          {room.status === "active" && isHost && (
            <button
              type="button"
              onClick={() => void handleEndRoom()}
              className="rounded-lg bg-red-600 px-4 py-2 text-white"
            >
              End room
            </button>
          )}
          {room.status === "waiting" || room.status === "active" ? (
            <button
              type="button"
              onClick={() => void handleLeave()}
              className="rounded-lg border border-slate-300 px-4 py-2"
            >
              Leave
            </button>
          ) : null}
        </div>
      </div>

      {(error || eventsError) && (
        <div role="alert" className="rounded-lg bg-red-50 p-4 text-red-600">
          {error || eventsError}
        </div>
      )}

      {room.status === "waiting" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Choose your language</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {room.languages.map((language) => (
              <button
                key={language.code}
                type="button"
                onClick={() => void handleLanguage(language.code)}
                className={`rounded-lg border px-4 py-2 ${
                  selectedLanguage === language.code
                    ? "border-violet-600 bg-violet-50 text-violet-700"
                    : "border-slate-300"
                }`}
              >
                {language.name} ({language.code})
              </button>
            ))}
          </div>
          {isHost && !selectedLanguage && (
            <p className="mt-3 text-sm text-amber-700">
              The host must select a language before starting.
            </p>
          )}
        </section>
      )}

      <section className="grid gap-6 lg:grid-cols-[0.35fr_0.65fr]">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Participants</h2>
          <div className="mt-4 space-y-3">
            {room.participants.map((participant) => (
              <div key={participant.id} className="rounded-lg bg-slate-50 p-3">
                <p className="font-medium">{participant.displayName}</p>
                <p className="text-sm text-slate-500">
                  {participant.sourceLanguageCode || "Language not selected"} ·{" "}
                  {participant.role}
                </p>
              </div>
            ))}
          </div>
          {room.status === "active" && room.mySession && (
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (
                    microphoneState === "active" ||
                    microphoneState === "stop-failed"
                  ) {
                    void handleStopAudio();
                  } else {
                    void handleStartAudio();
                  }
                }}
                disabled={
                  microphoneState === "starting" ||
                  microphoneState === "stopping" ||
                  microphoneState === "ended"
                }
                className={`flex-1 rounded-lg px-4 py-3 font-medium text-white ${
                  microphoneState === "active" ||
                  microphoneState === "stopping" ||
                  microphoneState === "stop-failed"
                    ? "bg-red-600"
                    : "bg-violet-600"
                }`}
              >
                {microphoneState === "starting"
                  ? "Starting microphone..."
                  : microphoneState === "active"
                    ? "End microphone session"
                    : microphoneState === "stopping"
                      ? "Ending microphone session..."
                      : microphoneState === "stop-failed"
                        ? "Retry ending microphone session"
                        : microphoneState === "ended"
                          ? "Microphone session ended"
                          : "Start microphone"}
              </button>
              {microphoneState === "active" && (
                <button
                  type="button"
                  aria-label="Mute microphone"
                  aria-pressed={microphoneMuted}
                  title={
                    microphoneMuted
                      ? "Unmute microphone"
                      : "Mute microphone"
                  }
                  onClick={handleToggleMute}
                  className={`inline-flex items-center gap-2 rounded-lg border px-4 py-3 font-medium ${
                    microphoneMuted
                      ? "border-red-200 bg-red-50 text-red-700"
                      : "border-slate-300 text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {microphoneMuted ? <MicOff size={18} /> : <Mic size={18} />}
                  <span>{microphoneMuted ? "Muted" : "Mute"}</span>
                </button>
              )}
            </div>
          )}
          {room.status === "active" && (
            <p className="mt-3 text-xs text-slate-500">
              SSE: {connectionState}
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Realtime subtitles</h2>
          {room.status !== "active" ? (
            <p className="mt-4 text-sm text-slate-500">
              Start the room to receive realtime subtitles.
            </p>
          ) : events.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              Waiting for speech...
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {events.map((event) => (
                <div key={event.id} className="rounded-lg border border-slate-200 p-3">
                  <p className="text-xs text-slate-500">
                    {event.participantName} · {event.languageCode}
                  </p>
                  <p className="mt-1 text-slate-900">{event.text}</p>
                   {(event.translations ?? []).map((translation) => (
                     <div
                       key={translation.targetLanguageCode}
                       className="mt-2 border-t border-slate-100 pt-2"
                     >
                       <p className="text-xs font-medium uppercase text-slate-500">
                         {translation.targetLanguageCode}
                       </p>
                       <p className="mt-1 text-slate-700">
                         {translation.translatedText}
                       </p>
                     </div>
                   ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {room.status === "completed" && (
        <Link
          href={`/translation-rooms/${room.id}/history`}
          className="inline-block rounded-lg bg-violet-600 px-5 py-2.5 text-white"
        >
          View room history
        </Link>
      )}
      {room.status === "closed" && (
        <p className="rounded-lg bg-amber-50 p-4 text-amber-800">
          Room is closing. Final callbacks are pending.
        </p>
      )}
    </div>
  );
}
