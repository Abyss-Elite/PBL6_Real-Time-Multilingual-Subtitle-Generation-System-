export type TranslationRoomStatus =
  | "waiting"
  | "active"
  | "paused"
  | "completed"
  | "closed";

export interface RoomLanguage {
  code: string;
  name: string;
}

export interface RoomParticipant {
  id: string;
  displayName: string;
  role: "host" | "participant";
  status: "joined" | "left" | "disconnected" | "removed";
  sourceLanguageCode: string | null;
  joinedAt: string;
  leftAt: string | null;
}

export interface RoomSessionConfig {
  id: string;
  sourceLanguageCode: string;
  targetLanguageCodes: string[];
  status: string;
}

export interface TranslationRoom {
  id: string;
  hostUserId: string;
  roomCode: string;
  name: string;
  status: TranslationRoomStatus;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  languages: RoomLanguage[];
  participants: RoomParticipant[];
  sessions: Array<{
    id: string;
    roomParticipantId: string | null;
    sourceLanguageCode: string | null;
    targetLanguageCodes: string[];
    status: string;
  }>;
  myParticipant: RoomParticipant;
  mySession: RoomSessionConfig | null;
}

export interface JoinRoomInfo {
  id: string;
  roomCode: string;
  name: string;
  status: "waiting" | "active";
  languages: RoomLanguage[];
}

export interface RoomHistoryItem {
  id: string;
  roomCode: string;
  name: string;
  status: TranslationRoomStatus;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  languages: RoomLanguage[];
  participants: Array<{
    id: string;
    displayName: string;
    sourceLanguageCode: string | null;
  }>;
}

export interface RoomHistoryDetail {
  room: {
    id: string;
    roomCode: string;
    name: string;
    status: TranslationRoomStatus;
    startedAt: string | null;
    endedAt: string | null;
  };
  segments: Array<{
    id: string;
    sequenceNumber: number;
    text: string;
    sourceLanguageCode: string | null;
    createdAt: string;
    speaker: {
      participantId: string;
      displayName: string;
    };
    translations: Array<{
      languageCode: string;
      text: string;
    }>;
  }>;
}

export interface RoomSubtitleEvent {
  id: string;
  sequenceNumber: number;
  createdAt: string;
  participantId: string;
  participantName: string;
  sourceLanguageCode: string;
  languageCode: string;
  text: string;
  isOriginal: boolean;
  translations: Array<{
    targetLanguageCode: string;
    translatedText: string;
  }>;
}
