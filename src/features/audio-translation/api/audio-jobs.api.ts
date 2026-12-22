import { getApiBaseUrl } from "@/entities/subtitle-session/api/subtitle-session.api";

export interface AudioJob {
  id: string;
  status: "queued" | "uploading" | "processing" | "completed" | "failed" | "cancelled";
  progressPercent: number;
  sessionId: string | null;
  fileName?: string;
  durationMs?: string | number | null;
  sourceLanguageCode?: string | null;
  targetLanguageCodes?: string[];
  errorMessage?: string | null;
}

export interface AudioResult {
  job: AudioJob;
  session: {
    sourceLanguage?: { code: string; name: string } | null;
    segments: Array<{
      id: string;
      sequenceNumber: number;
      text: string;
      startMs: number | null;
      endMs: number | null;
      speakerLabel?: string | null;
      translations: Array<{ targetLanguageCode: string; translatedText: string }>;
    }>;
  };
}

function token() {
  return typeof window === "undefined" ? "" : localStorage.getItem("accessToken") || "";
}

export function uploadAudioJob(file: File, source: string, targets: string[], autoDetect: boolean, durationMs: number, onProgress: (value: number) => void): Promise<AudioJob> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${getApiBaseUrl()}/audio-jobs`);
    xhr.setRequestHeader("Authorization", `Bearer ${token()}`);
    xhr.setRequestHeader("Content-Type", file.type || mimeFor(file.name));
    xhr.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
    xhr.setRequestHeader("X-Auto-Detect", String(autoDetect));
    xhr.setRequestHeader("X-Source-Language", source);
    xhr.setRequestHeader("X-Target-Languages", targets.join(","));
    xhr.setRequestHeader("X-Duration-Ms", String(Math.round(durationMs)));
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100)); };
    xhr.onerror = () => reject(new Error("Không thể kết nối đến máy chủ."));
    xhr.onload = () => {
      const result = JSON.parse(xhr.responseText || "{}") as { success?: boolean; data?: AudioJob; message?: string };
      if (xhr.status < 200 || xhr.status >= 300 || !result.data) reject(new Error(result.message || "Không thể tải audio lên."));
      else resolve(result.data);
    };
    xhr.send(file);
  });
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${getApiBaseUrl()}${path}`, { ...init, headers: { Authorization: `Bearer ${token()}`, ...init?.headers } });
  const result = await response.json().catch(() => ({})) as { data?: T; message?: string };
  if (!response.ok || result.data === undefined) throw new Error(result.message || `Yêu cầu lỗi (${response.status}).`);
  return result.data;
}

export const getAudioJob = (id: string) => request<AudioJob>(`/audio-jobs/${id}`);
export const getAudioResult = (id: string) => request<AudioResult>(`/audio-jobs/${id}/result`);
export const retryAudioJob = (id: string) => request<AudioJob>(`/audio-jobs/${id}/retry`, { method: "POST" });
export const cancelAudioJob = (id: string) => request<AudioJob>(`/audio-jobs/${id}/cancel`, { method: "POST" });
export const audioFileUrl = (id: string) => `${getApiBaseUrl()}/audio-jobs/${id}/audio`;

function mimeFor(name: string) {
  const ext = name.split(".").pop()?.toLowerCase();
  return ext === "mp3" ? "audio/mpeg" : ext === "m4a" ? "audio/mp4" : ext === "flac" ? "audio/flac" : "audio/wav";
}
