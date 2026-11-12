import type {
  SubtitleSession,
  CreateSubtitleSessionDto,
  TranscriptSegment,
} from "../model/subtitle-session.types";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

async function request<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.message || "Request failed");
  }

  return result.data as T;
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