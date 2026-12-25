import type { TranscriptSegment } from "@/entities/subtitle-session/model/subtitle-session.types";

function parseTranscriptSegment(value: unknown): TranscriptSegment | null {
  if (!value || typeof value !== "object") return null;
  const segment = value as Record<string, unknown>;
  if (
    typeof segment.id !== "string" ||
    typeof segment.sequenceNumber !== "number" ||
    typeof segment.text !== "string" ||
    !Array.isArray(segment.translations)
  ) {
    return null;
  }

  const translations: TranscriptSegment["translations"] = [];
  for (const translation of segment.translations) {
    if (!translation || typeof translation !== "object") return null;
    const item = translation as Record<string, unknown>;
    const languageCode = item.languageCode ?? item.targetLanguageCode;
    const text = item.text ?? item.translatedText;
    if (typeof languageCode !== "string" || typeof text !== "string") {
      return null;
    }
    translations.push({ languageCode, text });
  }

  return {
    id: segment.id,
    sequenceNumber: segment.sequenceNumber,
    sourceLanguageCode:
      typeof segment.sourceLanguageCode === "string"
        ? segment.sourceLanguageCode
        : null,
    text: segment.text,
    startMs: typeof segment.startMs === "number" ? segment.startMs : null,
    endMs: typeof segment.endMs === "number" ? segment.endMs : null,
    confidence:
      typeof segment.confidence === "number" ? segment.confidence : null,
    translations,
  };
}

export function parseSubtitleSegment(payload: unknown): TranscriptSegment | null {
  if (!payload || typeof payload !== "object") return null;
  const envelope = payload as Record<string, unknown>;
  const candidates = [
    envelope.segment,
    envelope.data,
    envelope,
  ];

  for (const candidate of candidates) {
    const segment = parseTranscriptSegment(candidate);
    if (segment) return segment;
  }

  return null;
}

export function mergeSubtitleSegments(
  existing: TranscriptSegment[],
  incoming: TranscriptSegment[],
): TranscriptSegment[] {
  const byId = new Map<string, TranscriptSegment>();

  for (const segment of existing) byId.set(segment.id, segment);
  for (const segment of incoming) byId.set(segment.id, segment);

  return [...byId.values()].sort(
    (a, b) => a.sequenceNumber - b.sequenceNumber,
  );
}
