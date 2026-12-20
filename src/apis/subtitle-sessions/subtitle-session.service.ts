import {
  SubtitleSessionStatus,
} from "../../entities/subtitle-session.entity";
import { SubtitleSessionRepository } from "./subtitle-session.repository";
import type { CreateSubtitleSessionDto } from "./subtitle-session.schema";
import {
  BE1StopClientError,
  type BE1StopNotifier,
} from "./be1-stop.client";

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
  constructor(
    private readonly repository: Pick<
      SubtitleSessionRepository,
      "findLanguages" | "create" | "findById" | "save" | "findSegments"
    >,
    private readonly be1StopNotifier: BE1StopNotifier,
  ) {}

  async create(data: CreateSubtitleSessionDto, userId: string) {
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

    const session = await this.repository.create(data, userId);
    return this.getById(session.id);
  }

  async getById(id: string, userId?: string) {
    const session = await this.repository.findById(id);

    if (!session) {
      throw new SessionError(404, "Subtitle session not found");
    }

    if (userId) {
      if (session.userId && session.userId !== userId) {
        throw new SessionError(403, "Forbidden");
      }
      if (session.user && session.user.id !== userId) {
        throw new SessionError(403, "Forbidden");
      }

      if (session.userId !== userId || session.user?.id !== userId) {
        return this.repository.save(session, userId);
      }
    }

    return session;
  }

  async start(id: string, userId: string) {
    const session = await this.getById(id, userId);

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

  async stop(id: string, userId: string) {
    const session = await this.getById(id, userId);

    if (
      session.status !== SubtitleSessionStatus.ACTIVE &&
      session.status !== SubtitleSessionStatus.PAUSED
    ) {
      throw new SessionError(
        409,
        "Only active or paused sessions can be stopped"
      );
    }

    try {
      await this.be1StopNotifier.requestStop(id);
    } catch (error) {
      if (error instanceof BE1StopClientError) {
        throw new SessionError(error.statusCode, error.message);
      }
      throw error;
    }

    return {
      ...session,
      completionPending: true,
    };
  }

  async getSegments(
    id: string,
    afterSequence: number,
    limit: number,
    userId: string,
  ) {
    await this.getById(id, userId);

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