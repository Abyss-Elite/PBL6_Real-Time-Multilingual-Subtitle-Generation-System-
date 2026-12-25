import { apiClient } from "@/lib/api/client";
import type {
  JoinRoomInfo,
  RoomHistoryDetail,
  RoomHistoryItem,
  TranslationRoom,
} from "../model/translation-room.types";

export function createTranslationRoom(
  name: string,
  languageCodes: string[],
): Promise<TranslationRoom> {
  return apiClient<{ data: TranslationRoom }>("/translation-rooms", {
    method: "POST",
    body: JSON.stringify({ name, languageCodes }),
  }).then((result) => result.data!);
}

export function getTranslationRoom(
  id: string,
): Promise<TranslationRoom> {
  return apiClient<{ data: TranslationRoom }>(
    `/translation-rooms/${encodeURIComponent(id)}`,
  ).then((result) => result.data!);
}

export function getJoinRoomInfo(
  roomCode: string,
): Promise<JoinRoomInfo> {
  return apiClient<{ data: JoinRoomInfo }>(
    `/translation-rooms/join/${encodeURIComponent(roomCode)}`,
  ).then((result) => result.data!);
}

export function joinTranslationRoom(
  roomCode: string,
  sourceLanguageCode: string,
): Promise<TranslationRoom> {
  return apiClient<{ data: TranslationRoom }>(
    "/translation-rooms/join",
    {
      method: "POST",
      body: JSON.stringify({ roomCode, sourceLanguageCode }),
    },
  ).then((result) => result.data!);
}

export function selectRoomLanguage(
  roomId: string,
  sourceLanguageCode: string,
): Promise<TranslationRoom> {
  return apiClient<{ data: TranslationRoom }>(
    `/translation-rooms/${encodeURIComponent(roomId)}/language`,
    {
      method: "PATCH",
      body: JSON.stringify({ sourceLanguageCode }),
    },
  ).then((result) => result.data!);
}

export function startTranslationRoom(
  roomId: string,
): Promise<TranslationRoom> {
  return apiClient<{ data: TranslationRoom }>(
    `/translation-rooms/${encodeURIComponent(roomId)}/start`,
    { method: "PATCH" },
  ).then((result) => result.data!);
}

export function endTranslationRoom(
  roomId: string,
): Promise<{ roomId: string; status: string; completionPending: boolean }> {
  return apiClient<{
    data: {
      roomId: string;
      status: string;
      completionPending: boolean;
    };
  }>(
    `/translation-rooms/${encodeURIComponent(roomId)}/end`,
    { method: "PATCH" },
  ).then((result) => result.data!);
}

export function leaveTranslationRoom(
  roomId: string,
): Promise<{ roomId: string; left: boolean }> {
  return apiClient<{ data: { roomId: string; left: boolean } }>(
    `/translation-rooms/${encodeURIComponent(roomId)}/leave`,
    { method: "POST" },
  ).then((result) => result.data!);
}

export function getTranslationRoomHistory(
  roomId: string,
): Promise<RoomHistoryDetail> {
  return apiClient<{ data: RoomHistoryDetail }>(
    `/translation-rooms/${encodeURIComponent(roomId)}/history`,
  ).then((result) => result.data!);
}

export function listTranslationRoomHistory(): Promise<
  RoomHistoryItem[]
> {
  return apiClient<{ data: RoomHistoryItem[] }>(
    "/translation-rooms/history",
  ).then((result) => result.data ?? []);
}
