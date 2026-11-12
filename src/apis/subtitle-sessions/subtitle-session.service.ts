import {
  SubtitleSessionStatus,
} from "../../entities/subtitle-session.entity";
import { SubtitleSessionRepository } from "./subtitle-session.repository";
import type { CreateSubtitleSessionDto } from "./subtitle-session.schema";

export class SessionError extends Error {
  constructor(
    public statusCode: number,
    message: string
  ) {
    super(message);
    this.name = "SessionError";
  }
}

export class SubtitleSessionService {
  constructor(private repository: SubtitleSessionRepository) {}

  async create(data: CreateSubtitleSessionDto) {
    const codes = [
      data.sourceLanguageCode,
      ...data.targetLanguageCodes,
    ];

    const languages = await this.repository.findLanguages(codes);
    const existingCodes = new Set(languages.map((language) => language.code));

    const missing = codes.filter((code) => !existingCodes.has(code));

    if (missing.length > 0) {
      throw new SessionError(
        400,
        `Unsupported languages: ${missing.join(", ")}`
      );
    }

    const session = await this.repository.create(data);
    return this.getById(session.id);
  }

  async getById(id: string) {
    const session = await this.repository.findById(id);

    if (!session) {
      throw new SessionError(404, "Subtitle session not found");
    }

    return session;
  }

  async start(id: string) {
    const session = await this.getById(id);

    if (session.status !== SubtitleSessionStatus.CREATED) {
      throw new SessionError(
        409,
        "Only created sessions can be started"
      );
    }

    session.status = SubtitleSessionStatus.ACTIVE;
    session.startedAt = new Date();

    await this.repository.save(session);
    return this.getById(id);
  }

  async stop(id: string) {
    const session = await this.getById(id);

    if (
      session.status !== SubtitleSessionStatus.ACTIVE &&
      session.status !== SubtitleSessionStatus.PAUSED
    ) {
      throw new SessionError(
        409,
        "Only active or paused sessions can be stopped"
      );
    }

    session.status = SubtitleSessionStatus.COMPLETED;
    session.endedAt = new Date();

    await this.repository.save(session);
    return this.getById(id);
  }

  async getSegments(id: string, afterSequence: number, limit: number) {
    await this.getById(id);

    const segments = await this.repository.findSegments(
      id,
      afterSequence,
      limit
    );

    return segments.map((segment) => ({
      id: segment.id,
      sequenceNumber: segment.sequenceNumber,
      text: segment.text,
      startMs: segment.startMs,
      endMs: segment.endMs,
      confidence: segment.confidence,
      translations: segment.translations.map((translation) => ({
        languageCode: translation.targetLanguageCode,
        text: translation.translatedText,
      })),
    }));
  }
}