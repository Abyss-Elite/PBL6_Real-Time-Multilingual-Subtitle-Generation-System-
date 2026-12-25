export type SubtitleSessionStatus =
  | "created"
  | "active"
  | "paused"
  | "completed"
  | "failed"
  | "stopping";

export interface SessionTargetLanguage {
  sessionId: string;
  languageCode: string;
}

export interface SubtitleSession {
  id: string;
  userId: string | null;
  sourceLanguageCode: string | null;
  status: SubtitleSessionStatus;
  autoDetectSourceLanguage: boolean;
  title: string | null;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  updatedAt: string;
  targetLanguages: SessionTargetLanguage[];
}

export interface CreateSubtitleSessionDto {
  sourceLanguageCode: string;
  targetLanguageCodes: string[];
  autoDetectSourceLanguage: boolean;
  title?: string | null;
}

export interface SegmentTranslation {
  languageCode: string;
  text: string;
}

export interface TranscriptSegment {
  id: string;
  sequenceNumber: number;
  sourceLanguageCode?: string | null;
  text: string;
  startMs: number | null;
  endMs: number | null;
  confidence: number | null;
  translations: SegmentTranslation[];
}
