import type {
  SubtitleSession,
  CreateSubtitleSessionDto,
  TranscriptSegment,
} from "../model/subtitle-session.types";
import { authenticatedFetch } from "@/lib/api/client";

export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  return (configured || "http://localhost:4000/api").replace(/\/+$/, "");
}

async function request<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const headers = new Headers(options?.headers);
  headers.set("Content-Type", "application/json");

  if (typeof window !== "undefined") {
    const accessToken = localStorage.getItem("accessToken");
    if (accessToken) {
      headers.set("Authorization", `Bearer ${accessToken}`);
    }
  }

  const response = await authenticatedFetch(`${getApiBaseUrl()}${path}`, {
    ...options,
    credentials: "include",
    headers,
  });

  let result: { data?: T; message?: string } | null = null;
  try {
    result = await response.json();
  } catch {
    result = null;
  }

  if (!response.ok) {
    throw new Error(result?.message || `Request failed (${response.status})`);
  }

  return (result?.data ?? result) as T;
}

export function createSubtitleSession(
  data: CreateSubtitleSessionDto
): Promise<SubtitleSession> {
  return request("/subtitle-sessions", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function getSubtitleSession(
  id: string
): Promise<SubtitleSession> {
  return request(`/subtitle-sessions/${id}`);
}

export function startSubtitleSession(
  id: string
): Promise<SubtitleSession> {
  return request(`/subtitle-sessions/${id}/start`, {
    method: "PATCH",
  });
}

export function stopSubtitleSession(
  id: string
): Promise<SubtitleSession> {
  return request(`/subtitle-sessions/${id}/stop`, {
    method: "PATCH",
  });
}

export function getSubtitleSegments(
  id: string,
  afterSequence = 0,
  limit = 50
): Promise<TranscriptSegment[]> {
  const params = new URLSearchParams({
    afterSequence: String(afterSequence),
    limit: String(limit),
  });

  return request(
    `/subtitle-sessions/${id}/segments?${params.toString()}`
  );
}
