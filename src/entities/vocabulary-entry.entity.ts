import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique, UpdateDateColumn } from "typeorm";
import { User } from "./user.entity";
import { Language } from "./language.entity";
import { SubtitleSession } from "./subtitle-session.entity";
import { TranscriptSegment } from "./transcript-segment.entity";

@Entity("vocabulary_entries")
@Unique("UQ_vocabulary_owner_term_languages", ["userId", "term", "sourceLanguageCode", "targetLanguageCode"])
export class VocabularyEntry {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "user_id", type: "uuid" }) userId!: string;
  @ManyToOne(() => User, { onDelete: "CASCADE" }) @JoinColumn({ name: "user_id" }) user!: User;
  @Column({ type: "varchar", length: 255 }) term!: string;
  @Column({ name: "source_language_code", type: "varchar", length: 10 }) sourceLanguageCode!: string;
  @ManyToOne(() => Language, { onDelete: "RESTRICT" }) @JoinColumn({ name: "source_language_code", referencedColumnName: "code" }) sourceLanguage!: Language;
  @Column({ name: "target_language_code", type: "varchar", length: 10 }) targetLanguageCode!: string;
  @ManyToOne(() => Language, { onDelete: "RESTRICT" }) @JoinColumn({ name: "target_language_code", referencedColumnName: "code" }) targetLanguage!: Language;
  @Column({ name: "source_context", type: "text", nullable: true }) sourceContext!: string | null;
  @Column({ type: "text" }) translation!: string;
  @Column({ type: "text" }) definition!: string;
  @Column({ name: "part_of_speech", type: "varchar", length: 60, nullable: true }) partOfSpeech!: string | null;
  @Column({ type: "varchar", length: 160, nullable: true }) pronunciation!: string | null;
  @Column({ name: "example_sentence", type: "text", nullable: true }) exampleSentence!: string | null;
  @Column({ type: "jsonb", default: () => "'[]'::jsonb" }) collocations!: string[];
  @Column({ name: "related_words", type: "jsonb", default: () => "'[]'::jsonb" }) relatedWords!: string[];
  @Column({ name: "session_id", type: "uuid", nullable: true }) sessionId!: string | null;
  @ManyToOne(() => SubtitleSession, { nullable: true, onDelete: "SET NULL" }) @JoinColumn({ name: "session_id" }) session!: SubtitleSession | null;
  @Column({ name: "segment_id", type: "bigint", nullable: true }) segmentId!: string | null;
  @ManyToOne(() => TranscriptSegment, { nullable: true, onDelete: "SET NULL" }) @JoinColumn({ name: "segment_id" }) segment!: TranscriptSegment | null;
  @Column({ type: "text", nullable: true }) notes!: string | null;
  @Column({ name: "is_mastered", type: "boolean", default: false }) isMastered!: boolean;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" }) createdAt!: Date;
  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" }) updatedAt!: Date;
}
