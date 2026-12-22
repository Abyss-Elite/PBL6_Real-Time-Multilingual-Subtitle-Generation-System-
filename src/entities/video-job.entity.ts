import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import { User } from "./user.entity";
import { SubtitleSession } from "./subtitle-session.entity";
import { MediaFile } from "./media-file.entity";
import { MediaJobStatus } from "./audio-job.entity";
import { Language } from "./language.entity";

@Entity("video_jobs")
export class VideoJob {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "user_id", type: "uuid", nullable: true }) userId!: string | null;
  @ManyToOne(() => User, { nullable: true, onDelete: "SET NULL" }) @JoinColumn({ name: "user_id" }) user!: User | null;
  @Column({ name: "media_file_id", type: "uuid" }) mediaFileId!: string;
  @ManyToOne(() => MediaFile, { onDelete: "RESTRICT" }) @JoinColumn({ name: "media_file_id" }) mediaFile!: MediaFile;
  @Column({ name: "subtitle_session_id", type: "uuid", nullable: true }) subtitleSessionId!: string | null;
  @ManyToOne(() => SubtitleSession, { nullable: true, onDelete: "SET NULL" }) @JoinColumn({ name: "subtitle_session_id" }) session!: SubtitleSession | null;
  @Column({ type: "enum", enum: MediaJobStatus, enumName: "media_job_status_enum", default: MediaJobStatus.QUEUED }) status!: MediaJobStatus;
  @Column({ name: "source_language_code", type: "varchar", length: 10, nullable: true }) sourceLanguageCode!: string | null;
  @ManyToOne(() => Language, { nullable: true, onDelete: "RESTRICT" }) @JoinColumn({ name: "source_language_code", referencedColumnName: "code" }) sourceLanguage!: Language | null;
  @Column({ name: "auto_detect_source_language", type: "boolean", default: true }) autoDetectSourceLanguage!: boolean;
  @Column({ name: "target_language_codes", type: "jsonb", default: () => "'[]'::jsonb" }) targetLanguageCodes!: string[];
  @Column({ name: "progress_percent", type: "integer", default: 0 }) progressPercent!: number;
  @Column({ name: "retry_count", type: "integer", default: 0 }) retryCount!: number;
  @Column({ name: "render_status", type: "enum", enum: MediaJobStatus, enumName: "media_job_status_enum", default: MediaJobStatus.QUEUED }) renderStatus!: MediaJobStatus;
  @Column({ name: "output_file_id", type: "uuid", nullable: true }) outputFileId!: string | null;
  @ManyToOne(() => MediaFile, { nullable: true, onDelete: "SET NULL" }) @JoinColumn({ name: "output_file_id" }) outputFile!: MediaFile | null;
  @Column({ name: "error_code", type: "varchar", length: 100, nullable: true }) errorCode!: string | null;
  @Column({ name: "error_message", type: "text", nullable: true }) errorMessage!: string | null;
  @Column({ name: "started_at", type: "timestamptz", nullable: true }) startedAt!: Date | null;
  @Column({ name: "completed_at", type: "timestamptz", nullable: true }) completedAt!: Date | null;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" }) createdAt!: Date;
  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" }) updatedAt!: Date;
}
