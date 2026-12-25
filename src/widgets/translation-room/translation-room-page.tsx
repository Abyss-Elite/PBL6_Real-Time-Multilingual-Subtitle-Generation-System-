"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getLanguages } from "@/entities/language/api/language.api";
import type { Language } from "@/entities/language/model/language.types";
import {
  createTranslationRoom,
  getJoinRoomInfo,
  joinTranslationRoom,
  listTranslationRoomHistory,
} from "@/entities/translation-room/api/translation-room.api";
import type {
  JoinRoomInfo,
  RoomHistoryItem,
} from "@/entities/translation-room/model/translation-room.types";

export default function TranslationRoomPage() {
  const router = useRouter();
  const [languages, setLanguages] = useState<Language[]>([]);
  const [history, setHistory] = useState<RoomHistoryItem[]>([]);
  const [roomName, setRoomName] = useState("");
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>([]);
  const [roomCode, setRoomCode] = useState("");
  const [joinInfo, setJoinInfo] = useState<JoinRoomInfo | null>(null);
  const [joinLanguage, setJoinLanguage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getLanguages().then(setLanguages).catch((err) =>
      setError(err instanceof Error ? err.message : "Unable to load languages."),
    );
    void listTranslationRoomHistory()
      .then(setHistory)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Unable to load room history."),
      );
  }, []);

  const toggleLanguage = (code: string) => {
    setSelectedLanguages((current) =>
      current.includes(code)
        ? current.filter((item) => item !== code)
        : current.length < 3
          ? [...current, code]
          : current,
    );
  };

  const handleCreate = async () => {
    setError(null);
    if (!roomName.trim() || selectedLanguages.length === 0) {
      setError("Enter a room name and select 1-3 languages.");
      return;
    }
    setBusy(true);
    try {
      const room = await createTranslationRoom(
        roomName.trim(),
        selectedLanguages,
      );
      router.push(`/translation-rooms/${room.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create room.");
    } finally {
      setBusy(false);
    }
  };

  const handlePreview = async () => {
    setError(null);
    setJoinInfo(null);
    if (!roomCode.trim()) {
      setError("Enter a room code.");
      return;
    }
    setBusy(true);
    try {
      const info = await getJoinRoomInfo(roomCode.trim());
      setJoinInfo(info);
      setJoinLanguage(info.languages[0]?.code ?? "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Room not found.");
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async () => {
    if (!joinInfo || !joinLanguage) return;
    setError(null);
    setBusy(true);
    try {
      const room = await joinTranslationRoom(
        joinInfo.roomCode,
        joinLanguage,
      );
      router.push(`/translation-rooms/${room.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to join room.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Translation Rooms
        </h1>
        <p className="mt-1 text-slate-500">
          Create a multilingual meeting or join with a room code.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-lg bg-red-50 p-4 text-red-600">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Create room</h2>
          <label className="mt-4 block text-sm font-medium text-slate-700">
            Room name
            <input
              value={roomName}
              onChange={(event) => setRoomName(event.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <p className="mt-4 text-sm font-medium text-slate-700">
            Languages (1-3)
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {languages.map((language) => (
              <button
                key={language.code}
                type="button"
                onClick={() => toggleLanguage(language.code)}
                className={`rounded-lg border px-3 py-2 text-sm ${
                  selectedLanguages.includes(language.code)
                    ? "border-violet-600 bg-violet-50 text-violet-700"
                    : "border-slate-300"
                }`}
              >
                {language.name} ({language.code})
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleCreate()}
            className="mt-5 rounded-lg bg-violet-600 px-5 py-2.5 font-medium text-white disabled:opacity-50"
          >
            Create room
          </button>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold">Join room</h2>
          <div className="mt-4 flex gap-2">
            <input
              value={roomCode}
              onChange={(event) => setRoomCode(event.target.value.toUpperCase())}
              placeholder="Room code"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void handlePreview()}
              className="rounded-lg border border-violet-600 px-4 py-2 text-violet-700"
            >
              Find
            </button>
          </div>
          {joinInfo && (
            <div className="mt-4">
              <p className="font-medium">{joinInfo.name}</p>
              <select
                value={joinLanguage}
                onChange={(event) => setJoinLanguage(event.target.value)}
                className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                {joinInfo.languages.map((language) => (
                  <option key={language.code} value={language.code}>
                    {language.name} ({language.code})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleJoin()}
                className="mt-3 rounded-lg bg-violet-600 px-5 py-2.5 font-medium text-white"
              >
                Join room
              </button>
            </div>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-lg font-semibold">Room history</h2>
        {history.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No completed rooms yet.</p>
        ) : (
          <div className="mt-4 divide-y divide-slate-100">
            {history.map((room) => (
              <Link
                key={room.id}
                href={`/translation-rooms/${room.id}/history`}
                className="block py-3 hover:text-violet-700"
              >
                <span className="font-medium">{room.name}</span>
                <span className="ml-2 text-sm text-slate-500">
                  {room.roomCode}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
