import { MigrationInterface, QueryRunner } from "typeorm";

export class InitialSchema1792316968378 implements MigrationInterface {
    name = 'InitialSchema1792316968378'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "user_default_target_languages" ("userId" uuid NOT NULL, "languageCode" character varying(10) NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "user_id" uuid, "language_code" character varying(10), CONSTRAINT "PK_e32cb1d62060a7676b54bd8307b" PRIMARY KEY ("userId", "languageCode"))`);
        await queryRunner.query(`CREATE TABLE "session_target_languages" ("sessionId" uuid NOT NULL, "languageCode" character varying(10) NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "session_id" uuid, "language_code" character varying(10), CONSTRAINT "PK_85f6155ddba84e86d609babc2e5" PRIMARY KEY ("sessionId", "languageCode"))`);
        await queryRunner.query(`CREATE TABLE "segment_translations" ("id" BIGSERIAL NOT NULL, "segmentId" bigint NOT NULL, "targetLanguageCode" character varying(10) NOT NULL, "translatedText" text NOT NULL, "modelName" character varying(100), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "segment_id" bigint, "target_language_code" character varying(10), CONSTRAINT "uq_segment_translation_language" UNIQUE ("segmentId", "targetLanguageCode"), CONSTRAINT "PK_4dfd3c028137b5d0442a0591bc1" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "transcript_segments" ("id" BIGSERIAL NOT NULL, "sessionId" uuid NOT NULL, "sequenceNumber" integer NOT NULL, "text" text NOT NULL, "startMs" integer, "endMs" integer, "confidence" real, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "session_id" uuid, CONSTRAINT "PK_34cfd4b54a9857af7dfa443f3ed" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "session_metrics" ("id" BIGSERIAL NOT NULL, "sessionId" uuid NOT NULL, "metricName" character varying(100) NOT NULL, "metricValue" double precision NOT NULL, "unit" character varying(30), "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "session_id" uuid, CONSTRAINT "PK_68ece054e277ed52e45738f8533" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."subtitle_export_format_enum" AS ENUM('srt', 'vtt')`);
        await queryRunner.query(`CREATE TYPE "public"."export_job_status_enum" AS ENUM('pending', 'processing', 'completed', 'failed')`);
        await queryRunner.query(`CREATE TABLE "export_jobs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "sessionId" uuid NOT NULL, "userId" uuid, "format" "public"."subtitle_export_format_enum" NOT NULL, "languageCode" character varying(10) NOT NULL, "status" "public"."export_job_status_enum" NOT NULL DEFAULT 'pending', "filePath" text, "errorMessage" text, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "session_id" uuid, "user_id" uuid, CONSTRAINT "PK_3044ce6f1c6af24058ee609e063" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."subtitle_session_status_enum" AS ENUM('created', 'active', 'paused', 'completed', 'failed')`);
        await queryRunner.query(`CREATE TABLE "subtitle_sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "userId" uuid, "sourceLanguageCode" character varying(10), "status" "public"."subtitle_session_status_enum" NOT NULL DEFAULT 'created', "autoDetectSourceLanguage" boolean NOT NULL DEFAULT true, "title" character varying(255), "startedAt" TIMESTAMP WITH TIME ZONE, "endedAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "user_id" uuid, "source_language_code" character varying(10), CONSTRAINT "PK_40b51a9d09c94ab66ae847c6668" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "languages" ("code" character varying(10) NOT NULL, "name" character varying(100) NOT NULL, "nativeName" character varying(100), "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_7397752718d1c9eb873722ec9b2" PRIMARY KEY ("code"))`);
        await queryRunner.query(`CREATE TABLE "user_settings" ("userId" uuid NOT NULL, "defaultSourceLanguageCode" character varying(10), "interfaceLanguage" character varying(20) NOT NULL DEFAULT 'vi', "saveTranscriptHistory" boolean NOT NULL DEFAULT true, "preferences" jsonb NOT NULL DEFAULT '{}'::jsonb, "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "user_id" uuid, "default_source_language_code" character varying(10), CONSTRAINT "REL_4ed056b9344e6f7d8d46ec4b30" UNIQUE ("user_id"), CONSTRAINT "PK_986a2b6d3c05eb4091bb8066f78" PRIMARY KEY ("userId"))`);
        await queryRunner.query(`CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "email" character varying(255) NOT NULL, "passwordHash" character varying(255), "displayName" character varying(100), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`);
        await queryRunner.query(`ALTER TABLE "user_default_target_languages" ADD CONSTRAINT "FK_e9d6358ac07369c9a14831dbc61" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "user_default_target_languages" ADD CONSTRAINT "FK_e798e9f72841bcac1fe5ec87a3b" FOREIGN KEY ("language_code") REFERENCES "languages"("code") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "session_target_languages" ADD CONSTRAINT "FK_8da7d8ac30539f6b8935fef903a" FOREIGN KEY ("session_id") REFERENCES "subtitle_sessions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "session_target_languages" ADD CONSTRAINT "FK_187527bfd17387f28dbb1876a46" FOREIGN KEY ("language_code") REFERENCES "languages"("code") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "segment_translations" ADD CONSTRAINT "FK_eaa879b126060c290cd45ff0272" FOREIGN KEY ("segment_id") REFERENCES "transcript_segments"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "segment_translations" ADD CONSTRAINT "FK_aaf40531679fe22cfe131cf7eaf" FOREIGN KEY ("target_language_code") REFERENCES "languages"("code") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "transcript_segments" ADD CONSTRAINT "FK_42842985e4c5013200f8e0f46f0" FOREIGN KEY ("session_id") REFERENCES "subtitle_sessions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "session_metrics" ADD CONSTRAINT "FK_82f41dc4d58d4f608f65b077308" FOREIGN KEY ("session_id") REFERENCES "subtitle_sessions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "export_jobs" ADD CONSTRAINT "FK_a7c505623926f764bd52f42bfa8" FOREIGN KEY ("session_id") REFERENCES "subtitle_sessions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "export_jobs" ADD CONSTRAINT "FK_0bf2b497d2b36f3054155c190aa" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "subtitle_sessions" ADD CONSTRAINT "FK_5355112589490b26aa71b7f5070" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "subtitle_sessions" ADD CONSTRAINT "FK_5e8225a820361d3365179040fc4" FOREIGN KEY ("source_language_code") REFERENCES "languages"("code") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "user_settings" ADD CONSTRAINT "FK_4ed056b9344e6f7d8d46ec4b302" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "user_settings" ADD CONSTRAINT "FK_f6c399f031bccfa2cadce8e5d1e" FOREIGN KEY ("default_source_language_code") REFERENCES "languages"("code") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "user_settings" DROP CONSTRAINT "FK_f6c399f031bccfa2cadce8e5d1e"`);
        await queryRunner.query(`ALTER TABLE "user_settings" DROP CONSTRAINT "FK_4ed056b9344e6f7d8d46ec4b302"`);
        await queryRunner.query(`ALTER TABLE "subtitle_sessions" DROP CONSTRAINT "FK_5e8225a820361d3365179040fc4"`);
        await queryRunner.query(`ALTER TABLE "subtitle_sessions" DROP CONSTRAINT "FK_5355112589490b26aa71b7f5070"`);
        await queryRunner.query(`ALTER TABLE "export_jobs" DROP CONSTRAINT "FK_0bf2b497d2b36f3054155c190aa"`);
        await queryRunner.query(`ALTER TABLE "export_jobs" DROP CONSTRAINT "FK_a7c505623926f764bd52f42bfa8"`);
        await queryRunner.query(`ALTER TABLE "session_metrics" DROP CONSTRAINT "FK_82f41dc4d58d4f608f65b077308"`);
        await queryRunner.query(`ALTER TABLE "transcript_segments" DROP CONSTRAINT "FK_42842985e4c5013200f8e0f46f0"`);
        await queryRunner.query(`ALTER TABLE "segment_translations" DROP CONSTRAINT "FK_aaf40531679fe22cfe131cf7eaf"`);
        await queryRunner.query(`ALTER TABLE "segment_translations" DROP CONSTRAINT "FK_eaa879b126060c290cd45ff0272"`);
        await queryRunner.query(`ALTER TABLE "session_target_languages" DROP CONSTRAINT "FK_187527bfd17387f28dbb1876a46"`);
        await queryRunner.query(`ALTER TABLE "session_target_languages" DROP CONSTRAINT "FK_8da7d8ac30539f6b8935fef903a"`);
        await queryRunner.query(`ALTER TABLE "user_default_target_languages" DROP CONSTRAINT "FK_e798e9f72841bcac1fe5ec87a3b"`);
        await queryRunner.query(`ALTER TABLE "user_default_target_languages" DROP CONSTRAINT "FK_e9d6358ac07369c9a14831dbc61"`);
        await queryRunner.query(`DROP TABLE "users"`);
        await queryRunner.query(`DROP TABLE "user_settings"`);
        await queryRunner.query(`DROP TABLE "languages"`);
        await queryRunner.query(`DROP TABLE "subtitle_sessions"`);
        await queryRunner.query(`DROP TYPE "public"."subtitle_session_status_enum"`);
        await queryRunner.query(`DROP TABLE "export_jobs"`);
        await queryRunner.query(`DROP TYPE "public"."export_job_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."subtitle_export_format_enum"`);
        await queryRunner.query(`DROP TABLE "session_metrics"`);
        await queryRunner.query(`DROP TABLE "transcript_segments"`);
        await queryRunner.query(`DROP TABLE "segment_translations"`);
        await queryRunner.query(`DROP TABLE "session_target_languages"`);
        await queryRunner.query(`DROP TABLE "user_default_target_languages"`);
    }

}
