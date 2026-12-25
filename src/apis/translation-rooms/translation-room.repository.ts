import { AppDataSource } from "../../config/data-source";
import type { EntityManager } from "typeorm";
import { Language } from "../../entities/language.entity";
import {
  RoomParticipant,
  RoomParticipantStatus,
} from "../../entities/room-participant.entity";
import { RoomLanguage } from "../../entities/room-language.entity";
import {
  SubtitleSession,
  SubtitleSessionStatus,
} from "../../entities/subtitle-session.entity";
import { SessionTargetLanguage } from "../../entities/session-target-language.entity";
import { TranscriptSegment } from "../../entities/transcript-segment.entity";
import {
  TranslationRoom,
  TranslationRoomStatus,
} from "../../entities/translation-room.entity";
import { User } from "../../entities/user.entity";
import type {
  CreateTranslationRoomDto,
  JoinTranslationRoomDto,
} from "./translation-room.schema";
import { getRoomTargetLanguages } from "./translation-room.utils";

export class TranslationRoomRepository {
  private readonly rooms = AppDataSource.getRepository(TranslationRoom);
  private readonly languages = AppDataSource.getRepository(Language);

  async findLanguages(codes: string[]) {
    return this.languages.find({
      where: codes.map((code) => ({ code })),
    });
  }

  async create(
    data: CreateTranslationRoomDto,
    hostUserId: string,
    roomCode: string,
  ) {
    await AppDataSource.transaction(async (manager) => {
      const user = await manager
        .getRepository(User)
        .findOneByOrFail({ id: hostUserId });
      const room = manager.create(TranslationRoom, {
        hostUserId,
        host: user,
        roomCode,
        name: data.name,
        status: TranslationRoomStatus.WAITING,
        settings: {},
      });
      const savedRoom = await manager.save(room);

      const roomLanguageRepository =
        manager.getRepository(RoomLanguage);
      await roomLanguageRepository.save(
        data.languageCodes.map((languageCode) =>
          roomLanguageRepository.create({
            roomId: savedRoom.id,
            room: savedRoom,
            languageCode,
          }),
        ),
      );

      const participantRepository =
        manager.getRepository(RoomParticipant);
      await participantRepository.save(
        participantRepository.create({
          roomId: savedRoom.id,
          room: savedRoom,
          userId: hostUserId,
          user,
          participantKey: `user:${hostUserId}`,
          displayName: user.displayName || user.email,
          role: "host",
          status: RoomParticipantStatus.JOINED,
          sourceLanguageCode: null,
          sourceLanguage: null,
          targetLanguageCode: null,
          targetLanguage: null,
          microphoneEnabled: true,
        }),
      );
    });

    return this.findByCode(roomCode);
  }

  async findById(id: string) {
    return this.rooms.findOne({
      where: { id },
      relations: {
        languages: { language: true },
        participants: {
          user: true,
          sourceLanguage: true,
        },
        sessions: {
          targetLanguages: { language: true },
          roomParticipant: true,
        },
      },
      order: {
        participants: { joinedAt: "ASC" },
        sessions: { createdAt: "ASC" },
      },
    });
  }

  async findByCode(roomCode: string) {
    return this.rooms.findOne({
      where: { roomCode },
      relations: {
        languages: { language: true },
        participants: {
          user: true,
          sourceLanguage: true,
        },
        sessions: {
          targetLanguages: { language: true },
          roomParticipant: true,
        },
      },
    });
  }

  async findMembership(roomId: string, userId: string) {
    return AppDataSource.getRepository(RoomParticipant).findOne({
      where: { roomId, userId },
      relations: { sourceLanguage: true, user: true },
    });
  }

