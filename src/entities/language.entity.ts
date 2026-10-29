import {
  Entity,
  PrimaryColumn,
  Column,
  OneToMany,
} from "typeorm";
import { UserSetting } from "./user-setting.entity";
import { UserDefaultTargetLanguage } from "./user-default-target-language.entity";
import { SubtitleSession } from "./subtitle-session.entity";
import { SessionTargetLanguage } from "./session-target-language.entity";
import { SegmentTranslation } from "./segment-translation.entity";

@Entity("languages")
export class Language {
  @PrimaryColumn({ type: "varchar", length: 10 })
  code!: string; // vi, ja, en

  @Column({ type: "varchar", length: 100 })
  name!: string; // Vietnamese, Japanese, English

  @Column({ type: "varchar", length: 100, nullable: true })
  nativeName!: string | null;

  @Column({ type: "boolean", default: true })
  isActive!: boolean;

  @OneToMany(() => UserSetting, (setting) => setting.defaultSourceLanguage)
  userSettings!: UserSetting[];

  @OneToMany(
    () => UserDefaultTargetLanguage,
    (targetLanguage) => targetLanguage.language
  )
  userDefaultTargets!: UserDefaultTargetLanguage[];

  @OneToMany(() => SubtitleSession, (session) => session.sourceLanguage)
  sourceSessions!: SubtitleSession[];

  @OneToMany(
    () => SessionTargetLanguage,
    (targetLanguage) => targetLanguage.language
  )
  sessionTargets!: SessionTargetLanguage[];

  @OneToMany(
    () => SegmentTranslation,
    (translation) => translation.targetLanguage
  )
  translations!: SegmentTranslation[];
}