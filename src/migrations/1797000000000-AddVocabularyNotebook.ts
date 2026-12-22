import { MigrationInterface, QueryRunner } from "typeorm";

export class AddVocabularyNotebook1797000000000 implements MigrationInterface {
  name = "AddVocabularyNotebook1797000000000";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "vocabulary_entries" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "user_id" uuid NOT NULL,
      "term" character varying(255) NOT NULL,
      "source_language_code" character varying(10) NOT NULL,
      "target_language_code" character varying(10) NOT NULL,
      "source_context" text,
      "translation" text NOT NULL,
      "definition" text NOT NULL,
      "part_of_speech" character varying(60),
      "pronunciation" character varying(160),
      "example_sentence" text,
      "collocations" jsonb NOT NULL DEFAULT '[]'::jsonb,
      "related_words" jsonb NOT NULL DEFAULT '[]'::jsonb,
      "session_id" uuid,
      "segment_id" bigint,
      "notes" text,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      CONSTRAINT "PK_vocabulary_entries" PRIMARY KEY ("id"),
      CONSTRAINT "UQ_vocabulary_owner_term_languages" UNIQUE ("user_id", "term", "source_language_code", "target_language_code"),
      CONSTRAINT "FK_vocabulary_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
      CONSTRAINT "FK_vocabulary_source_language" FOREIGN KEY ("source_language_code") REFERENCES "languages"("code") ON DELETE RESTRICT,
      CONSTRAINT "FK_vocabulary_target_language" FOREIGN KEY ("target_language_code") REFERENCES "languages"("code") ON DELETE RESTRICT,
      CONSTRAINT "FK_vocabulary_session" FOREIGN KEY ("session_id") REFERENCES "subtitle_sessions"("id") ON DELETE SET NULL,
      CONSTRAINT "FK_vocabulary_segment" FOREIGN KEY ("segment_id") REFERENCES "transcript_segments"("id") ON DELETE SET NULL
    )`);
    await queryRunner.query(`CREATE INDEX "IDX_vocabulary_user_created" ON "vocabulary_entries" ("user_id", "created_at" DESC)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_vocabulary_user_created"`);
    await queryRunner.query(`DROP TABLE "vocabulary_entries"`);
  }
}
