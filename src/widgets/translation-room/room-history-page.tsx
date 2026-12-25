"use client";

import { useEffect, useState } from "react";
import { getTranslationRoomHistory } from "@/entities/translation-room/api/translation-room.api";
import type { RoomHistoryDetail } from "@/entities/translation-room/model/translation-room.types";

interface RoomHistoryPageProps {
  roomId: string;
}

export default function RoomHistoryPage({
  roomId,
}: RoomHistoryPageProps) {
  const [detail, setDetail] = useState<RoomHistoryDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void getTranslationRoomHistory(roomId)
      .then(setDetail)
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : "Unable to load room history.",
        ),
      );
  }, [roomId]);

  if (error) {
    return (
      <div role="alert" className="rounded-lg bg-red-50 p-4 text-red-600">
        {error}
      </div>
    );
  }
  if (!detail) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-slate-500">
        Loading transcript...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {detail.room.name}
        </h1>
        <p className="mt-1 text-slate-500">
          Room code: {detail.room.roomCode}
        </p>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        {detail.segments.length === 0 ? (
          <p className="text-sm text-slate-500">No transcript segments.</p>
        ) : (
          <div className="space-y-4">
            {detail.segments.map((segment) => (
              <div
                key={segment.id}
                className="rounded-lg border border-slate-200 p-4"
              >
                <p className="text-xs text-slate-500">
                  {segment.speaker.displayName} ·{" "}
                  {segment.sourceLanguageCode || "unknown"} ·{" "}
                  {new Date(segment.createdAt).toLocaleString()}
                </p>
                <p className="mt-2 font-medium text-slate-900">
                  {segment.text}
                </p>
                {segment.translations.map((translation) => (
                  <div
                    key={translation.languageCode}
                    className="mt-3 border-t border-slate-100 pt-3"
                  >
                    <p className="text-xs uppercase text-slate-500">
                      {translation.languageCode}
                    </p>
                    <p className="mt-1 text-slate-700">
                      {translation.text}
                    </p>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
