import { MigrationInterface, QueryRunner } from "typeorm";

export class LimitActiveLanguages1799000000000 implements MigrationInterface {
  name = "LimitActiveLanguages1799000000000";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "languages" SET "isActive" = ("code" IN ('vi', 'en', 'ja'))`,
    );
    await queryRunner.query(
      `DELETE FROM "user_default_target_languages" WHERE "language_code" NOT IN ('vi', 'en', 'ja')`,
    );
    await queryRunner.query(
      `UPDATE "user_settings" SET "default_source_language_code" = NULL WHERE "default_source_language_code" NOT IN ('vi', 'en', 'ja')`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE "languages" SET "isActive" = true`);
  }
}
