import "reflect-metadata";
import "dotenv/config";
import { DataSource } from "typeorm";

import { User } from "../entities/user.entity";
import { Language } from "../entities/language.entity";
import { UserSetting } from "../entities/user-setting.entity";
import { UserDefaultTargetLanguage } from "../entities/user-default-target-language.entity";
import { SubtitleSession } from "../entities/subtitle-session.entity";
import { SessionTargetLanguage } from "../entities/session-target-language.entity";
import { TranscriptSegment } from "../entities/transcript-segment.entity";
import { SegmentTranslation } from "../entities/segment-translation.entity";
import { SessionMetric } from "../entities/session-metric.entity";
import { ExportJob } from "../entities/export-job.entity";
import { AuthActionToken } from "../entities/auth-action-token.entity";
import { AudioJob } from "../entities/audio-job.entity";
import { MediaFile } from "../entities/media-file.entity";
import { VideoJob } from "../entities/video-job.entity";
import { TranslationRoom } from "../entities/translation-room.entity";
import { RoomParticipant } from "../entities/room-participant.entity";
import { RoomRecording } from "../entities/room-recording.entity";
import { RoomLanguage } from "../entities/room-language.entity";
import { VocabularyEntry } from "../entities/vocabulary-entry.entity";

export const AppDataSource = new DataSource({
  type: "postgres",

  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 5433),
  username: process.env.DB_USERNAME || "postgres",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_DATABASE || "realtime_subtitle_db",

  entities: [
    User,
    Language,
    UserSetting,
    UserDefaultTargetLanguage,
    SubtitleSession,
    SessionTargetLanguage,
    TranscriptSegment,
    SegmentTranslation,
    SessionMetric,
    ExportJob,
    AuthActionToken,
    AudioJob,
    MediaFile,
    VideoJob,
    TranslationRoom,
    RoomParticipant,
    RoomLanguage,
    RoomRecording,
    VocabularyEntry,
  ],

  migrations: ["src/migrations/*{.ts,.js}"],

  synchronize: false,
  logging: process.env.NODE_ENV === "development",
});
