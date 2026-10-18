import {
  Entity,
  PrimaryColumn,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from "typeorm";
import { User } from "./user.entity";
import { Language } from "./language.entity";

@Entity("user_default_target_languages")
export class UserDefaultTargetLanguage {
  @PrimaryColumn({ type: "uuid" })
  userId!: string;

  @PrimaryColumn({ type: "varchar", length: 10 })
  languageCode!: string;

  @ManyToOne(() => User, (user) => user.defaultTargetLanguages, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "user_id" })
  user!: User;

  @ManyToOne(() => Language, (language) => language.userDefaultTargets, {
    onDelete: "RESTRICT",
  })
  @JoinColumn({ name: "language_code", referencedColumnName: "code" })
  language!: Language;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;
}