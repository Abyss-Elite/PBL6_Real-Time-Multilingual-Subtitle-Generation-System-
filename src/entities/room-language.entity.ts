import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from "typeorm";
import { Language } from "./language.entity";
import { TranslationRoom } from "./translation-room.entity";

@Entity("room_languages")
@Unique("UQ_room_languages_room_language", ["roomId", "languageCode"])
export class RoomLanguage {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ name: "room_id", type: "uuid" })
  roomId!: string;

  @ManyToOne(() => TranslationRoom, (room) => room.languages, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "room_id" })
  room!: TranslationRoom;

  @Column({ name: "language_code", type: "varchar", length: 10 })
  languageCode!: string;

  @ManyToOne(() => Language, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "language_code", referencedColumnName: "code" })
  language!: Language;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
}
