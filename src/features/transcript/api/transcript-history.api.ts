import { apiClient } from "@/lib/api/client";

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
