import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from "typeorm";
import { User } from "./user.entity";
import { Language } from "./language.entity";
import { SessionTargetLanguage } from "./session-target-language.entity";
import { TranscriptSegment } from "./transcript-segment.entity";
import { SessionMetric } from "./session-metric.entity";
import { ExportJob } from "./export-job.entity";
import { TranslationRoom } from "./translation-room.entity";
import { RoomParticipant } from "./room-participant.entity";

export enum SubtitleSessionStatus {
  CREATED = "created",
  ACTIVE = "active",
  PAUSED = "paused",
  COMPLETED = "completed",
  FAILED = "failed",
}

@Entity("subtitle_sessions")
export class SubtitleSession {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid", nullable: true })
  userId!: string | null;

  @Column({ name: "room_id", type: "uuid", nullable: true })
  roomId!: string | null;

  @ManyToOne(() => TranslationRoom, (room) => room.sessions, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "room_id" })
  room!: TranslationRoom | null;

  @Column({ name: "room_participant_id", type: "uuid", nullable: true })
  roomParticipantId!: string | null;

  @ManyToOne(() => RoomParticipant, (participant) => participant.sessions, {
    nullable: true,
    onDelete: "SET NULL",
  })
  @JoinColumn({ name: "room_participant_id" })
  roomParticipant!: RoomParticipant | null;

  @ManyToOne(() => User, (user) => user.sessions, {
    nullable: true,
    onDelete: "SET NULL",
  })
  @JoinColumn({ name: "user_id" })
  user!: User | null;

  @Column({ name: "source_language_code", type: "varchar", length: 10, nullable: true })
  sourceLanguageCode!: string | null;

  @ManyToOne(() => Language, (language) => language.sourceSessions, {
    nullable: true,
    onDelete: "RESTRICT",
  })
  @JoinColumn({ name: "source_language_code", referencedColumnName: "code" })
  sourceLanguage!: Language | null;

  @Column({
    type: "enum",
    enum: SubtitleSessionStatus,
    enumName: "subtitle_session_status_enum",
    default: SubtitleSessionStatus.CREATED,
  })
  status!: SubtitleSessionStatus;

  @Column({ type: "boolean", default: true })
  autoDetectSourceLanguage!: boolean;

  @Column({ type: "varchar", length: 255, nullable: true })
  title!: string | null;

  @Column({ type: "timestamptz", nullable: true })
  startedAt!: Date | null;

  @Column({ type: "timestamptz", nullable: true })
  endedAt!: Date | null;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz" })
  updatedAt!: Date;

  @OneToMany(
    () => SessionTargetLanguage,
    (targetLanguage) => targetLanguage.session
  )
  targetLanguages!: SessionTargetLanguage[];

  @OneToMany(() => TranscriptSegment, (segment) => segment.session)
  segments!: TranscriptSegment[];

  @OneToMany(() => SessionMetric, (metric) => metric.session)
  metrics!: SessionMetric[];

  @OneToMany(() => ExportJob, (job) => job.session)
  exportJobs!: ExportJob[];
}
