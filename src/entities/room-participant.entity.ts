import { Check, Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, Unique } from "typeorm";
import { TranslationRoom } from "./translation-room.entity";
import { User } from "./user.entity";
import { Language } from "./language.entity";
import { TranscriptSegment } from "./transcript-segment.entity";
import { SubtitleSession } from "./subtitle-session.entity";

export enum RoomParticipantStatus { JOINED = "joined", LEFT = "left", DISCONNECTED = "disconnected", REMOVED = "removed" }

@Entity("room_participants")
@Unique("UQ_room_participants_key", ["roomId", "participantKey"])
@Check("CHK_room_participants_role", "role IN ('host', 'participant')")
export class RoomParticipant {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "room_id", type: "uuid" }) roomId!: string;
  @ManyToOne(() => TranslationRoom, (room) => room.participants, { onDelete: "CASCADE" }) @JoinColumn({ name: "room_id" }) room!: TranslationRoom;
  @Column({ name: "user_id", type: "uuid", nullable: true }) userId!: string | null;
  @ManyToOne(() => User, { nullable: true, onDelete: "SET NULL" }) @JoinColumn({ name: "user_id" }) user!: User | null;
  @Column({ name: "participant_key", type: "varchar", length: 100 }) participantKey!: string;
  @Column({ name: "display_name", type: "varchar", length: 100 }) displayName!: string;
  @Column({ type: "varchar", length: 20, default: "participant" }) role!: "host" | "participant";
  @Column({ type: "enum", enum: RoomParticipantStatus, enumName: "room_participant_status_enum", default: RoomParticipantStatus.JOINED }) status!: RoomParticipantStatus;
  @Column({ name: "source_language_code", type: "varchar", length: 10, nullable: true }) sourceLanguageCode!: string | null;
  @ManyToOne(() => Language, { nullable: true, onDelete: "RESTRICT" }) @JoinColumn({ name: "source_language_code", referencedColumnName: "code" }) sourceLanguage!: Language | null;
  @Column({ name: "target_language_code", type: "varchar", length: 10, nullable: true }) targetLanguageCode!: string | null;
  @ManyToOne(() => Language, { nullable: true, onDelete: "RESTRICT" }) @JoinColumn({ name: "target_language_code", referencedColumnName: "code" }) targetLanguage!: Language | null;
  @Column({ name: "microphone_enabled", type: "boolean", default: true }) microphoneEnabled!: boolean;
  @CreateDateColumn({ name: "joined_at", type: "timestamptz" }) joinedAt!: Date;
  @Column({ name: "left_at", type: "timestamptz", nullable: true }) leftAt!: Date | null;
  @Column({ name: "last_seen_at", type: "timestamptz", nullable: true }) lastSeenAt!: Date | null;
  @OneToMany(() => TranscriptSegment, (segment) => segment.participant) segments!: TranscriptSegment[];
  @OneToMany(() => SubtitleSession, (session) => session.roomParticipant) sessions!: SubtitleSession[];
}
