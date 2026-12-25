import { AppDataSource } from "../../config/data-source";
import { Language } from "../../entities/language.entity";
import { SegmentTranslation } from "../../entities/segment-translation.entity";
import {
  SubtitleSession,
  SubtitleSessionStatus,
} from "../../entities/subtitle-session.entity";
import { SessionTargetLanguage } from "../../entities/session-target-language.entity";
import { TranscriptSegment } from "../../entities/transcript-segment.entity";
import { AudioJob } from "../../entities/audio-job.entity";
import { VideoJob } from "../../entities/video-job.entity";
import type { SegmentCallbackDto } from "./internal-subtitles.schema";
import { InternalSubtitleError } from "./internal-subtitles.errors";
import {
  TranslationRoom,
  TranslationRoomStatus,
} from "../../entities/translation-room.entity";
import { randomUUID } from "node:crypto";

type PersistedSegment = {
  id: string;
  sequenceNumber: number;
  text: string;
  startMs: number | null;
  endMs: number | null;
  confidence: number | null;
  translations: Array<{
    targetLanguageCode: string;
    translatedText: string;
  }>;
  roomId?: string;
  participantId?: string;
  participantName?: string;
  sourceLanguageCode?: string;
  createdAt?: string;
};

export class InternalSubtitlesRepository {
  async persistSegment(
    sessionId: string,
    dto: SegmentCallbackDto,
  ): Promise<{ segment: PersistedSegment; duplicate: boolean }> {
    const runner = AppDataSource.createQueryRunner();
    await runner.connect();

    try {
      return await runner.manager.transaction(async (manager) => {
        await manager.query(
          "SELECT pg_advisory_xact_lock(hashtext($1))",
          [`${sessionId}:${dto.sequenceNumber}`],
        );

        const sessionRepository = manager.getRepository(SubtitleSession);
        const lockedSessions = await manager.query(
          `SELECT id FROM subtitle_sessions WHERE id = $1 FOR UPDATE`,
          [sessionId],
        );
        if (!lockedSessions.length) {
          throw new InternalSubtitleError(404, "Subtitle session not found");
        }
        const session = await sessionRepository.findOne({
          where: { id: sessionId },
          relations: { roomParticipant: true },
        });

        if (!session) {
          throw new InternalSubtitleError(404, "Subtitle session not found");
        }

        const segmentRepository = manager.getRepository(TranscriptSegment);
        const existing = await segmentRepository.find({
          where: {
            sessionId,
            sequenceNumber: dto.sequenceNumber,
          },
          relations: { translations: true },
        });

        if (existing.length > 1) {
          throw new InternalSubtitleError(
            409,
            "Multiple segments already use this sequence number",
          );
        }

        if (existing.length === 1) {
          const current = existing[0];
          const sameContent =
            current.text === dto.text &&
            current.startMs === dto.startMs &&
            current.endMs === dto.endMs &&
            current.confidence === dto.confidence &&
            this.sameTranslations(current.translations, dto);

          if (!sameContent) {
            throw new InternalSubtitleError(
              409,
              "Sequence number was already used for different content",
            );
          }

          return {
            segment: this.toPersistedSegment(
              current,
              session.sourceLanguageCode ?? undefined,
            ),
            duplicate: true,
          };
        }

        if (
          session.status !== SubtitleSessionStatus.ACTIVE &&
          session.status !== SubtitleSessionStatus.PAUSED
        ) {
          throw new InternalSubtitleError(
            409,
            "Session cannot receive subtitle segments in its current state",
          );
        }

        const detectedSourceCode = dto.sourceLanguageCode?.toLowerCase();
        if (
          session.autoDetectSourceLanguage &&
          !session.sourceLanguageCode &&
          detectedSourceCode
        ) {
          const detectedLanguage = await manager
            .getRepository(Language)
            .findOneBy({ code: detectedSourceCode });
          if (!detectedLanguage || !detectedLanguage.isActive) {
            throw new InternalSubtitleError(
              400,
              `Unsupported detected source language: ${detectedSourceCode}`,
            );
          }

          await sessionRepository.update(
            { id: sessionId },
            { sourceLanguageCode: detectedSourceCode },
          );
          session.sourceLanguageCode = detectedSourceCode;
          await manager.getRepository(AudioJob).update(
            { subtitleSessionId: sessionId },
            { sourceLanguageCode: detectedSourceCode },
          );
          await manager.getRepository(VideoJob).update(
            { subtitleSessionId: sessionId },
            { sourceLanguageCode: detectedSourceCode },
          );
        }

        const targets = await manager
          .getRepository(SessionTargetLanguage)
          .find({ where: { sessionId } });
        const allowedLanguages = new Set(
          targets.map((target) => target.languageCode.toLowerCase()),
        );
        const unsupported = dto.translations
          .map((translation) => translation.targetLanguageCode)
          .filter((code) => !allowedLanguages.has(code));

        if (unsupported.length > 0) {
          throw new InternalSubtitleError(
            400,
            `Translations are not configured for this session: ${unsupported.join(", ")}`,
          );
        }

        const configuredCodes = [...allowedLanguages];
        const callbackCodes = dto.translations.map(
          (translation) => translation.targetLanguageCode,
        );
        if (
          configuredCodes.length !== callbackCodes.length ||
          configuredCodes.some(
            (code) => !callbackCodes.includes(code),
          )
        ) {
          throw new InternalSubtitleError(
            400,
            "Callback translations must match the session target languages",
          );
        }

        // Guest sessions only need an operational session row. Keep transcript
        // content out of the history tables and publish it through the live stream.
        if (!session.userId) {
          return {
            segment: {
              id: randomUUID(),
              sequenceNumber: dto.sequenceNumber,
              text: dto.text,
              startMs: dto.startMs,
              endMs: dto.endMs,
              confidence: dto.confidence,
              translations: dto.translations.map((translation) => ({
                targetLanguageCode: translation.targetLanguageCode,
                translatedText: translation.translatedText,
              })),
            },
            duplicate: false,
          };
        }

        const saved = await segmentRepository.save(
          segmentRepository.create({
            sessionId,
            session,
            sequenceNumber: dto.sequenceNumber,
            text: dto.text,
            startMs: dto.startMs,
            endMs: dto.endMs,
            confidence: dto.confidence,
            speakerLabel: dto.speakerLabel ?? null,
            participantId: session.roomParticipantId ?? null,
            participant: session.roomParticipant ?? null,
          }),
        );

        const translationRepository =
          manager.getRepository(SegmentTranslation);
        const languageRepository = manager.getRepository(Language);
        const translations: SegmentTranslation[] = [];

        for (const translation of dto.translations) {
          const language = await languageRepository.findOneBy({
            code: translation.targetLanguageCode,
          });
          if (!language) {
            throw new InternalSubtitleError(
              400,
              `Unsupported language: ${translation.targetLanguageCode}`,
            );
          }

          translations.push(
            translationRepository.create({
              segmentId: saved.id,
              segment: saved,
              targetLanguageCode: translation.targetLanguageCode,
              targetLanguage: language,
              translatedText: translation.translatedText,
              modelName: null,
            }),
          );
        }

        await translationRepository.save(translations);

        return {
          segment: {
            id: saved.id,
            sequenceNumber: saved.sequenceNumber,
            text: saved.text,
            startMs: saved.startMs,
            endMs: saved.endMs,
            confidence: saved.confidence,
            translations: dto.translations.map((translation) => ({
              targetLanguageCode: translation.targetLanguageCode,
              translatedText: translation.translatedText,
            })),
            roomId: session.roomId ?? undefined,
            participantId:
              session.roomParticipantId ?? undefined,
            participantName:
              session.roomParticipant?.displayName ?? undefined,
            sourceLanguageCode:
              session.sourceLanguageCode ?? undefined,
            createdAt: saved.createdAt.toISOString(),
          },
          duplicate: false,
        };
      });
    } finally {
      await runner.release();
    }
  }

