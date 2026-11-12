import { AppDataSource } from "../../config/data-source";
import { SubtitleSession } from "../../entities/subtitle-session.entity";
import { SessionTargetLanguage } from "../../entities/session-target-language.entity";
import { TranscriptSegment } from "../../entities/transcript-segment.entity";
import { Language } from "../../entities/language.entity";
import type { CreateSubtitleSessionDto } from "./subtitle-session.schema";

export class SubtitleSessionRepository {
  private sessions = AppDataSource.getRepository(SubtitleSession);
  private segments = AppDataSource.getRepository(TranscriptSegment);
  private languages = AppDataSource.getRepository(Language);

  async findLanguages(codes: string[]) {
    return this.languages
      .createQueryBuilder("language")
      .where("language.code IN (:...codes)", { codes })
      .getMany();
  }

  async create(data: CreateSubtitleSessionDto) {
    return AppDataSource.transaction(async (manager) => {
      const session = manager.create(SubtitleSession, {
        sourceLanguageCode: data.sourceLanguageCode,
        autoDetectSourceLanguage: data.autoDetectSourceLanguage,
        title: data.title ?? null,
      });

      const savedSession = await manager.save(session);

      const targets = data.targetLanguageCodes.map((languageCode) =>
        manager.create(SessionTargetLanguage, {
          sessionId: savedSession.id,
          languageCode,
        })
      );

      await manager.save(targets);

      return savedSession;
    });
  }

  async findById(id: string) {
    return this.sessions.findOne({
      where: { id },
      relations: { targetLanguages: true },
    });
  }

  async save(session: SubtitleSession) {
    return this.sessions.save(session);
  }

  async findSegments(sessionId: string, afterSequence: number, limit: number) {
    return this.segments
      .createQueryBuilder("segment")
      .leftJoinAndSelect("segment.translations", "translation")
      .where("segment.sessionId = :sessionId", { sessionId })
      .andWhere("segment.sequenceNumber > :afterSequence", {
        afterSequence,
      })
      .orderBy("segment.sequenceNumber", "ASC")
      .addOrderBy("translation.targetLanguageCode", "ASC")
      .take(limit)
      .getMany();
  }
}