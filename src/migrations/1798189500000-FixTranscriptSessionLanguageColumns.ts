import { MigrationInterface, QueryRunner } from "typeorm";

export class FixTranscriptSessionLanguageColumns1798189500000
  implements MigrationInterface
{
  name = "FixTranscriptSessionLanguageColumns1798189500000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "subtitle_sessions"
      SET "source_language_code" = COALESCE("source_language_code", "sourceLanguageCode")
    `);
    await queryRunner.query(
      `ALTER TABLE "subtitle_sessions" DROP COLUMN "sourceLanguageCode"`,
    );

    await queryRunner.query(`
      DELETE FROM "session_target_languages" target
      WHERE NOT EXISTS (
        SELECT 1
        FROM "subtitle_sessions" session
        WHERE session.id = target."sessionId"
      )
      OR NOT EXISTS (
        SELECT 1
        FROM "languages" language
        WHERE language.code = target."languageCode"
      )
    `);
    await queryRunner.query(`
      UPDATE "session_target_languages"
      SET "session_id" = "sessionId", "language_code" = "languageCode"
    `);
    await queryRunner.query(
      `ALTER TABLE "session_target_languages" DROP CONSTRAINT "PK_85f6155ddba84e86d609babc2e5"`,
    );
    await queryRunner.query(`
      ALTER TABLE "session_target_languages"
      DROP COLUMN "sessionId",
      DROP COLUMN "languageCode"
    `);
    await queryRunner.query(`
      ALTER TABLE "session_target_languages"
      ALTER COLUMN "session_id" SET NOT NULL,
      ALTER COLUMN "language_code" SET NOT NULL,
      ADD CONSTRAINT "PK_session_target_languages_session_id_language_code"
        PRIMARY KEY ("session_id", "language_code")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "session_target_languages"
      DROP CONSTRAINT "PK_session_target_languages_session_id_language_code",
      ALTER COLUMN "session_id" DROP NOT NULL,
      ALTER COLUMN "language_code" DROP NOT NULL,
      ADD COLUMN "sessionId" uuid,
      ADD COLUMN "languageCode" character varying(10)
    `);
    await queryRunner.query(`
      UPDATE "session_target_languages"
      SET "sessionId" = "session_id", "languageCode" = "language_code"
    `);
    await queryRunner.query(`
      ALTER TABLE "session_target_languages"
      ALTER COLUMN "sessionId" SET NOT NULL,
      ALTER COLUMN "languageCode" SET NOT NULL,
      ADD CONSTRAINT "PK_85f6155ddba84e86d609babc2e5"
        PRIMARY KEY ("sessionId", "languageCode")
    `);

    await queryRunner.query(`
      ALTER TABLE "subtitle_sessions"
      ADD COLUMN "sourceLanguageCode" character varying(10)
    `);
    await queryRunner.query(`
      UPDATE "subtitle_sessions"
      SET "sourceLanguageCode" = "source_language_code"
    `);
  }
}
