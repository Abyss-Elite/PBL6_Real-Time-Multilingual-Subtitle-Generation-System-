import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToOne,
  OneToMany,
} from "typeorm";
import { UserSetting } from "./user-setting.entity";
import { UserDefaultTargetLanguage } from "./user-default-target-language.entity";
import { SubtitleSession } from "./subtitle-session.entity";
import { ExportJob } from "./export-job.entity";

@Entity("users")
export class User {
  @Column({ type: "varchar", length: 20, default: "USER" })
  role!: "USER" | "ADMIN";

  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "varchar", length: 255, unique: true })
  email!: string;

  @Column({ type: "varchar", length: 255, nullable: true })
  passwordHash!: string | null;

  @Column({ type: "varchar", length: 255, nullable: true })
  refreshTokenHash!: string | null;

  @Column({ type: "varchar", length: 100, nullable: true })
  displayName!: string | null;

  @Column({ type: "timestamptz", nullable: true })
  emailVerifiedAt!: Date | null;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz" })
  updatedAt!: Date;

  @OneToOne(() => UserSetting, (setting) => setting.user)
  setting!: UserSetting;

  @OneToMany(
    () => UserDefaultTargetLanguage,
    (targetLanguage) => targetLanguage.user
  )
  defaultTargetLanguages!: UserDefaultTargetLanguage[];

  @OneToMany(() => SubtitleSession, (session) => session.user)
  sessions!: SubtitleSession[];

  @OneToMany(() => ExportJob, (job) => job.user)
  exportJobs!: ExportJob[];
}
