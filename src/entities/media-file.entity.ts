import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { AudioJob } from "./audio-job.entity";
import { VideoJob } from "./video-job.entity";
import { RoomRecording } from "./room-recording.entity";
import { User } from "./user.entity";

@Entity("media_files")
export class MediaFile {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "owner_user_id", type: "uuid", nullable: true }) ownerUserId!: string | null;
  @ManyToOne(() => User, { nullable: true, onDelete: "SET NULL" }) @JoinColumn({ name: "owner_user_id" }) owner!: User | null;
  @Column({ name: "media_kind", type: "varchar", length: 10 }) mediaKind!: "audio" | "video";
  @Column({ name: "original_file_name", type: "varchar", length: 512 }) originalFileName!: string;
  @Column({ name: "storage_key", type: "text" }) storageKey!: string;
  @Column({ name: "mime_type", type: "varchar", length: 150 }) mimeType!: string;
  @Column({ name: "file_extension", type: "varchar", length: 16 }) fileExtension!: string;
  @Column({ name: "file_size_bytes", type: "bigint" }) fileSizeBytes!: string;
  @Column({ name: "duration_ms", type: "bigint", nullable: true }) durationMs!: string | null;
  @Column({ name: "checksum_sha256", type: "varchar", length: 64, nullable: true }) checksumSha256!: string | null;
  @Column({ type: "jsonb", default: () => "'{}'::jsonb" }) metadata!: Record<string, unknown>;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" }) createdAt!: Date;
  @OneToMany(() => AudioJob, (job) => job.mediaFile) audioJobs!: AudioJob[];
  @OneToMany(() => VideoJob, (job) => job.mediaFile) videoJobs!: VideoJob[];
  @OneToMany(() => VideoJob, (job) => job.outputFile) videoOutputs!: VideoJob[];
  @OneToMany(() => RoomRecording, (recording) => recording.mediaFile) recordings!: RoomRecording[];
}
