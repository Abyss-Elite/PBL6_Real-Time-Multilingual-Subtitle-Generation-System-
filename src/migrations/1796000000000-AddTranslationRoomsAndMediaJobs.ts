import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Storage model for translation rooms and uploaded audio/video jobs.
 * This migration is additive. Review the deployed schema and migration table
 * before applying it to a shared database.
 */
export class AddTranslationRoomsAndMediaJobs1796000000000
  implements MigrationInterface
{
  name = "AddTranslationRoomsAndMediaJobs1796000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "public"."translation_room_status_enum"
      AS ENUM ('waiting', 'active', 'paused', 'completed', 'closed')
    `);
    await queryRunner.query(`
      CREATE TYPE "public"."room_participant_status_enum"
      AS ENUM ('joined', 'left', 'disconnected', 'removed')
    `);
    await queryRunner.query(`
      CREATE TYPE "public"."media_job_status_enum"
      AS ENUM ('queued', 'uploading', 'processing', 'completed', 'failed', 'cancelled')
    `);

    await queryRunner.query(`
      CREATE TABLE "translation_rooms" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "host_user_id" uuid NOT NULL,
        "room_code" character varying(16) NOT NULL,
        "name" character varying(255) NOT NULL,
        "status" "public"."translation_room_status_enum" NOT NULL DEFAULT 'waiting',
        "max_participants" integer NOT NULL DEFAULT 8,
        "is_private" boolean NOT NULL DEFAULT true,
        "settings" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "started_at" TIMESTAMP WITH TIME ZONE,
        "ended_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_translation_rooms" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_translation_rooms_room_code" UNIQUE ("room_code"),
        CONSTRAINT "FK_translation_rooms_host" FOREIGN KEY ("host_user_id")
          REFERENCES "users"("id") ON DELETE RESTRICT,
        CONSTRAINT "CHK_translation_rooms_max_participants" CHECK ("max_participants" > 0)
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "room_participants" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "room_id" uuid NOT NULL,
        "user_id" uuid,
        "participant_key" character varying(100) NOT NULL,
        "display_name" character varying(100) NOT NULL,
        "role" character varying(20) NOT NULL DEFAULT 'participant',
        "status" "public"."room_participant_status_enum" NOT NULL DEFAULT 'joined',
        "source_language_code" character varying(10),
        "target_language_code" character varying(10),
        "microphone_enabled" boolean NOT NULL DEFAULT true,
        "joined_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "left_at" TIMESTAMP WITH TIME ZONE,
        "last_seen_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_room_participants" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_room_participants_key" UNIQUE ("room_id", "participant_key"),
        CONSTRAINT "FK_room_participants_room" FOREIGN KEY ("room_id")
          REFERENCES "translation_rooms"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_room_participants_user" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_room_participants_source_language" FOREIGN KEY ("source_language_code")
          REFERENCES "languages"("code") ON DELETE RESTRICT,
        CONSTRAINT "FK_room_participants_target_language" FOREIGN KEY ("target_language_code")
          REFERENCES "languages"("code") ON DELETE RESTRICT,
        CONSTRAINT "CHK_room_participants_role" CHECK ("role" IN ('host', 'participant'))
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_room_participants_room_status" ON "room_participants" ("room_id", "status")`);

    await queryRunner.query(`
      ALTER TABLE "subtitle_sessions"
        ADD COLUMN "room_id" uuid,
        ADD CONSTRAINT "FK_subtitle_sessions_room" FOREIGN KEY ("room_id")
          REFERENCES "translation_rooms"("id") ON DELETE SET NULL
    `);
    await queryRunner.query(`CREATE INDEX "IDX_subtitle_sessions_room" ON "subtitle_sessions" ("room_id")`);
    await queryRunner.query(`
      ALTER TABLE "transcript_segments"
        ADD COLUMN "participant_id" uuid,
        ADD COLUMN "speaker_label" character varying(100),
        ADD CONSTRAINT "FK_transcript_segments_participant" FOREIGN KEY ("participant_id")
          REFERENCES "room_participants"("id") ON DELETE SET NULL
    `);

    await queryRunner.query(`
      CREATE TABLE "media_files" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "owner_user_id" uuid,
        "media_kind" character varying(10) NOT NULL,
        "original_file_name" character varying(512) NOT NULL,
        "storage_key" text NOT NULL,
        "mime_type" character varying(150) NOT NULL,
        "file_extension" character varying(16) NOT NULL,
        "file_size_bytes" bigint NOT NULL,
        "duration_ms" bigint,
        "checksum_sha256" character varying(64),
        "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_media_files" PRIMARY KEY ("id"),
        CONSTRAINT "FK_media_files_owner" FOREIGN KEY ("owner_user_id")
          REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "CHK_media_files_kind" CHECK ("media_kind" IN ('audio', 'video')),
        CONSTRAINT "CHK_media_files_size" CHECK ("file_size_bytes" > 0),
        CONSTRAINT "CHK_media_files_duration" CHECK ("duration_ms" IS NULL OR "duration_ms" >= 0)
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_media_files_owner_created" ON "media_files" ("owner_user_id", "created_at" DESC)`);

    await queryRunner.query(`
      CREATE TABLE "audio_jobs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid,
        "media_file_id" uuid NOT NULL,
        "subtitle_session_id" uuid,
        "status" "public"."media_job_status_enum" NOT NULL DEFAULT 'queued',
        "source_language_code" character varying(10),
        "auto_detect_source_language" boolean NOT NULL DEFAULT true,
        "target_language_codes" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "progress_percent" integer NOT NULL DEFAULT 0,
        "retry_count" integer NOT NULL DEFAULT 0,
        "error_code" character varying(100),
        "error_message" text,
        "started_at" TIMESTAMP WITH TIME ZONE,
        "completed_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_audio_jobs" PRIMARY KEY ("id"),
        CONSTRAINT "FK_audio_jobs_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_audio_jobs_media" FOREIGN KEY ("media_file_id") REFERENCES "media_files"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_audio_jobs_session" FOREIGN KEY ("subtitle_session_id") REFERENCES "subtitle_sessions"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_audio_jobs_source_language" FOREIGN KEY ("source_language_code") REFERENCES "languages"("code") ON DELETE RESTRICT,
        CONSTRAINT "CHK_audio_jobs_progress" CHECK ("progress_percent" BETWEEN 0 AND 100),
        CONSTRAINT "CHK_audio_jobs_retry" CHECK ("retry_count" >= 0)
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_audio_jobs_user_created" ON "audio_jobs" ("user_id", "created_at" DESC)`);

    await queryRunner.query(`
      CREATE TABLE "video_jobs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" uuid,
        "media_file_id" uuid NOT NULL,
        "subtitle_session_id" uuid,
        "status" "public"."media_job_status_enum" NOT NULL DEFAULT 'queued',
        "source_language_code" character varying(10),
        "auto_detect_source_language" boolean NOT NULL DEFAULT true,
        "target_language_codes" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "progress_percent" integer NOT NULL DEFAULT 0,
        "retry_count" integer NOT NULL DEFAULT 0,
        "render_status" "public"."media_job_status_enum" NOT NULL DEFAULT 'queued',
        "output_file_id" uuid,
        "error_code" character varying(100),
        "error_message" text,
        "started_at" TIMESTAMP WITH TIME ZONE,
        "completed_at" TIMESTAMP WITH TIME ZONE,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_video_jobs" PRIMARY KEY ("id"),
        CONSTRAINT "FK_video_jobs_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_video_jobs_media" FOREIGN KEY ("media_file_id") REFERENCES "media_files"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_video_jobs_session" FOREIGN KEY ("subtitle_session_id") REFERENCES "subtitle_sessions"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_video_jobs_output" FOREIGN KEY ("output_file_id") REFERENCES "media_files"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_video_jobs_source_language" FOREIGN KEY ("source_language_code") REFERENCES "languages"("code") ON DELETE RESTRICT,
        CONSTRAINT "CHK_video_jobs_progress" CHECK ("progress_percent" BETWEEN 0 AND 100),
        CONSTRAINT "CHK_video_jobs_retry" CHECK ("retry_count" >= 0)
      )
    `);
    await queryRunner.query(`CREATE INDEX "IDX_video_jobs_user_created" ON "video_jobs" ("user_id", "created_at" DESC)`);

    await queryRunner.query(`
      CREATE TABLE "room_recordings" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "room_id" uuid NOT NULL,
        "media_file_id" uuid NOT NULL,
        "recorded_by_user_id" uuid,
        "status" character varying(20) NOT NULL DEFAULT 'available',
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "expires_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_room_recordings" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_room_recordings_media" UNIQUE ("media_file_id"),
        CONSTRAINT "FK_room_recordings_room" FOREIGN KEY ("room_id") REFERENCES "translation_rooms"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_room_recordings_media" FOREIGN KEY ("media_file_id") REFERENCES "media_files"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_room_recordings_user" FOREIGN KEY ("recorded_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL,
        CONSTRAINT "CHK_room_recordings_status" CHECK ("status" IN ('available', 'deleting', 'deleted'))
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "room_recordings"`);
    await queryRunner.query(`DROP TABLE "video_jobs"`);
    await queryRunner.query(`DROP TABLE "audio_jobs"`);
    await queryRunner.query(`DROP TABLE "media_files"`);
    await queryRunner.query(`ALTER TABLE "transcript_segments" DROP CONSTRAINT "FK_transcript_segments_participant"`);
    await queryRunner.query(`ALTER TABLE "transcript_segments" DROP COLUMN "speaker_label"`);
    await queryRunner.query(`ALTER TABLE "transcript_segments" DROP COLUMN "participant_id"`);
    await queryRunner.query(`DROP INDEX "IDX_subtitle_sessions_room"`);
    await queryRunner.query(`ALTER TABLE "subtitle_sessions" DROP CONSTRAINT "FK_subtitle_sessions_room"`);
    await queryRunner.query(`ALTER TABLE "subtitle_sessions" DROP COLUMN "room_id"`);
    await queryRunner.query(`DROP INDEX "IDX_room_participants_room_status"`);
    await queryRunner.query(`DROP TABLE "room_participants"`);
    await queryRunner.query(`DROP TABLE "translation_rooms"`);
    await queryRunner.query(`DROP TYPE "public"."media_job_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."room_participant_status_enum"`);
    await queryRunner.query(`DROP TYPE "public"."translation_room_status_enum"`);
  }
}
