import { apiClient, authenticatedFetch } from "@/lib/api/client";
import { getApiBaseUrl } from "@/entities/subtitle-session/api/subtitle-session.api";

export interface TranscriptMedia {
  kind: "audio" | "video";
  jobId: string;
  fileName: string;
  mimeType: string;
  durationMs: string | null;
}

export interface HistoryItem {
  id: string;
  title: string | null;
  status: string;
  sourceLanguage: {
    code: string;
    name: string;
    nativeName: string | null;
  } | null;
  targetLanguages: Array<{
    code: string;
    name: string;
    nativeName?: string | null;
  }>;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  durationSeconds: number | null;
  segmentCount: number;
  media: TranscriptMedia | null;
}

export async function getTranscriptHistory(): Promise<HistoryItem[]> {
  const result = await apiClient<{ success: boolean; data: HistoryItem[] }>("/transcript-history");
  return result.data;
}

export async function getTranscriptDetail<T = unknown>(id: string): Promise<T> {
  const result = await apiClient<{ success: boolean; data: T }>(`/transcript-history/${encodeURIComponent(id)}`);
  return result.data;
}

export function deleteTranscriptHistory(id: string): Promise<{ success: boolean; message: string }> {
  return apiClient(`/transcript-history/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function updateTranscriptHistory(id: string, title: string): Promise<HistoryItem> {
  return apiClient<{ success: boolean; data: HistoryItem }>(`/transcript-history/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ title }),
  }).then((result) => result.data);
}

export async function getTranscriptMedia(
  media: TranscriptMedia,
  signal: AbortSignal,
): Promise<Blob> {
  const mediaPath =
    media.kind === "audio"
      ? `audio-jobs/${encodeURIComponent(media.jobId)}/audio`
      : `video-jobs/${encodeURIComponent(media.jobId)}/media`;
  const response = await authenticatedFetch(
    `${getApiBaseUrl()}/${mediaPath}`,
    { signal },
  );
  if (!response.ok) {
    const result = await response.json().catch(() => null) as { message?: string } | null;
    throw new Error(result?.message || `Unable to load media (${response.status}).`);
  }
  return response.blob();
}
