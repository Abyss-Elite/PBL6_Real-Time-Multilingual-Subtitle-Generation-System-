import {
  Entity,
  PrimaryColumn,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from "typeorm";
import { SubtitleSession } from "./subtitle-session.entity";
import { Language } from "./language.entity";

@Entity("session_target_languages")
export class SessionTargetLanguage {
  @PrimaryColumn({ name: "session_id", type: "uuid" })
  sessionId!: string;

  @PrimaryColumn({ name: "language_code", type: "varchar", length: 10 })
  languageCode!: string;

  @ManyToOne(() => SubtitleSession, (session) => session.targetLanguages, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "session_id" })
  session!: SubtitleSession;

  @ManyToOne(() => Language, (language) => language.sessionTargets, {
    onDelete: "RESTRICT",
  })
  @JoinColumn({ name: "language_code", referencedColumnName: "code" })
  language!: Language;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;
}