  async completeSession(
    sessionId: string,
  ): Promise<{
    completed: boolean;
    roomId?: string;
    roomCompleted?: boolean;
  }> {
    return AppDataSource.transaction(async (manager) => {
      await manager.query(
        "SELECT pg_advisory_xact_lock(hashtext($1))",
        [`session-completion:${sessionId}`],
      );

      const repository = manager.getRepository(SubtitleSession);
      const lockedSessions = await manager.query(
        `SELECT id FROM subtitle_sessions WHERE id = $1 FOR UPDATE`,
        [sessionId],
      );
      if (!lockedSessions.length) {
        throw new InternalSubtitleError(404, "Subtitle session not found");
      }
      const session = await repository.findOne({
        where: { id: sessionId },
        relations: { room: true },
      });

      if (!session) {
        throw new InternalSubtitleError(404, "Subtitle session not found");
      }

      if (session.status === SubtitleSessionStatus.COMPLETED) {
        return { completed: false };
      }

      if (
        session.status !== SubtitleSessionStatus.ACTIVE &&
        session.status !== SubtitleSessionStatus.PAUSED
      ) {
        throw new InternalSubtitleError(
          409,
          "Session cannot be completed in its current state",
        );
      }

      session.status = SubtitleSessionStatus.COMPLETED;
      session.endedAt = new Date();
      await repository.save(session);

      if (!session.roomId) {
        return { completed: true };
      }

      const roomRepository = manager.getRepository(TranslationRoom);
      const room = await roomRepository.findOne({
        where: { id: session.roomId },
        lock: { mode: "pessimistic_write" },
      });
      if (
        !room ||
        room.status !== TranslationRoomStatus.CLOSED
      ) {
        return { completed: true, roomId: session.roomId };
      }

      const sessions = await repository.find({
        where: { roomId: session.roomId },
      });
      if (
        sessions.every(
          (item) =>
            item.status === SubtitleSessionStatus.COMPLETED,
        )
      ) {
        room.status = TranslationRoomStatus.COMPLETED;
        await roomRepository.save(room);
        return {
          completed: true,
          roomId: session.roomId,
          roomCompleted: true,
        };
      }

      return { completed: true, roomId: session.roomId };
    });
  }

  private sameTranslations(
    current: SegmentTranslation[],
    dto: SegmentCallbackDto,
  ): boolean {
    if (current.length !== dto.translations.length) {
      return false;
    }

    const currentByCode = new Map(
      current.map((translation) => [
        translation.targetLanguageCode.toLowerCase(),
        translation.translatedText,
      ]),
    );

    return dto.translations.every(
      (translation) =>
        currentByCode.get(translation.targetLanguageCode) ===
        translation.translatedText,
    );
  }

  private toPersistedSegment(
    segment: TranscriptSegment,
    sourceLanguageCode?: string,
  ): PersistedSegment {
    return {
      id: segment.id,
      sequenceNumber: segment.sequenceNumber,
      text: segment.text,
      startMs: segment.startMs,
      endMs: segment.endMs,
      confidence: segment.confidence,
      sourceLanguageCode,
      translations: (segment.translations ?? []).map((translation) => ({
        targetLanguageCode: translation.targetLanguageCode,
        translatedText: translation.translatedText,
      })),
    };
  }
}
