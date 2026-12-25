"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { authenticatedFetch } from "@/lib/api/client";
import {
  getApiBaseUrl,
  getSubtitleSegments,
} from "@/entities/subtitle-session/api/subtitle-session.api";
import type { TranscriptSegment } from "@/entities/subtitle-session/model/subtitle-session.types";
import {
  mergeSubtitleSegments,
  parseSubtitleSegment,
} from "./subtitle-event-utils";

const PERSISTED_SEGMENT_POLL_INTERVAL_MS = 2_000;
const EMPTY_SEGMENTS: TranscriptSegment[] = [];

interface UseSubtitleEventsOptions {
  sessionId: string | null;
  enabled: boolean;
  onSessionCompleted?: () => void;
}

export function useSubtitleEvents({
  sessionId,
  enabled,
  onSessionCompleted,
}: UseSubtitleEventsOptions) {
  const [connectionState, setConnectionState] = useState<
    "disconnected" | "connecting" | "open" | "error"
  >("disconnected");
  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const recoveryRef = useRef<string | null>(null);
  const segmentsRef = useRef<TranscriptSegment[]>([]);
  const activeSessionIdRef = useRef<string | null>(sessionId);
  const [segmentState, setSegmentState] = useState<{
    sessionId: string | null;
    segments: TranscriptSegment[];
  }>({ sessionId: null, segments: [] });
  const segments =
    segmentState.sessionId === sessionId
      ? segmentState.segments
      : EMPTY_SEGMENTS;

  useEffect(() => {
    segmentsRef.current = segments;
  }, [segments]);

  useEffect(() => {
    activeSessionIdRef.current = sessionId;
    recoveryRef.current = null;
  }, [sessionId]);

  const recoverMissedSegments = useCallback(async () => {
    if (!sessionId || recoveryRef.current === sessionId) return;
    const requestedSessionId = sessionId;
    recoveryRef.current = requestedSessionId;

    try {
      const knownSequences = new Set(
        segmentsRef.current.map((segment) => segment.sequenceNumber),
      );
      let contiguousSequence = 0;
      while (knownSequences.has(contiguousSequence + 1)) {
        contiguousSequence += 1;
      }
      const recovered = await getSubtitleSegments(
        requestedSessionId,
        contiguousSequence,
        100,
      );
      if (activeSessionIdRef.current !== requestedSessionId) return;
      setSegmentState((current) => {
        const existing =
          current.sessionId === requestedSessionId ? current.segments : [];
        return {
          sessionId: requestedSessionId,
          segments: mergeSubtitleSegments(existing, recovered),
        };
      });
    } catch (recoveryError) {
      if (activeSessionIdRef.current !== requestedSessionId) return;
      setError(
        recoveryError instanceof Error
          ? recoveryError.message
          : "Failed to recover subtitle segments.",
      );
    } finally {
      if (recoveryRef.current === requestedSessionId) {
        recoveryRef.current = null;
      }
    }
  }, [sessionId]);

  useEffect(() => {
    if (!sessionId || !enabled) {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      queueMicrotask(() => setConnectionState("disconnected"));
      return;
    }

    queueMicrotask(() => {
      setConnectionState("connecting");
      setError(null);
    });

    const baseUrl = getApiBaseUrl();
    const eventsUrl = `${baseUrl}/subtitle-sessions/${encodeURIComponent(sessionId)}/events`;
    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    const recoveryInterval = window.setInterval(() => {
      void recoverMissedSegments();
    }, PERSISTED_SEGMENT_POLL_INTERVAL_MS);

    const handleSubtitleEvent = (data: string) => {
      try {
        const payload = JSON.parse(data);
        const segment = parseSubtitleSegment(payload);
        if (!segment) return;
        if (activeSessionIdRef.current !== sessionId) return;
        setSegmentState((current) => {
          const existing =
            current.sessionId === sessionId ? current.segments : [];
          return {
            sessionId,
            segments: mergeSubtitleSegments(existing, [segment]),
          };
        });
      } catch {
        setError("Received an invalid subtitle event.");
      }
    };

    const processSseBlock = (block: string) => {
      let eventName = "message";
      let data = "";

      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) {
          eventName = line.slice("event:".length).trim();
        } else if (line.startsWith("data:")) {
          data += `${line.slice("data:".length).trim()}\n`;
        }
      }

      data = data.trimEnd();
      if (!data) return;

      if (eventName === "subtitle" || eventName === "message") {
        handleSubtitleEvent(data);
      } else if (eventName === "session-completed") {
        setConnectionState("disconnected");
        onSessionCompleted?.();
        abortController.abort();
        abortControllerRef.current = null;
      } else if (eventName === "error") {
        setConnectionState("error");
        setError("Subtitle event connection failed.");
      }
    };

    const connect = async () => {
      try {
        const accessToken =
          typeof window !== "undefined"
            ? localStorage.getItem("accessToken")
            : null;
        const headers = new Headers({
          Accept: "text/event-stream",
        });
        if (accessToken) {
          headers.set("Authorization", `Bearer ${accessToken}`);
        }

        const response = await authenticatedFetch(eventsUrl, {
          credentials: "include",
          headers,
          signal: abortController.signal,
        });

        if (!response.ok) {
          const result = await response.json().catch(() => null);
          throw new Error(
            result?.message || `Request failed (${response.status})`,
          );
        }

        setConnectionState("open");
        setError(null);
        void recoverMissedSegments();

        const reader = response.body?.getReader();
        if (!reader) {
          throw new Error("Subtitle event stream is unavailable.");
        }

        const decoder = new TextDecoder();
        let buffer = "";
        while (!abortController.signal.aborted) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let separatorIndex = buffer.indexOf("\n\n");
          while (separatorIndex >= 0) {
            const block = buffer.slice(0, separatorIndex);
            buffer = buffer.slice(separatorIndex + 2);
            processSseBlock(block);
            separatorIndex = buffer.indexOf("\n\n");
          }
        }
      } catch (streamError) {
        if (abortController.signal.aborted) return;
        setConnectionState("error");
        setError(
          streamError instanceof Error
            ? streamError.message
            : "Subtitle event connection interrupted.",
        );
        void recoverMissedSegments();
      }
    };

    void connect();

    return () => {
      window.clearInterval(recoveryInterval);
      abortController.abort();
      abortControllerRef.current = null;
    };
  }, [sessionId, enabled, onSessionCompleted, recoverMissedSegments]);

  const close = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setConnectionState("disconnected");
  }, []);

  const clear = useCallback(
    () => setSegmentState({ sessionId, segments: [] }),
    [sessionId],
  );

  return {
    segments,
    connectionState,
    error,
    close,
    clear,
  };
}
