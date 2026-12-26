import { MigrationInterface, QueryRunner } from "typeorm";

/** Removes room translation storage while keeping shared media job tables. */
export class RemoveTranslationRooms1799000000000
  implements MigrationInterface
{
  name = "RemoveTranslationRooms1799000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "room_recordings"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "room_languages"`);

    await queryRunner.query(`
      ALTER TABLE "subtitle_sessions"
        DROP CONSTRAINT IF EXISTS "FK_subtitle_sessions_room_participant",
        DROP CONSTRAINT IF EXISTS "FK_subtitle_sessions_room",
        DROP COLUMN IF EXISTS "room_participant_id",
        DROP COLUMN IF EXISTS "room_id"
    `);
    await queryRunner.query(`
      ALTER TABLE "transcript_segments"
        DROP CONSTRAINT IF EXISTS "FK_transcript_segments_participant",
        DROP COLUMN IF EXISTS "participant_id"
    `);

    await queryRunner.query(`DROP TABLE IF EXISTS "room_participants"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "translation_rooms"`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."room_participant_status_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."translation_room_status_enum"`,
    );
  }

  public async down(): Promise<void> {
    throw new Error(
      "Translation room data cannot be restored after this migration.",
    );
  }
}
