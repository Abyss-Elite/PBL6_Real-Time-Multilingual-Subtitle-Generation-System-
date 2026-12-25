import { describe, expect, it } from "vitest";
import type { TranscriptSegment } from "@/entities/subtitle-session/model/subtitle-session.types";
import {
  mergeSubtitleSegments,
  parseSubtitleSegment,
} from "./subtitle-event-utils";

function segment(
  id: string,
  sequenceNumber: number,
): TranscriptSegment {
  return {
    id,
    sequenceNumber,
    text: `text-${sequenceNumber}`,
    startMs: null,
    endMs: null,
    confidence: null,
    translations: [],
  };
}

describe("subtitle event utilities", () => {
  it("parses and validates a nested subtitle segment", () => {
    expect(
      parseSubtitleSegment({ segment: segment("a", 1) }),
    ).toMatchObject({ id: "a", sequenceNumber: 1 });
  });

  it("normalizes translations published by the backend", () => {
    expect(
      parseSubtitleSegment({
        id: "a",
        sequenceNumber: 1,
        sourceLanguageCode: "vi",
        text: "Xin chào",
        startMs: 0,
        endMs: 1000,
        confidence: null,
        translations: [
          { targetLanguageCode: "en", translatedText: "Hello" },
        ],
      }),
    ).toEqual({
      id: "a",
      sequenceNumber: 1,
      sourceLanguageCode: "vi",
      text: "Xin chào",
      startMs: 0,
      endMs: 1000,
      confidence: null,
      translations: [{ languageCode: "en", text: "Hello" }],
    });
  });

  it("rejects malformed subtitle payloads", () => {
    expect(parseSubtitleSegment({ text: "missing fields" })).toBeNull();
  });

  it("prevents duplicates and sorts by sequence number", () => {
    const result = mergeSubtitleSegments(
      [segment("a", 2), segment("b", 1)],
      [segment("a", 2), segment("c", 3)],
    );
    expect(result.map((item) => item.id)).toEqual(["b", "a", "c"]);
  });
});
