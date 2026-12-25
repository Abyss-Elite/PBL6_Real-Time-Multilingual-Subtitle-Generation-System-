import { describe, expect, it } from "vitest";
import type { TranscriptSegment } from "@/entities/subtitle-session/model/subtitle-session.types";
import { mergeAudioSegments } from "./audio-result.utils";

describe("mergeAudioSegments", () => {
  it("keeps a realtime translation when an older database snapshot arrives", () => {
    const persistedSegments = [
      {
        id: "segment-1",
        sequenceNumber: 1,
        text: "Hello",
        startMs: 0,
        endMs: 1000,
        translations: [],
      },
    ];
    const liveSegments: TranscriptSegment[] = [
      {
        id: "segment-1",
        sequenceNumber: 1,
        text: "Hello",
        startMs: 0,
        endMs: 1000,
        confidence: null,
        translations: [{ languageCode: "vi", text: "Xin chào" }],
      },
    ];

    expect(mergeAudioSegments(persistedSegments, liveSegments)).toEqual([
      {
        ...persistedSegments[0],
        translations: [
          { targetLanguageCode: "vi", translatedText: "Xin chào" },
        ],
      },
    ]);
  });
});
