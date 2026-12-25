import { MigrationInterface, QueryRunner } from "typeorm";

export class AddVocabularyMastery1798000000000 implements MigrationInterface {
  name = "AddVocabularyMastery1798000000000";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "vocabulary_entries" ADD "is_mastered" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`CREATE INDEX "IDX_vocabulary_user_mastered" ON "vocabulary_entries" ("user_id", "is_mastered", "created_at" DESC)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_vocabulary_user_mastered"`);
    await queryRunner.query(`ALTER TABLE "vocabulary_entries" DROP COLUMN "is_mastered"`);
  }
}
