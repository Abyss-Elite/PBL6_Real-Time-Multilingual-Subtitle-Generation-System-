import type { AudioResult } from "../api/audio-jobs.api";
import type { TranscriptSegment } from "@/entities/subtitle-session/model/subtitle-session.types";

export function mergeAudioSegments(
  persistedSegments: AudioResult["session"]["segments"],
  liveSegments: TranscriptSegment[],
): AudioResult["session"]["segments"] {
  const segmentsById = new Map(
    persistedSegments.map((segment) => [segment.id, segment]),
  );

  for (const liveSegment of liveSegments) {
    const persisted = segmentsById.get(liveSegment.id);
    segmentsById.set(liveSegment.id, {
      ...persisted,
      id: liveSegment.id,
      sequenceNumber: liveSegment.sequenceNumber,
      text: liveSegment.text,
      startMs: liveSegment.startMs,
      endMs: liveSegment.endMs,
      translations: liveSegment.translations.map((translation) => ({
        targetLanguageCode: translation.languageCode,
        translatedText: translation.text,
      })),
    });
  }

  return [...segmentsById.values()].sort(
    (left, right) => left.sequenceNumber - right.sequenceNumber,
  );
}
