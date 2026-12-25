import { AppDataSource } from "../../config/data-source";
import { SubtitleSession } from "../../entities/subtitle-session.entity";
import { SessionTargetLanguage } from "../../entities/session-target-language.entity";
import { TranscriptSegment } from "../../entities/transcript-segment.entity";
import { Language } from "../../entities/language.entity";
import { User } from "../../entities/user.entity";
import type { CreateSubtitleSessionDto } from "./subtitle-session.schema";

export class SubtitleSessionRepository {
  private sessions = AppDataSource.getRepository(SubtitleSession);
  private segments = AppDataSource.getRepository(TranscriptSegment);
  private languages = AppDataSource.getRepository(Language);
  private users = AppDataSource.getRepository(User);

  async findLanguages(codes: string[]) {
    return this.languages
      .createQueryBuilder("language")
      .where("language.code IN (:...codes)", { codes })
      .getMany();
  }

  async create(data: CreateSubtitleSessionDto, userId?: string) {
    return AppDataSource.transaction(async (manager) => {
      const sourceLanguage = await manager
        .getRepository(Language)
        .findOneByOrFail({ code: data.sourceLanguageCode });
      const user = userId
        ? await manager.getRepository(User).findOneByOrFail({ id: userId })
        : null;
      const session = manager.create(SubtitleSession, {
        userId: user?.id ?? null,
        user,
        sourceLanguageCode: data.sourceLanguageCode,
        sourceLanguage,
        autoDetectSourceLanguage: data.autoDetectSourceLanguage,
        title: data.title ?? null,
      });

      const savedSession = await manager.save(session);

      const targetRepository = manager.getRepository(SessionTargetLanguage);
      const targets: SessionTargetLanguage[] = [];
      for (const languageCode of data.targetLanguageCodes) {
        const language = await manager
          .getRepository(Language)
          .findOneByOrFail({ code: languageCode });
        targets.push(targetRepository.create({
          sessionId: savedSession.id,
          languageCode,
          session: savedSession,
          language,
        }));
      }

      await manager.save(targets);

      return savedSession;
    });
  }

  async findById(id: string) {
    return this.sessions.findOne({
      where: { id },
      relations: { targetLanguages: true, user: true },
    });
  }

  async save(session: SubtitleSession, userId?: string) {
    if (userId) {
      const user = await this.users.findOneByOrFail({ id: userId });
      session.userId = userId;
      session.user = user;
    }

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
