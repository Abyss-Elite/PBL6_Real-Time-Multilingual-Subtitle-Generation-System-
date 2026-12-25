import { randomBytes } from "node:crypto";
import {
  TranslationRoomStatus,
  type TranslationRoom,
} from "../../entities/translation-room.entity";
import {
  RoomParticipantStatus,
  type RoomParticipant,
} from "../../entities/room-participant.entity";
import { SubtitleSessionStatus } from "../../entities/subtitle-session.entity";
import {
  BE1StopClientError,
  type BE1StopNotifier,
} from "../subtitle-sessions/be1-stop.client";
import type { TranslationRoomRepository } from "./translation-room.repository";
import type {
  CreateTranslationRoomDto,
  JoinTranslationRoomDto,
} from "./translation-room.schema";

export class TranslationRoomError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = "TranslationRoomError";
  }
}

export class TranslationRoomService {
  constructor(
    private readonly repository: TranslationRoomRepository,
    private readonly be1StopNotifier: BE1StopNotifier,
  ) {}

  async create(data: CreateTranslationRoomDto, userId: string) {
    const languages = await this.repository.findLanguages(
      data.languageCodes,
    );
    const activeCodes = new Set(
      languages
        .filter((language) => language.isActive)
        .map((language) => language.code),
    );
    const missing = data.languageCodes.filter(
      (code) => !activeCodes.has(code),
    );
    if (missing.length > 0) {
      throw new TranslationRoomError(
        400,
        `Unsupported languages: ${missing.join(", ")}`,
      );
    }

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const roomCode = randomBytes(4).toString("hex").toUpperCase();
      const room = await this.repository.create(
        data,
        userId,
        roomCode,
      );
      if (room) return room;
    }