  async join(data: JoinTranslationRoomDto, userId: string) {
    await AppDataSource.transaction(async (manager) => {
      const room = await manager.getRepository(TranslationRoom).findOne({
        where: { roomCode: data.roomCode },
        lock: { mode: "pessimistic_write" },
      });
      if (!room) {
        throw new Error("ROOM_NOT_FOUND");
      }
      if (
        room.status !== TranslationRoomStatus.WAITING &&
        room.status !== TranslationRoomStatus.ACTIVE
      ) {
        throw new Error("ROOM_NOT_JOINABLE");
      }

      room.languages = await manager
        .getRepository(RoomLanguage)
        .find({ where: { roomId: room.id } });
      const allowed = room.languages.some(
        (language) => language.languageCode === data.sourceLanguageCode,
      );
      if (!allowed) {
        throw new Error("LANGUAGE_NOT_ALLOWED");
      }

      const user = await manager
        .getRepository(User)
        .findOneByOrFail({ id: userId });
      const language = await manager
        .getRepository(Language)
        .findOneByOrFail({ code: data.sourceLanguageCode });
      const repository = manager.getRepository(RoomParticipant);
      const existing = await repository.findOne({
        where: { roomId: room.id, userId },
      });

      let participant: RoomParticipant;
      if (existing) {
        existing.status = RoomParticipantStatus.JOINED;
        existing.sourceLanguageCode = data.sourceLanguageCode;
        existing.sourceLanguage = language;
        existing.leftAt = null;
        existing.lastSeenAt = new Date();
        participant = await repository.save(existing);
      } else {
        participant = await repository.save(
          repository.create({
            roomId: room.id,
            room,
            userId,
            user,
            participantKey: `user:${userId}`,
            displayName: user.displayName || user.email,
            role: "participant",
            status: RoomParticipantStatus.JOINED,
            sourceLanguageCode: data.sourceLanguageCode,
            sourceLanguage: language,
            targetLanguageCode: null,
            targetLanguage: null,
            microphoneEnabled: true,
          }),
        );
      }

      if (room.status === TranslationRoomStatus.ACTIVE) {
        const activeSession = await manager
          .getRepository(SubtitleSession)
          .findOne({
            where: {
              roomId: room.id,
              roomParticipantId: participant.id,
              status: SubtitleSessionStatus.ACTIVE,
            },
          });
        if (!activeSession) {
          await this.createActiveSession(manager, room, participant);
        }
      }
    });

    const room = await this.findByCode(data.roomCode);
    return room;
  }

  async selectLanguage(
    roomId: string,
    userId: string,
    sourceLanguageCode: string,
  ) {
    await AppDataSource.transaction(async (manager) => {
      const participant = await manager
        .getRepository(RoomParticipant)
        .findOne({ where: { roomId, userId } });
      if (!participant) {
        throw new Error("PARTICIPANT_NOT_FOUND");
      }
      const language = await manager
        .getRepository(Language)
        .findOneByOrFail({ code: sourceLanguageCode });
      participant.sourceLanguageCode = sourceLanguageCode;
      participant.sourceLanguage = language;
      participant.lastSeenAt = new Date();
      await manager.getRepository(RoomParticipant).save(participant);
    });
  }

  async leave(roomId: string, userId: string) {
    await AppDataSource.transaction(async (manager) => {
      const participant = await manager
        .getRepository(RoomParticipant)
        .findOne({ where: { roomId, userId } });
      if (!participant) {
        throw new Error("PARTICIPANT_NOT_FOUND");
      }
      participant.status = RoomParticipantStatus.LEFT;
      participant.leftAt = new Date();
      await manager.getRepository(RoomParticipant).save(participant);
    });
  }

  async start(roomId: string) {
    await AppDataSource.transaction(async (manager) => {
      // Lock only the room row. Joining one-to-many relations here makes
      // TypeORM emit FOR UPDATE against the nullable side of outer joins.
      // Keep this lock until all sessions are created and the transaction ends.
      const room = await manager.getRepository(TranslationRoom).findOne({
        where: { id: roomId },
        lock: { mode: "pessimistic_write" },
      });
      if (!room) {
        throw new Error("ROOM_NOT_FOUND");
      }
      if (room.status !== TranslationRoomStatus.WAITING) {
        throw new Error("ROOM_NOT_WAITING");
      }

      const [roomLanguages, participants] = await Promise.all([
        manager.getRepository(RoomLanguage).find({ where: { roomId } }),
        manager.getRepository(RoomParticipant).find({ where: { roomId } }),
      ]);
      room.languages = roomLanguages;
      room.participants = participants;

      const activeParticipants = room.participants.filter(
        (participant) =>
          participant.status === RoomParticipantStatus.JOINED,
      );
      if (activeParticipants.length === 0) {
        throw new Error("ROOM_HAS_NO_PARTICIPANTS");
      }

      const roomLanguageCodes = new Set(
        room.languages.map((language) => language.languageCode),
      );
      for (const participant of activeParticipants) {
        if (
          !participant.sourceLanguageCode ||
          !roomLanguageCodes.has(participant.sourceLanguageCode)
        ) {
          throw new Error("PARTICIPANT_LANGUAGE_INVALID");
        }
      }

      const participantRepository =
        manager.getRepository(RoomParticipant);

      for (const participant of activeParticipants) {
        await this.createActiveSession(manager, room, participant);
        participant.lastSeenAt = new Date();
        await participantRepository.save(participant);
      }

      room.status = TranslationRoomStatus.ACTIVE;
      room.startedAt = new Date();
      await manager.getRepository(TranslationRoom).save(room);
    });

    return this.findById(roomId);
  }

