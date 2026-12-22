import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
  CreateDateColumn,
} from "typeorm";
import { SubtitleSession } from "./subtitle-session.entity";
import { SegmentTranslation } from "./segment-translation.entity";
import { RoomParticipant } from "./room-participant.entity";

@Entity("transcript_segments")
export class TranscriptSegment {
  @PrimaryGeneratedColumn({ type: "bigint" })
  id!: string;

  @Column({ type: "uuid" })
  sessionId!: string;

  @ManyToOne(() => SubtitleSession, (session) => session.segments, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "session_id" })
  session!: SubtitleSession;

  @Column({ type: "integer" })
  sequenceNumber!: number;

  @Column({ type: "text" })
  text!: string;

  @Column({ type: "integer", nullable: true })
  startMs!: number | null;

  @Column({ type: "integer", nullable: true })
  endMs!: number | null;

  @Column({ type: "real", nullable: true })
  confidence!: number | null;

  @Column({ name: "speaker_label", type: "varchar", length: 100, nullable: true })
  speakerLabel!: string | null;

  @Column({ name: "participant_id", type: "uuid", nullable: true })
  participantId!: string | null;

  @ManyToOne(() => RoomParticipant, (participant) => participant.segments, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "participant_id" })
  participant!: RoomParticipant | null;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;

  @OneToMany(
    () => SegmentTranslation,
    (translation) => translation.segment
  )
  translations!: SegmentTranslation[];
}