    throw new TranslationRoomError(
      409,
      "Unable to allocate a unique room code",
    );
  }

  async listHistory(userId: string) {
    const rooms = await this.repository.findHistoryRooms(userId);
    return rooms.map((room) => ({
      id: room.id,
      roomCode: room.roomCode,
      name: room.name,
      status: room.status,
      startedAt: room.startedAt,
      endedAt: room.endedAt,
      createdAt: room.createdAt,
      languages: room.languages.map((item) => ({
        code: item.languageCode,
        name: item.language.name,
      })),
      participants: room.participants.map((participant) => ({
        id: participant.id,
        displayName: participant.displayName,
        sourceLanguageCode: participant.sourceLanguageCode,
      })),
    }));
  }

  async getById(roomId: string, userId: string) {
    const room = await this.repository.findById(roomId);
    if (!room) {
      throw new TranslationRoomError(404, "Translation room not found");
    }

    const membership = room.participants.find(
      (participant) => participant.userId === userId,
    );
    if (!membership) {
      throw new TranslationRoomError(403, "Forbidden");
    }

    const mySession = room.sessions.find(
      (session) =>
        session.roomParticipantId === membership.id &&
        session.status === SubtitleSessionStatus.ACTIVE,
    );

    return {
      ...room,
      myParticipant: this.serializeParticipant(membership),
      mySession: mySession
        ? {
            id: mySession.id,
            sourceLanguageCode: mySession.sourceLanguageCode,
            targetLanguageCodes: mySession.targetLanguages.map(
              (target) => target.languageCode,
            ),
            status: mySession.status,
          }
        : null,
    };
  }

  async join(data: JoinTranslationRoomDto, userId: string) {
    const room = await this.repository.findByCode(data.roomCode);
    if (!room) {
      throw new TranslationRoomError(404, "Translation room not found");
    }

    if (
      room.status !== TranslationRoomStatus.WAITING &&
      room.status !== TranslationRoomStatus.ACTIVE
    ) {
      throw new TranslationRoomError(
        409,
        "Room is no longer accepting participants",
      );
    }

    const allowed = room.languages.some(
      (language) =>
        language.languageCode === data.sourceLanguageCode,
    );
    if (!allowed) {
      throw new TranslationRoomError(
        400,
        "Selected language is not allowed in this room",
      );
    }

    try {
      await this.repository.join(data, userId);
    } catch (error) {
      if (error instanceof Error && error.message === "ROOM_NOT_JOINABLE") {
        throw new TranslationRoomError(
          409,
          "Room is no longer accepting participants",
        );
      }
      if (error instanceof Error && error.message === "ROOM_NOT_FOUND") {
        throw new TranslationRoomError(404, "Translation room not found");
      }
      throw error;
    }
    return this.getById(room.id, userId);
  }

  async getJoinInfo(roomCode: string) {
    const room = await this.repository.findByCode(roomCode);
    if (!room) {
      throw new TranslationRoomError(404, "Translation room not found");
    }
    if (
      room.status !== TranslationRoomStatus.WAITING &&
      room.status !== TranslationRoomStatus.ACTIVE
    ) {
      throw new TranslationRoomError(
        409,
        "Room is no longer accepting participants",
      );
    }
    return {
      id: room.id,
      roomCode: room.roomCode,
      name: room.name,
      status: room.status,
      languages: room.languages.map((language) => ({
        code: language.languageCode,
        name: language.language.name,
      })),
    };
  }

  async selectLanguage(
    roomId: string,
    userId: string,
    sourceLanguageCode: string,
  ) {
    const room = await this.repository.findById(roomId);
    if (!room) {
      throw new TranslationRoomError(404, "Translation room not found");
    }
    if (room.status !== TranslationRoomStatus.WAITING) {
      throw new TranslationRoomError(
        409,
        "Room language cannot be changed after start",
      );
    }

    const membership = room.participants.find(
      (participant) => participant.userId === userId,
    );
    if (!membership) {
      throw new TranslationRoomError(403, "Forbidden");
    }
    if (
      !room.languages.some(
        (language) =>
          language.languageCode === sourceLanguageCode,
      )
    ) {
      throw new TranslationRoomError(
        400,
        "Selected language is not allowed in this room",
      );
    }

    await this.repository.selectLanguage(
      roomId,
      userId,
      sourceLanguageCode,
    );
    return this.getById(roomId, userId);
  }

  async start(roomId: string, userId: string) {
    const room = await this.repository.findById(roomId);
    if (!room) {
      throw new TranslationRoomError(404, "Translation room not found");
    }
    if (room.hostUserId !== userId) {
      throw new TranslationRoomError(403, "Only the host can start the room");
    }
    if (room.status !== TranslationRoomStatus.WAITING) {
      throw new TranslationRoomError(
        409,
        "Only waiting rooms can be started",
      );
    }

    const languageCodes = room.languages.map(
      (language) => language.languageCode,
    );
    if (languageCodes.length < 1 || languageCodes.length > 3) {
      throw new TranslationRoomError(
        400,
        "A room must contain between 1 and 3 languages",
      );
    }

    const languages = await this.repository.findLanguages(languageCodes);
    if (
      languages.length !== languageCodes.length ||
      languages.some((language) => !language.isActive)
    ) {
      throw new TranslationRoomError(
        400,
        "Room contains unsupported languages",
      );
    }

    const activeParticipants = room.participants.filter(
      (participant) =>
        participant.status === RoomParticipantStatus.JOINED,
    );
    if (activeParticipants.length === 0) {
      throw new TranslationRoomError(
        400,
        "At least one participant is required",
      );
    }
    for (const participant of activeParticipants) {
      if (
        !participant.sourceLanguageCode ||
        !languageCodes.includes(participant.sourceLanguageCode)
      ) {
        throw new TranslationRoomError(
          400,
          `Participant ${participant.displayName} must select a room language`,
        );
      }
    }

    await this.repository.start(roomId);
    return this.getById(roomId, userId);
  }

  async end(roomId: string, userId: string) {
    const room = await this.repository.findById(roomId);
    if (!room) {
      throw new TranslationRoomError(404, "Translation room not found");
    }
    if (room.hostUserId !== userId) {
      throw new TranslationRoomError(403, "Only the host can end the room");
    }
    if (room.status !== TranslationRoomStatus.ACTIVE) {
      throw new TranslationRoomError(
        409,
        "Only active rooms can be ended",
      );
    }

    const sessions = await this.repository.findActiveSessions(roomId);
    try {
      for (const session of sessions) {
        await this.be1StopNotifier.requestStop(session.id);
      }
    } catch (error) {
      if (error instanceof BE1StopClientError) {
        throw new TranslationRoomError(error.statusCode, error.message);
      }
      throw error;
    }

    await this.repository.markClosed(roomId);
    return {
      roomId,
      status: TranslationRoomStatus.CLOSED,
      completionPending: true,
    };
  }

  async leave(roomId: string, userId: string) {
    const room = await this.repository.findById(roomId);
    if (!room) {
      throw new TranslationRoomError(404, "Translation room not found");
    }
    const membership = room.participants.find(
      (participant) => participant.userId === userId,
    );
    if (!membership) {
      throw new TranslationRoomError(403, "Forbidden");
    }
    if (
      room.status !== TranslationRoomStatus.WAITING &&
      room.status !== TranslationRoomStatus.ACTIVE
    ) {
      throw new TranslationRoomError(
        409,
        "Room is no longer active",
      );
    }

    const session = room.sessions.find(
      (item) =>
        item.roomParticipantId === membership.id &&
        item.status === SubtitleSessionStatus.ACTIVE,
    );
    if (session) {
      try {
        await this.be1StopNotifier.requestStop(session.id);
      } catch (error) {
        if (error instanceof BE1StopClientError) {
          throw new TranslationRoomError(error.statusCode, error.message);
        }
        throw error;
      }
    }

    await this.repository.leave(roomId, userId);
    return { roomId, left: true };
  }

  async getHistory(roomId: string, userId: string) {
    const room = await this.repository.findById(roomId);
    if (!room) {
      throw new TranslationRoomError(404, "Translation room not found");
    }
    if (
      !room.participants.some(
        (participant) => participant.userId === userId,
      )
    ) {
      throw new TranslationRoomError(403, "Forbidden");
    }
    if (room.status !== TranslationRoomStatus.COMPLETED) {
      throw new TranslationRoomError(
        409,
        "Room history is available after completion",
      );
    }

    const segments = await this.repository.findHistory(roomId);
    return {
      room: {
        id: room.id,
        roomCode: room.roomCode,
        name: room.name,
        status: room.status,
        startedAt: room.startedAt,
        endedAt: room.endedAt,
      },
      segments: segments.flatMap((segment) => {
        if (!segment.participant) return [];
        return [{
          id: segment.id,
          sequenceNumber: segment.sequenceNumber,
          text: segment.text,
          sourceLanguageCode: segment.session.sourceLanguageCode,
          createdAt: segment.createdAt.toISOString(),
          speaker: {
            participantId: segment.participant.id,
            displayName: segment.participant.displayName,
          },
          translations: segment.translations.map((translation) => ({
            languageCode: translation.targetLanguageCode,
            text: translation.translatedText,
          })),
        }];
      }),
    };
  }

  async getEvents(
    roomId: string,
    userId: string,
    afterSegmentId?: string,
  ) {
    const room = await this.repository.findById(roomId);
    if (!room) {
      throw new TranslationRoomError(404, "Translation room not found");
    }
    const membership = room.participants.find(
      (participant) => participant.userId === userId,
    );
    if (!membership) {
      throw new TranslationRoomError(403, "Forbidden");
    }
    if (!membership.sourceLanguageCode) {
      throw new TranslationRoomError(
        409,
        "Select a room language before opening the event stream",
      );
    }

    const history = await this.repository.findHistory(
      roomId,
      afterSegmentId,
    );
    return history
      .map((segment) => {
        if (!segment.participant) return null;
        const sourceLanguageCode =
          segment.session.sourceLanguageCode;
        if (!sourceLanguageCode) return null;
        const isOriginal =
          sourceLanguageCode === membership.sourceLanguageCode;
        const translation = segment.translations.find(
          (item) =>
            item.targetLanguageCode ===
            membership.sourceLanguageCode,
        );
        const text = isOriginal
          ? segment.text
          : translation?.translatedText;
        if (!text) return null;

        return {
          id: segment.id,
          sequenceNumber: segment.sequenceNumber,
          createdAt: segment.createdAt.toISOString(),
          participantId: segment.participant.id,
          participantName: segment.participant.displayName,
          sourceLanguageCode,
          languageCode: membership.sourceLanguageCode!,
          text,
          isOriginal,
          translations: segment.translations.map((translation) => ({
            targetLanguageCode: translation.targetLanguageCode,
            translatedText: translation.translatedText,
          })),
        };
      })
      .filter(
        (
          event,
        ): event is NonNullable<typeof event> => event !== null,
      );
  }

  private serializeParticipant(participant: RoomParticipant) {
    return {
      id: participant.id,
      displayName: participant.displayName,
      role: participant.role,
      status: participant.status,
      sourceLanguageCode: participant.sourceLanguageCode,
      joinedAt: participant.joinedAt,
      leftAt: participant.leftAt,
    };
  }
}