  async markClosed(roomId: string) {
    await AppDataSource.transaction(async (manager) => {
      const room = await manager
        .getRepository(TranslationRoom)
        .findOneByOrFail({ id: roomId });
      room.status = TranslationRoomStatus.CLOSED;
      room.endedAt = new Date();
      await manager.getRepository(TranslationRoom).save(room);
    });
  }

  async findActiveSessions(roomId: string) {
    return AppDataSource.getRepository(SubtitleSession).find({
      where: {
        roomId,
        status:
          SubtitleSessionStatus.ACTIVE,
      },
      relations: { roomParticipant: true },
    });
  }

  async findHistoryRooms(userId: string) {
    return this.rooms
      .createQueryBuilder("room")
      .innerJoin("room.participants", "membership")
      .where("membership.userId = :userId", { userId })
      .andWhere("room.status = :status", {
        status: TranslationRoomStatus.COMPLETED,
      })
      .leftJoinAndSelect("room.languages", "language")
      .leftJoinAndSelect("language.language", "languageDetail")
      .leftJoinAndSelect("room.participants", "participant")
      .leftJoinAndSelect("participant.user", "participantUser")
      .leftJoinAndSelect("participant.sourceLanguage", "sourceLanguage")
      .orderBy("room.createdAt", "DESC")
      .getMany();
  }

  async findHistory(roomId: string, afterSegmentId?: string) {
    const query = AppDataSource.getRepository(TranscriptSegment)
      .createQueryBuilder("segment")
      .innerJoinAndSelect("segment.session", "session")
      .innerJoinAndSelect("segment.participant", "participant")
      .leftJoinAndSelect("participant.user", "participantUser")
      .leftJoinAndSelect("segment.translations", "translation")
      .where("session.roomId = :roomId", { roomId })
      .andWhere("segment.participantId IS NOT NULL");

    if (afterSegmentId) {
      query.andWhere("segment.id > :afterSegmentId", {
        afterSegmentId,
      });
    }

    return query
      .orderBy("segment.createdAt", "ASC")
      .addOrderBy("segment.id", "ASC")
      .getMany();
  }

  private async createActiveSession(
    manager: EntityManager,
    room: TranslationRoom,
    participant: RoomParticipant,
  ) {
    if (!participant.userId || !participant.sourceLanguageCode) {
      throw new Error("PARTICIPANT_SESSION_CONFIG_INVALID");
    }

    const user = await manager
      .getRepository(User)
      .findOneByOrFail({ id: participant.userId });
    const languageRepository = manager.getRepository(Language);
    const sourceLanguage = await languageRepository.findOneByOrFail({
      code: participant.sourceLanguageCode,
    });
    const sessionRepository = manager.getRepository(SubtitleSession);
    const session = await sessionRepository.save(
      sessionRepository.create({
        userId: participant.userId,
        user,
        roomId: room.id,
        room,
        roomParticipantId: participant.id,
        roomParticipant: participant,
        sourceLanguageCode: participant.sourceLanguageCode,
        sourceLanguage,
        status: SubtitleSessionStatus.ACTIVE,
        autoDetectSourceLanguage: false,
        title: room.name,
        startedAt: new Date(),
      }),
    );

    const targetCodes = getRoomTargetLanguages(
      room.languages.map((language) => language.languageCode),
      participant.sourceLanguageCode,
    );
    const targetLanguages = await languageRepository.find({
      where: targetCodes.map((code) => ({ code })),
    });
    const targetsByCode = new Map(
      targetLanguages.map((language) => [language.code, language]),
    );
    if (targetsByCode.size !== targetCodes.length) {
      throw new Error("ROOM_TARGET_LANGUAGE_NOT_FOUND");
    }

    const targetRepository = manager.getRepository(SessionTargetLanguage);
    await targetRepository.save(
      targetCodes.map((languageCode) => {
        const language = targetsByCode.get(languageCode);
        if (!language) {
          throw new Error("ROOM_TARGET_LANGUAGE_NOT_FOUND");
        }
        return targetRepository.create({
          sessionId: session.id,
          session,
          languageCode,
          language,
        });
      }),
    );

    return session;
  }
}
