import { Check, Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { TranslationRoom } from "./translation-room.entity";
import { MediaFile } from "./media-file.entity";
import { User } from "./user.entity";

@Entity("room_recordings")
@Check("CHK_room_recordings_status", "status IN ('available', 'deleting', 'deleted')")
export class RoomRecording {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "room_id", type: "uuid" }) roomId!: string;
  @ManyToOne(() => TranslationRoom, (room) => room.recordings, { onDelete: "CASCADE" }) @JoinColumn({ name: "room_id" }) room!: TranslationRoom;
  @Column({ name: "media_file_id", type: "uuid", unique: true }) mediaFileId!: string;
  @ManyToOne(() => MediaFile, { onDelete: "CASCADE" }) @JoinColumn({ name: "media_file_id" }) mediaFile!: MediaFile;
  @Column({ name: "recorded_by_user_id", type: "uuid", nullable: true }) recordedByUserId!: string | null;
  @ManyToOne(() => User, { nullable: true, onDelete: "SET NULL" }) @JoinColumn({ name: "recorded_by_user_id" }) recordedBy!: User | null;
  @Column({ type: "varchar", length: 20, default: "available" }) status!: "available" | "deleting" | "deleted";
  @CreateDateColumn({ name: "created_at", type: "timestamptz" }) createdAt!: Date;
  @Column({ name: "expires_at", type: "timestamptz", nullable: true }) expiresAt!: Date | null;
}
