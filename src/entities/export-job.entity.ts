import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { User } from "./user.entity";
import { SubtitleSession } from "./subtitle-session.entity";

export enum ExportJobStatus {
  PENDING = "pending",
  PROCESSING = "processing",
  COMPLETED = "completed",
  FAILED = "failed",
}

export enum SubtitleExportFormat {
  SRT = "srt",
  VTT = "vtt",
}

@Entity("export_jobs")
export class ExportJob {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid" })
  sessionId!: string;

  @ManyToOne(() => SubtitleSession, (session) => session.exportJobs, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "session_id" })
  session!: SubtitleSession;

  @Column({ type: "uuid", nullable: true })
  userId!: string | null;

  @ManyToOne(() => User, (user) => user.exportJobs, {
    nullable: true,
    onDelete: "SET NULL",
  })
  @JoinColumn({ name: "user_id" })
  user!: User | null;

  @Column({
    type: "enum",
    enum: SubtitleExportFormat,
    enumName: "subtitle_export_format_enum",
  })
  format!: SubtitleExportFormat;

  @Column({ type: "varchar", length: 10 })
  languageCode!: string;

  @Column({
    type: "enum",
    enum: ExportJobStatus,
    enumName: "export_job_status_enum",
    default: ExportJobStatus.PENDING,
  })
  status!: ExportJobStatus;

  @Column({ type: "text", nullable: true })
  filePath!: string | null;

  @Column({ type: "text", nullable: true })
  errorMessage!: string | null;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz" })
  updatedAt!: Date;
}