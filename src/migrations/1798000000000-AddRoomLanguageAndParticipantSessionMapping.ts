import { MigrationInterface, QueryRunner } from "typeorm";

export class AddRoomLanguageAndParticipantSessionMapping1798000000000
  implements MigrationInterface
{
  name =
    "AddRoomLanguageAndParticipantSessionMapping1798000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "room_languages" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "room_id" uuid NOT NULL,
        "language_code" character varying(10) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_room_languages" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_room_languages_room_language"
          UNIQUE ("room_id", "language_code"),
        CONSTRAINT "FK_room_languages_room"
          FOREIGN KEY ("room_id") REFERENCES "translation_rooms"("id")
          ON DELETE CASCADE,
        CONSTRAINT "FK_room_languages_language"
          FOREIGN KEY ("language_code") REFERENCES "languages"("code")
          ON DELETE RESTRICT
      )
    `);

    await queryRunner.query(`
      ALTER TABLE "room_participants"
        ADD CONSTRAINT "UQ_room_participants_room_user"
        UNIQUE ("room_id", "user_id")
    `);

    await queryRunner.query(`
      ALTER TABLE "subtitle_sessions"
        ADD COLUMN "room_participant_id" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "subtitle_sessions"
        ADD CONSTRAINT "FK_subtitle_sessions_room_participant"
        FOREIGN KEY ("room_participant_id")
        REFERENCES "room_participants"("id")
        ON DELETE SET NULL
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_subtitle_sessions_room_participant"
      ON "subtitle_sessions" ("room_participant_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "IDX_subtitle_sessions_room_participant"`,
    );
    await queryRunner.query(`
      ALTER TABLE "subtitle_sessions"
        DROP CONSTRAINT "FK_subtitle_sessions_room_participant"
    `);
    await queryRunner.query(`
      ALTER TABLE "subtitle_sessions"
        DROP COLUMN "room_participant_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "room_participants"
        DROP CONSTRAINT "UQ_room_participants_room_user"
    `);
    await queryRunner.query(`DROP TABLE "room_languages"`);
  }
}
