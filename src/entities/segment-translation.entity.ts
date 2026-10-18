import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Unique,
} from "typeorm";
import { TranscriptSegment } from "./transcript-segment.entity";
import { Language } from "./language.entity";

@Entity("segment_translations")
@Unique("uq_segment_translation_language", ["segmentId", "targetLanguageCode"])
export class SegmentTranslation {
  @PrimaryGeneratedColumn({ type: "bigint" })
  id!: string;

  @Column({ type: "bigint" })
  segmentId!: string;

  @ManyToOne(() => TranscriptSegment, (segment) => segment.translations, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "segment_id" })
  segment!: TranscriptSegment;

  @Column({ type: "varchar", length: 10 })
  targetLanguageCode!: string;

  @ManyToOne(() => Language, (language) => language.translations, {
    onDelete: "RESTRICT",
  })
  @JoinColumn({ name: "target_language_code", referencedColumnName: "code" })
  targetLanguage!: Language;

  @Column({ type: "text" })
  translatedText!: string;

  @Column({ type: "varchar", length: 100, nullable: true })
  modelName!: string | null;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;
}