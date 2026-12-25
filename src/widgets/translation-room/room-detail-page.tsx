"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  endTranslationRoom,
  getTranslationRoom,
  leaveTranslationRoom,
  selectRoomLanguage,
  startTranslationRoom,
} from "@/entities/translation-room/api/translation-room.api";
import type { TranslationRoom } from "@/entities/translation-room/model/translation-room.types";
import { PcmAudioCapture } from "@/shared/audio/pcm-audio-capture";
import {
  createAiAudioClient,
  DEFAULT_BE1_AUDIO_CHUNK_URL,
  type AiAudioClient,
} from "@/shared/realtime/ai-audio-client";
import { useRoomEvents } from "@/features/translation-room/model/use-room-events";

interface RoomDetailPageProps {
  roomId: string;
}

export default function RoomDetailPage({ roomId }: RoomDetailPageProps) {
  const router = useRouter();
  const [room, setRoom] = useState<TranslationRoom | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [audioActive, setAudioActive] = useState(false);
  const captureRef = useRef<PcmAudioCapture | null>(null);
  const aiClientRef = useRef<AiAudioClient | null>(null);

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
      await leaveTranslationRoom(roomId);
      router.push("/translation-rooms");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to leave room.");
    }
  };

  const handleStartAudio = async () => {
    if (!room?.mySession) return;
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
          sessionId: room.mySession.id,
          sourceLanguageCode: room.mySession.sourceLanguageCode,
          targetLanguageCodes: room.mySession.targetLanguageCodes,
        },
        mockMode,
      );
      aiClientRef.current = aiClient;
      aiClient.onError?.((err) => setError(err.message));
      await aiClient.connect();
      pendingChunks.forEach((chunk) => aiClient?.sendPcmChunk(chunk));
      pendingChunks.length = 0;
      setAudioActive(true);
    } catch (err) {
      await captureRef.current?.stop();
      captureRef.current = null;
      aiClientRef.current?.close();
      aiClientRef.current = null;
      setError(err instanceof Error ? err.message : "Unable to start microphone.");
    }
  };

  const handleStopAudio = async () => {
    try {
      await captureRef.current?.stop();
      captureRef.current = null;
      await aiClientRef.current?.finalize();
      aiClientRef.current?.close();
      aiClientRef.current = null;
      setAudioActive(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to stop microphone.");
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
            <button
              type="button"
              onClick={() =>
                audioActive
                  ? void handleStopAudio()
                  : void handleStartAudio()
              }
              className={`mt-5 w-full rounded-lg px-4 py-3 font-medium text-white ${
                audioActive ? "bg-red-600" : "bg-violet-600"
              }`}
            >
              {audioActive ? "Stop microphone" : "Start microphone"}
            </button>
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
