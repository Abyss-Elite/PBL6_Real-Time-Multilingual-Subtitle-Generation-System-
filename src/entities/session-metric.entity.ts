import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from "typeorm";
import { SubtitleSession } from "./subtitle-session.entity";

@Entity("session_metrics")
export class SessionMetric {
  @PrimaryGeneratedColumn({ type: "bigint" })
  id!: string;

  @Column({ type: "uuid" })
  sessionId!: string;

  @ManyToOne(() => SubtitleSession, (session) => session.metrics, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "session_id" })
  session!: SubtitleSession;

  @Column({ type: "varchar", length: 100 })
  metricName!: string;

  @Column({ type: "double precision" })
  metricValue!: number;

  @Column({ type: "varchar", length: 30, nullable: true })
  unit!: string | null;

  @Column({ type: "jsonb", default: () => "'{}'::jsonb" })
  metadata!: Record<string, unknown>;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;
}