import { LanguageRepository } from "./language.repository";
import { HttpError } from "./language.schema";

export class LanguageService {
  constructor(
    private readonly repository: LanguageRepository,
  ) {}

  list() {
    return this.repository.list();
  }

  async detail(code: string) {
    const language = await this.repository.find(code);

    if (!language) {
      throw new HttpError(404, "Language not found");
    }

    return language;
  }

  getUserTargets(userId: string) {
    return this.repository.getUserTargets(userId);
  }

  private async assertSupported(codes: string[]) {
    const existing = await this.repository.existingCodes(codes);

    const unknown = codes.filter(
      (code) => !existing.includes(code),
    );

    if (unknown.length) {
      throw new HttpError(
        400,
        `Unsupported languages: ${unknown.join(", ")}`,
      );
    }
  }

  async updateUserTargets(
    userId: string,
    codes: string[],
  ) {
    await this.assertSupported(codes);

    await this.repository.replaceUserTargets(userId, codes);

    return {
      targetLanguages:
        await this.repository.getUserTargets(userId),
    };
  }

  private async ownedSession(
    sessionId: string,
    userId: string,
  ) {
    const session = await this.repository.getSession(sessionId);

    if (!session || session.user_id !== userId) {
      throw new HttpError(404, "Session not found");
    }

    return session;
  }

  async getSessionLanguages(
    sessionId: string,
    userId: string,
  ) {
    const session = await this.ownedSession(
      sessionId,
      userId,
    );

    return {
      sourceLanguage: session.source_language_code,
      targetLanguages:
        await this.repository.getSessionTargets(sessionId),
    };
  }

  async updateSessionLanguages(
    sessionId: string,
    userId: string,
    codes: string[],
  ) {
    const session = await this.ownedSession(
      sessionId,
      userId,
    );

    await this.assertSupported(codes);

    if (
      session.source_language_code &&
      codes.includes(session.source_language_code)
    ) {
      throw new HttpError(
        400,
        "Target language cannot equal source language",
      );
    }

    await this.repository.replaceSessionTargets(
      sessionId,
      codes,
    );

    return this.getSessionLanguages(sessionId, userId);
  }
}