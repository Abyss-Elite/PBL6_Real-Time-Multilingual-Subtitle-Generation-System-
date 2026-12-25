import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TranscriptSegment } from "@/entities/subtitle-session/model/subtitle-session.types";

const { getApiBaseUrl, getSubtitleSegments } = vi.hoisted(() => ({
  getApiBaseUrl: vi.fn(() => "http://localhost:3000/api"),
  getSubtitleSegments: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/entities/subtitle-session/api/subtitle-session.api", () => ({
  getApiBaseUrl,
  getSubtitleSegments,
}));

import { useSubtitleEvents } from "./use-subtitle-events";

class MockSseStream {
  static instances: MockSseStream[] = [];
  readonly controller: ReadableStreamDefaultController<Uint8Array>;
  readonly options: RequestInit;
  readonly encoder = new TextEncoder();

  constructor(
    controller: ReadableStreamDefaultController<Uint8Array>,
    options: RequestInit,
  ) {
    this.controller = controller;
    this.options = options;
    MockSseStream.instances.push(this);
  }

  emit(eventName: string, data: unknown) {
    this.controller.enqueue(
      this.encoder.encode(
        `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`,
      ),
    );
  }
}

const segment: TranscriptSegment = {
  id: "segment-1",
  sequenceNumber: 1,
  sourceLanguageCode: "vi",
  text: "Xin chào",
  startMs: 0,
  endMs: 1000,
  confidence: null,
  translations: [{ languageCode: "en", text: "Hello" }],
};

describe("useSubtitleEvents", () => {
  beforeEach(() => {
    MockSseStream.instances = [];
    getSubtitleSegments.mockResolvedValue([]);
    localStorage.setItem("accessToken", "test-access-token");
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, options: RequestInit) =>
        Promise.resolve(
          new Response(
            new ReadableStream<Uint8Array>({
              start(controller) {
                new MockSseStream(controller, options);
              },
            }),
            {
              status: 200,
              headers: { "Content-Type": "text/event-stream" },
            },
          ),
        ),
      ),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("adds subtitle segments received through the default message event", async () => {
    const { result } = renderHook(() =>
      useSubtitleEvents({
        sessionId: "session-1",
        enabled: true,
      }),
    );

    await waitFor(() => {
      expect(MockSseStream.instances).toHaveLength(1);
    });

    await act(async () => {
      MockSseStream.instances[0].emit("message", segment);
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(result.current.segments).toEqual([segment]);
    });
  });

  it("renders backend subtitle events with persisted translation fields", async () => {
    const { result } = renderHook(() =>
      useSubtitleEvents({
        sessionId: "session-1",
        enabled: true,
      }),
    );

    await waitFor(() => {
      expect(MockSseStream.instances).toHaveLength(1);
    });

    await act(async () => {
      MockSseStream.instances[0].emit("subtitle", {
        id: "segment-2",
        sequenceNumber: 2,
        sourceLanguageCode: "vi",
        text: "Xin chào mọi người",
        startMs: 1000,
        endMs: 2000,
        confidence: null,
        translations: [
          { targetLanguageCode: "en", translatedText: "Hello everyone" },
        ],
      });
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(result.current.segments).toEqual([
        {
          id: "segment-2",
          sequenceNumber: 2,
          sourceLanguageCode: "vi",
          text: "Xin chào mọi người",
          startMs: 1000,
          endMs: 2000,
          confidence: null,
          translations: [{ languageCode: "en", text: "Hello everyone" }],
        },
      ]);
    });
  });

  it("recovers persisted translated segments if the SSE event was missed", async () => {
    vi.useFakeTimers();
    getSubtitleSegments.mockResolvedValueOnce([segment]);

    const { result } = renderHook(() =>
      useSubtitleEvents({
        sessionId: "session-1",
        enabled: true,
      }),
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    expect(getSubtitleSegments).toHaveBeenCalledWith("session-1", 0, 100);
    expect(result.current.segments).toEqual([segment]);
  });

  it("clears previous-session subtitles and ignores its late recovery", async () => {
    let resolveOldRecovery!: (segments: TranscriptSegment[]) => void;
    getSubtitleSegments
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveOldRecovery = resolve;
        }),
      )
      .mockResolvedValueOnce([]);

    const { result, rerender } = renderHook(
      ({ sessionId }) =>
        useSubtitleEvents({
          sessionId,
          enabled: true,
        }),
      { initialProps: { sessionId: "session-1" } },
    );

    const oldSessionSegment = { ...segment, sequenceNumber: 100 };
    await act(async () => {
      MockSseStream.instances[0].emit("subtitle", oldSessionSegment);
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(result.current.segments).toEqual([oldSessionSegment]);
    });

    await waitFor(() => {
      expect(getSubtitleSegments).toHaveBeenCalledWith("session-1", 0, 100);
    });

    rerender({ sessionId: "session-2" });
    await waitFor(() => {
      expect(result.current.segments).toEqual([]);
      expect(MockSseStream.instances).toHaveLength(2);
    });

    await waitFor(() => {
      expect(getSubtitleSegments).toHaveBeenCalledWith(
        "session-2",
        0,
        100,
      );
    });

    await act(async () => {
      resolveOldRecovery([oldSessionSegment]);
    });
    expect(result.current.segments).toEqual([]);
  });

  it("sends the access token in the SSE request", async () => {
    renderHook(() =>
      useSubtitleEvents({
        sessionId: "session-1",
        enabled: true,
      }),
    );

    await waitFor(() => {
      expect(MockSseStream.instances).toHaveLength(1);
    });

    const headers = MockSseStream.instances[0].options.headers as Headers;
    expect(headers.get("Authorization")).toBe("Bearer test-access-token");
  });
});
