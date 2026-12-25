import { getApiBaseUrl } from "@/entities/subtitle-session/api/subtitle-session.api";
import { authenticatedFetch, clearAuthSession, refreshAuthSession } from "@/lib/api/client";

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
  mediaKind?: "audio" | "video";
  subtitleSessionId?: string | null;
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

export function uploadAudioJob(file: File, source: string, targets: string[], autoDetect: boolean, onProgress: (value: number) => void): Promise<AudioJob> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const mediaKind = isVideoFile(file) ? "video" : "audio";
    xhr.open("POST", `${getApiBaseUrl()}/${mediaKind}-jobs`);
    xhr.setRequestHeader("Authorization", `Bearer ${token()}`);
    // Browser-provided File.type can be a non-standard alias such as audio/x-wav.
    // The server validates the bytes too, so send the canonical MIME for this extension.
    xhr.setRequestHeader("Content-Type", mimeFor(file.name));
    xhr.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
    xhr.setRequestHeader("X-Auto-Detect", String(autoDetect));
    xhr.setRequestHeader("X-Source-Language", source);
    xhr.setRequestHeader("X-Target-Languages", targets.join(","));
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100)); };
    xhr.onerror = () => reject(new Error("Không thể kết nối đến máy chủ."));
    xhr.onload = () => {
      if (xhr.status === 401) {
        void refreshAuthSession().then((refreshed) => {
          if (!refreshed) {
            reject(new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."));
            return;
          }
          // Retry with the rotated access token while the selected File is still available.
          const retry = new XMLHttpRequest();
          retry.open("POST", `${getApiBaseUrl()}/${mediaKind}-jobs`);
          retry.setRequestHeader("Authorization", `Bearer ${token()}`);
          retry.setRequestHeader("Content-Type", mimeFor(file.name));
          retry.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
          retry.setRequestHeader("X-Auto-Detect", String(autoDetect));
          retry.setRequestHeader("X-Source-Language", source);
          retry.setRequestHeader("X-Target-Languages", targets.join(","));
          retry.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100)); };
          retry.onerror = () => reject(new Error("Không thể kết nối đến máy chủ."));
          retry.onload = () => {
            if (retry.status === 401) clearAuthSession();
            const retryResult = JSON.parse(retry.responseText || "{}") as { data?: AudioJob; message?: string };
            if (retry.status < 200 || retry.status >= 300 || !retryResult.data) reject(new Error(retryResult.message || "Không thể tải audio lên."));
            else resolve({ ...retryResult.data, mediaKind });
          };
          retry.send(file);
        });
        return;
      }
      const result = JSON.parse(xhr.responseText || "{}") as { success?: boolean; data?: AudioJob; message?: string };
      if (xhr.status < 200 || xhr.status >= 300 || !result.data) reject(new Error(result.message || "Không thể tải audio lên."));
      else resolve({ ...result.data, mediaKind });
    };
    xhr.send(file);
  });
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await authenticatedFetch(`${getApiBaseUrl()}${path}`, { ...init, headers: { Authorization: `Bearer ${token()}`, ...init?.headers } });
  const result = await response.json().catch(() => ({})) as { data?: T; message?: string };
  if (!response.ok || result.data === undefined) throw new Error(result.message || `Yêu cầu lỗi (${response.status}).`);
  return result.data;
}

function normalizeJob(job: AudioJob, mediaKind: "audio" | "video"): AudioJob {
  return { ...job, mediaKind, sessionId: job.sessionId || job.subtitleSessionId || null };
}

export const getAudioJob = (id: string, mediaKind: "audio" | "video" = "audio") => request<AudioJob>(`/${mediaKind}-jobs/${id}`).then((job) => normalizeJob(job, mediaKind));
export const getAudioResult = (id: string, mediaKind: "audio" | "video" = "audio") => request<AudioResult>(`/${mediaKind}-jobs/${id}/result`);
export const retryAudioJob = (id: string, mediaKind: "audio" | "video" = "audio") => request<AudioJob>(`/${mediaKind}-jobs/${id}/retry`, { method: "POST" }).then((job) => normalizeJob(job, mediaKind));
export const cancelAudioJob = (id: string) => request<AudioJob>(`/audio-jobs/${id}/cancel`, { method: "POST" });
export const audioFileUrl = (id: string, mediaKind: "audio" | "video" = "audio") => `${getApiBaseUrl()}/${mediaKind}-jobs/${id}/${mediaKind === "audio" ? "audio" : "media"}`;

function isVideoFile(file: File) {
  return file.type.startsWith("video/") || /\.(mp4|mov|mkv|webm)$/i.test(file.name);
}

function mimeFor(name: string) {
  const ext = name.split(".").pop()?.toLowerCase();
  if (ext === "mp4") return "video/mp4";
  if (ext === "mov") return "video/quicktime";
  if (ext === "mkv") return "video/x-matroska";
  if (ext === "webm") return "video/webm";
  return ext === "mp3" ? "audio/mpeg" : ext === "m4a" ? "audio/mp4" : ext === "flac" ? "audio/flac" : "audio/wav";
}
