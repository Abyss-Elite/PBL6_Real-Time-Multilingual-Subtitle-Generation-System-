import { DataSource, EntityManager } from "typeorm";

export class LanguageRepository {
  constructor(private readonly db: DataSource) {}

  async list() {
    return this.db.query(
      "SELECT code, name FROM languages WHERE \"isActive\" = true ORDER BY name ASC",
    ) as Promise<Array<{ code: string; name: string }>>;
  }

  async find(code: string) {
    const rows: Array<{ code: string; name: string }> =
      await this.db.query(
        "SELECT code, name FROM languages WHERE code = $1 AND \"isActive\" = true",
        [code],
      );

    return rows[0] ?? null;
  }

  async existingCodes(codes: string[]): Promise<string[]> {
    const rows: Array<{ code: string }> =
      await this.db.query(
        "SELECT code FROM languages WHERE code = ANY($1::text[]) AND \"isActive\" = true",
        [codes],
      );

    return rows.map((row) => row.code);
  }

  async getUserTargets(userId: string): Promise<string[]> {
    const rows: Array<{ language_code: string }> =
      await this.db.query(
        `SELECT language_code
         FROM user_default_target_languages
         JOIN languages ON languages.code = user_default_target_languages.language_code
         WHERE user_id = $1 AND languages."isActive" = true
         ORDER BY language_code`,
        [userId],
      );

    return rows.map((row) => row.language_code);
  }

  async replaceUserTargets(
    userId: string,
    codes: string[],
  ): Promise<void> {
    await this.db.transaction(async (em: EntityManager) => {
      await em.query(
        `DELETE FROM user_default_target_languages
         WHERE user_id = $1`,
        [userId],
      );

      for (const code of codes) {
        await em.query(
          `INSERT INTO user_default_target_languages
           (user_id, language_code)
           VALUES ($1, $2)`,
          [userId, code],
        );
      }
    });
  }

  async getSession(sessionId: string): Promise<{
    id: string;
    user_id: string;
    source_language_code: string | null;
  } | null> {
    const rows: Array<{
      id: string;
      user_id: string;
      source_language_code: string | null;
    }> = await this.db.query(
      `SELECT id, user_id, source_language_code
       FROM subtitle_sessions
       WHERE id = $1`,
      [sessionId],
    );

    return rows[0] ?? null;
  }

  async getSessionTargets(
    sessionId: string,
  ): Promise<string[]> {
    const rows: Array<{ language_code: string }> =
      await this.db.query(
        `SELECT language_code
         FROM session_target_languages
         WHERE session_id = $1
         ORDER BY language_code`,
        [sessionId],
      );

    return rows.map((row) => row.language_code);
  }

  async replaceSessionTargets(
    sessionId: string,
    codes: string[],
  ): Promise<void> {
    await this.db.transaction(async (em: EntityManager) => {
      await em.query(
        `SELECT id FROM subtitle_sessions
         WHERE id = $1 FOR UPDATE`,
        [sessionId],
      );

      await em.query(
        `DELETE FROM session_target_languages
         WHERE session_id = $1`,
        [sessionId],
      );

      for (const code of codes) {
        await em.query(
          `INSERT INTO session_target_languages
           (session_id, language_code)
           VALUES ($1, $2)`,
          [sessionId, code],
        );
      }
    });
  }
}
