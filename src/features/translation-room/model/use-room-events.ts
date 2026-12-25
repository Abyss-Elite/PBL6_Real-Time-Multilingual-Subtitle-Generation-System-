"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { authenticatedFetch } from "@/lib/api/client";
import { getApiBaseUrl } from "@/entities/subtitle-session/api/subtitle-session.api";
import type { RoomSubtitleEvent } from "@/entities/translation-room/model/translation-room.types";

const RECONNECT_DELAY_MS = 2_000;

interface UseRoomEventsOptions {
  roomId: string | null;
  enabled: boolean;
  onCompleted?: () => void;
}

export function useRoomEvents({
  roomId,
  enabled,
  onCompleted,
}: UseRoomEventsOptions) {
  const [events, setEvents] = useState<RoomSubtitleEvent[]>([]);
  const [connectionState, setConnectionState] = useState<
    "disconnected" | "connecting" | "open" | "error"
  >("disconnected");
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const reconnectRef = useRef<number | null>(null);
  const lastEventIdRef = useRef("0");

  const close = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    if (reconnectRef.current !== null) {
      window.clearTimeout(reconnectRef.current);
      reconnectRef.current = null;
    }
    setConnectionState("disconnected");
  }, []);

  useEffect(() => {
    if (!roomId || !enabled) {
      queueMicrotask(close);
      return;
    }

    let stopped = false;
    const connect = async () => {
      if (stopped) return;
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setConnectionState("connecting");
      setError(null);

      try {
        const headers = new Headers({ Accept: "text/event-stream" });
        const token = localStorage.getItem("accessToken");
        if (token) headers.set("Authorization", `Bearer ${token}`);
        headers.set("Last-Event-ID", lastEventIdRef.current);

        const response = await authenticatedFetch(
          `${getApiBaseUrl()}/translation-rooms/${encodeURIComponent(roomId)}/events`,
          {
            credentials: "include",
            headers,
            signal: controller.signal,
          },
        );
        if (!response.ok) {
          const result = await response.json().catch(() => null);
          throw new Error(
            result?.message || `Request failed (${response.status})`,
          );
        }

        setConnectionState("open");
        const reader = response.body?.getReader();
        if (!reader) throw new Error("Room event stream is unavailable.");

        const decoder = new TextDecoder();
        let buffer = "";
        while (!controller.signal.aborted) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let separator = buffer.indexOf("\n\n");
          while (separator >= 0) {
            const block = buffer.slice(0, separator);
            buffer = buffer.slice(separator + 2);
            processBlock(block);
            separator = buffer.indexOf("\n\n");
          }
        }
      } catch (streamError) {
        if (controller.signal.aborted || stopped) return;
        setConnectionState("error");
        setError(
          streamError instanceof Error
            ? streamError.message
            : "Room event connection interrupted.",
        );
      }

      if (!stopped && !controller.signal.aborted) {
        reconnectRef.current = window.setTimeout(
          () => void connect(),
          RECONNECT_DELAY_MS,
        );
      }
    };

    const processBlock = (block: string) => {
      let eventName = "message";
      let eventId = "";
      let data = "";
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) {
          eventName = line.slice("event:".length).trim();
        } else if (line.startsWith("id:")) {
          eventId = line.slice("id:".length).trim();
        } else if (line.startsWith("data:")) {
          data += `${line.slice("data:".length).trim()}\n`;
        }
      }
      if (!data) return;
      const payload = JSON.parse(data.trimEnd());
      if (eventName === "room-subtitle") {
        const event = payload as RoomSubtitleEvent;
        if (eventId) lastEventIdRef.current = eventId;
        setEvents((current) => {
          const byId = new Map(current.map((item) => [item.id, item]));
          byId.set(event.id, event);
          return [...byId.values()].sort(
            (left, right) =>
              BigInt(left.id) > BigInt(right.id) ? 1 : -1,
          );
        });
      } else if (eventName === "room-completed") {
        onCompleted?.();
        close();
      }
    };

    void connect();
    return () => {
      stopped = true;
      abortControllerRef.current?.abort();
      if (reconnectRef.current !== null) {
        window.clearTimeout(reconnectRef.current);
        reconnectRef.current = null;
      }
    };
  }, [roomId, enabled, onCompleted, close]);

  const clear = useCallback(() => setEvents([]), []);
  return {
    events,
    connectionState,
    error,
    close,
    clear,
  };
}
