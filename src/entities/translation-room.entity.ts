import { Check, Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, Unique, UpdateDateColumn } from "typeorm";
import { User } from "./user.entity";
import { RoomParticipant } from "./room-participant.entity";
import { SubtitleSession } from "./subtitle-session.entity";
import { RoomRecording } from "./room-recording.entity";
import { RoomLanguage } from "./room-language.entity";

export enum TranslationRoomStatus { WAITING = "waiting", ACTIVE = "active", PAUSED = "paused", COMPLETED = "completed", CLOSED = "closed" }

@Entity("translation_rooms")
@Unique("UQ_translation_rooms_room_code", ["roomCode"])
@Check("CHK_translation_rooms_max_participants", "max_participants > 0")
export class TranslationRoom {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "host_user_id", type: "uuid" }) hostUserId!: string;
  @ManyToOne(() => User, { onDelete: "RESTRICT" }) @JoinColumn({ name: "host_user_id" }) host!: User;
  @Column({ name: "room_code", type: "varchar", length: 16, unique: true }) roomCode!: string;
  @Column({ type: "varchar", length: 255 }) name!: string;
  @Column({ type: "enum", enum: TranslationRoomStatus, enumName: "translation_room_status_enum", default: TranslationRoomStatus.WAITING }) status!: TranslationRoomStatus;
  @Column({ name: "max_participants", type: "integer", default: 8 }) maxParticipants!: number;
  @Column({ name: "is_private", type: "boolean", default: true }) isPrivate!: boolean;
  @Column({ type: "jsonb", default: () => "'{}'::jsonb" }) settings!: Record<string, unknown>;
  @Column({ name: "started_at", type: "timestamptz", nullable: true }) startedAt!: Date | null;
  @Column({ name: "ended_at", type: "timestamptz", nullable: true }) endedAt!: Date | null;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" }) createdAt!: Date;
  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" }) updatedAt!: Date;
  @OneToMany(() => RoomParticipant, (participant) => participant.room) participants!: RoomParticipant[];
  @OneToMany(() => RoomLanguage, (language) => language.room) languages!: RoomLanguage[];
  @OneToMany(() => SubtitleSession, (session) => session.room) sessions!: SubtitleSession[];
  @OneToMany(() => RoomRecording, (recording) => recording.room) recordings!: RoomRecording[];
}
