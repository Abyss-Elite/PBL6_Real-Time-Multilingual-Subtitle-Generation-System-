import {
  Entity,
  PrimaryColumn,
  Column,
  OneToOne,
  ManyToOne,
  JoinColumn,
  UpdateDateColumn,
} from "typeorm";
import { User } from "./user.entity";
import { Language } from "./language.entity";

@Entity("user_settings")
export class UserSetting {
  @PrimaryColumn({ type: "uuid" })
  userId!: string;

  @OneToOne(() => User, (user) => user.setting, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "user_id" })
  user!: User;

  @Column({ type: "varchar", length: 10, nullable: true })
  defaultSourceLanguageCode!: string | null;

  @ManyToOne(() => Language, (language) => language.userSettings, {
    nullable: true,
    onDelete: "SET NULL",
  })
  @JoinColumn({ name: "default_source_language_code", referencedColumnName: "code" })
  defaultSourceLanguage!: Language | null;

  @Column({ type: "varchar", length: 20, default: "vi" })
  interfaceLanguage!: string;

  @Column({ type: "boolean", default: true })
  saveTranscriptHistory!: boolean;

  @Column({ type: "jsonb", default: () => "'{}'::jsonb" })
  preferences!: Record<string, unknown>;

  @UpdateDateColumn({ type: "timestamptz" })
  updatedAt!: Date;
}