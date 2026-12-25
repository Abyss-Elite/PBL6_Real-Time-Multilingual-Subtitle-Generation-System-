import { getApiBaseUrl } from "@/entities/subtitle-session/api/subtitle-session.api";
import { authenticatedFetch } from "@/lib/api/client";

export interface VocabularyEntry {
  id: string;
  term: string;
  sourceLanguageCode: string;
  targetLanguageCode: string;
  sourceContext: string | null;
  translation: string;
  definition: string;
  partOfSpeech: string | null;
  pronunciation: string | null;
  exampleSentence: string | null;
  collocations: string[];
  relatedWords: string[];
  sessionId: string | null;
  segmentId: string | null;
  notes: string | null;
  isMastered: boolean;
  createdAt: string;
  sourceLanguage?: { name: string; code: string };
  targetLanguage?: { name: string; code: string };
}
export interface VocabularyAnalysis {
  translation: string;
  definition: string;
  partOfSpeech: string | null;
  pronunciation: string | null;
  exampleSentence: string | null;
  collocations: string[];
  relatedWords: string[];
}
export interface VocabularyContext {
  term: string;
  context: string;
  sourceLanguageCode: string;
  targetLanguageCode: string;
  sessionId?: string;
  segmentId?: string;
}

function authHeaders() {
  const token = typeof window === "undefined" ? "" : localStorage.getItem("accessToken") || "";
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await authenticatedFetch(`${getApiBaseUrl()}${path}`, { ...options, headers: { ...authHeaders(), ...options?.headers } });
  const result = await response.json().catch(() => ({})) as { success?: boolean; data?: T; message?: string };
  if (!response.ok || result.success === false || result.data === undefined) throw new Error(result.message || `Yêu cầu lỗi (${response.status}).`);
  return result.data;
}

export function analyzeVocabulary(input: VocabularyContext) {
  return request<VocabularyAnalysis>("/vocabulary/analyze", { method: "POST", body: JSON.stringify(input) });
}
export function saveVocabularyEntry(input: VocabularyContext & { analysis: VocabularyAnalysis }) {
  return request<VocabularyEntry>("/vocabulary", { method: "POST", body: JSON.stringify(input) });
}
export function getVocabulary(query = "") {
  const params = query ? `?q=${encodeURIComponent(query)}` : "";
  return request<VocabularyEntry[]>(`/vocabulary${params}`);
}
export function updateVocabularyMastered(id: string, isMastered: boolean) {
  return request<VocabularyEntry>(`/vocabulary/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ isMastered }) });
}
export function deleteVocabulary(id: string) {
  return request<{ id: string }>(`/vocabulary/${encodeURIComponent(id)}`, { method: "DELETE" });
}
