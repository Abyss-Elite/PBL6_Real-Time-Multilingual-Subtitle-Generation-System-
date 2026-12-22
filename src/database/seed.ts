import "reflect-metadata";
import bcrypt from "bcrypt";

import { AppDataSource } from "../config/data-source";

import { User } from "../entities/user.entity";
import { Language } from "../entities/language.entity";
import { UserSetting } from "../entities/user-setting.entity";
import { UserDefaultTargetLanguage } from "../entities/user-default-target-language.entity";
import {
  SubtitleSession,
  SubtitleSessionStatus,
} from "../entities/subtitle-session.entity";
import { SessionTargetLanguage } from "../entities/session-target-language.entity";
import { TranscriptSegment } from "../entities/transcript-segment.entity";
import { SegmentTranslation } from "../entities/segment-translation.entity";
import { SessionMetric } from "../entities/session-metric.entity";
import {
  ExportJob,
  ExportJobStatus,
  SubtitleExportFormat,
} from "../entities/export-job.entity";

async function seed() {
  try {
    await AppDataSource.initialize();

    console.log("Database connected.");

    // ============================================================
    // 1. LANGUAGES
    // ============================================================

    const languageRepository =
      AppDataSource.getRepository(Language);

    const languagesData = [
      {
        code: "en",
        name: "English",
        nativeName: "English",
      },
      {
        code: "vi",
        name: "Vietnamese",
        nativeName: "Tiếng Việt",
      },
      {
        code: "ja",
        name: "Japanese",
        nativeName: "日本語",
      },
    ];

    for (const languageData of languagesData) {
      const existingLanguage =
        await languageRepository.findOne({
          where: {
            code: languageData.code,
          },
        });

      if (!existingLanguage) {
        await languageRepository.save(
          languageRepository.create({
            ...languageData,
            isActive: true,
          }),
        );

        console.log(
          `Created language: ${languageData.code}`,
        );
      } else {
        await languageRepository.update(languageData.code, {
          ...languageData,
          isActive: true,
        });
      }
    }

    await AppDataSource.query(
      `UPDATE languages SET "isActive" = (code = ANY($1::text[]))`,
      [languagesData.map((language) => language.code)],
    );

    const languages =
      await languageRepository.find();

    const languageMap = new Map(
      languages.map((language) => [
        language.code,
        language,
      ]),
    );

    // ============================================================
    // 2. TEST USER
    // ============================================================

    const userRepository =
      AppDataSource.getRepository(User);

    const testEmail =
      "test@example.com";

    let user =
      await userRepository.findOne({
        where: {
          email: testEmail,
        },
      });

    if (!user) {
      user = userRepository.create({
        email: testEmail,
        displayName: "Test User",
        passwordHash: await bcrypt.hash(
          "Test123456",
          12,
        ),
        refreshTokenHash: null,
        emailVerifiedAt: new Date(),
      });

      user =
        await userRepository.save(user);

      console.log(
        `Created user: ${user.email}`,
      );
    } else {
      console.log(
        `User already exists: ${user.email}`,
      );
    }

    // ============================================================
    // 3. USER SETTINGS
    // ============================================================

    const settingRepository =
      AppDataSource.getRepository(UserSetting);

    let userSetting =
      await settingRepository.findOne({
        where: {
          userId: user.id,
        },
      });

    if (!userSetting) {
      userSetting =
        settingRepository.create({
          userId: user.id,
          user,
          defaultSourceLanguageCode: "en",
          defaultSourceLanguage:
            languageMap.get("en")!,
          interfaceLanguage: "en",
          saveTranscriptHistory: true,
          preferences: {
            theme: "light",
            fontSize: "medium",
            autoScroll: true,
          },
        });

      await settingRepository.save(
        userSetting,
      );

      console.log(
        "Created user settings.",
      );
    }

    // ============================================================
    // 4. USER DEFAULT TARGET LANGUAGES
    // ============================================================

    const defaultTargetRepository =
      AppDataSource.getRepository(
        UserDefaultTargetLanguage,
      );

    const defaultTargetCodes = [
      "vi",
      "ja",
    ];

    for (
      const languageCode of defaultTargetCodes
    ) {
      const existing =
        await defaultTargetRepository.findOne({
          where: {
            userId: user.id,
            languageCode,
          },
        });

      if (!existing) {
        const language =
          languageMap.get(languageCode);

        if (!language) {
          continue;
        }

        await defaultTargetRepository.save(
          defaultTargetRepository.create({
            userId: user.id,
            languageCode,
            user,
            language,
          }),
        );
      }
    }

    console.log(
      "Default target languages seeded.",
    );

    // ============================================================
    // 5. SUBTITLE SESSIONS
    // ============================================================

    const sessionRepository =
      AppDataSource.getRepository(
        SubtitleSession,
      );

    const sessionData = [
      {
        title:
          "English Conversation Practice",
        sourceLanguageCode: "en",
        targetLanguageCodes: ["vi", "ja"],
        status:
          SubtitleSessionStatus.COMPLETED,
        autoDetectSourceLanguage: false,
        startedAt: new Date(
          "2026-11-12T02:30:00.000Z",
        ),
        endedAt: new Date(
          "2026-11-12T02:45:00.000Z",
        ),
      },
      {
        title:
          "Japanese Daily Conversation",
        sourceLanguageCode: "ja",
        targetLanguageCodes: ["en", "vi"],
        status:
          SubtitleSessionStatus.COMPLETED,
        autoDetectSourceLanguage: false,
        startedAt: new Date(
          "2026-11-11T08:00:00.000Z",
        ),
        endedAt: new Date(
          "2026-11-11T08:25:00.000Z",
        ),
      },
      {
        title:
          "AI and Technology Discussion",
        sourceLanguageCode: "en",
        targetLanguageCodes: ["vi"],
        status:
          SubtitleSessionStatus.COMPLETED,
        autoDetectSourceLanguage: true,
        startedAt: new Date(
          "2026-11-10T04:15:00.000Z",
        ),
        endedAt: new Date(
          "2026-11-10T04:50:00.000Z",
        ),
      },
      {
        title:
          "Vietnamese Presentation Practice",
        sourceLanguageCode: "vi",
        targetLanguageCodes: ["en", "ja"],
        status:
          SubtitleSessionStatus.COMPLETED,
        autoDetectSourceLanguage: false,
        startedAt: new Date(
          "2026-11-09T03:00:00.000Z",
        ),
        endedAt: new Date(
          "2026-11-09T03:18:00.000Z",
        ),
      },
      {
        title:
          "English Listening Exercise",
        sourceLanguageCode: "en",
        targetLanguageCodes: ["vi"],
        status:
          SubtitleSessionStatus.ACTIVE,
        autoDetectSourceLanguage: true,
        startedAt: new Date(
          "2026-11-12T10:00:00.000Z",
        ),
        endedAt: null,
      },
      {
        title:
          "Japanese Anime Dialogue",
        sourceLanguageCode: "ja",
        targetLanguageCodes: ["en"],
        status:
          SubtitleSessionStatus.COMPLETED,
        autoDetectSourceLanguage: false,
        startedAt: new Date(
          "2026-11-08T06:30:00.000Z",
        ),
        endedAt: new Date(
          "2026-11-08T06:55:00.000Z",
        ),
      },
    ];

    const createdSessions: SubtitleSession[] =
      [];

    for (const data of sessionData) {
      let session =
        await sessionRepository.findOne({
          where: {
            userId: user.id,
            title: data.title,
          },
        });

      if (!session) {
        const sourceLanguage =
          languageMap.get(
            data.sourceLanguageCode,
          )!;

        session =
          sessionRepository.create({
            userId: user.id,
            user,
            title: data.title,
            sourceLanguageCode:
              data.sourceLanguageCode,
            sourceLanguage,
            status: data.status,
            autoDetectSourceLanguage:
              data.autoDetectSourceLanguage,
            startedAt: data.startedAt,
            endedAt: data.endedAt,
          });

        session =
          await sessionRepository.save(
            session,
          );

        console.log(
          `Created session: ${session.title}`,
        );
      }

      createdSessions.push(session);

      // ==========================================================
      // 6. SESSION TARGET LANGUAGES
      // ==========================================================

      const sessionTargetRepository =
        AppDataSource.getRepository(
          SessionTargetLanguage,
        );

      for (
        const languageCode of data.targetLanguageCodes
      ) {
        const existingTarget =
          await sessionTargetRepository.findOne({
            where: {
              sessionId: session.id,
              languageCode,
            },
          });

        if (!existingTarget) {
          const language =
            languageMap.get(languageCode);

          if (!language) {
            continue;
          }

          await sessionTargetRepository.save(
            sessionTargetRepository.create({
              sessionId: session.id,
              languageCode,
              session,
              language,
            }),
          );
        }
      }
    }

    // ============================================================
    // 7. TRANSCRIPT SEGMENTS
    // ============================================================

    const segmentRepository =
      AppDataSource.getRepository(
        TranscriptSegment,
      );

    const translationRepository =
      AppDataSource.getRepository(
        SegmentTranslation,
      );

    const transcriptContent = [
      [
        {
          text:
            "Hello everyone. Welcome to today's English conversation practice.",
          startMs: 0,
          endMs: 4500,
          confidence: 0.97,
          translations: {
            vi: "Xin chào mọi người. Chào mừng đến với buổi luyện hội thoại tiếng Anh hôm nay.",
            ja: "皆さん、こんにちは。今日の英会話練習へようこそ。",
          },
        },
        {
          text:
            "Today we are going to talk about learning new languages.",
          startMs: 5000,
          endMs: 9500,
          confidence: 0.96,
          translations: {
            vi: "Hôm nay chúng ta sẽ nói về việc học các ngôn ngữ mới.",
            ja: "今日は新しい言語を学ぶことについて話します。",
          },
        },
        {
          text:
            "Regular practice is one of the most important parts of language learning.",
          startMs: 10000,
          endMs: 15500,
          confidence: 0.94,
          translations: {
            vi: "Luyện tập thường xuyên là một trong những phần quan trọng nhất của việc học ngôn ngữ.",
            ja: "定期的な練習は、言語学習で最も重要なことの一つです。",
          },
        },
        {
          text:
            "Do not be afraid of making mistakes when you speak.",
          startMs: 16000,
          endMs: 20000,
          confidence: 0.98,
          translations: {
            vi: "Đừng sợ mắc lỗi khi bạn nói.",
            ja: "話すときに間違えることを恐れないでください。",
          },
        },
      ],

      [
        {
          text:
            "こんにちは。今日は日本語の日常会話を練習します。",
          startMs: 0,
          endMs: 5000,
          confidence: 0.95,
          translations: {
            en: "Hello. Today we will practice everyday Japanese conversation.",
            vi: "Xin chào. Hôm nay chúng ta sẽ luyện hội thoại tiếng Nhật hàng ngày.",
          },
        },
        {
          text:
            "週末は何をする予定ですか。",
          startMs: 5500,
          endMs: 8500,
          confidence: 0.97,
          translations: {
            en: "What are you planning to do this weekend?",
            vi: "Bạn dự định làm gì vào cuối tuần này?",
          },
        },
        {
          text:
            "私は友達と一緒に映画を見に行く予定です。",
          startMs: 9000,
          endMs: 13000,
          confidence: 0.96,
          translations: {
            en: "I am planning to go to see a movie with my friends.",
            vi: "Tôi dự định đi xem phim cùng bạn bè.",
          },
        },
      ],

      [
        {
          text:
            "Artificial intelligence is changing the way we work and learn.",
          startMs: 0,
          endMs: 5000,
          confidence: 0.96,
          translations: {
            vi: "Trí tuệ nhân tạo đang thay đổi cách chúng ta làm việc và học tập.",
          },
        },
        {
          text:
            "Machine learning helps computers learn patterns from data.",
          startMs: 5500,
          endMs: 10000,
          confidence: 0.94,
          translations: {
            vi: "Học máy giúp máy tính học các mẫu từ dữ liệu.",
          },
        },
        {
          text:
            "Technology can support people, but people still need to make important decisions.",
          startMs: 10500,
          endMs: 16000,
          confidence: 0.93,
          translations: {
            vi: "Công nghệ có thể hỗ trợ con người, nhưng con người vẫn cần đưa ra những quyết định quan trọng.",
          },
        },
      ],

      [
        {
          text:
            "Xin chào mọi người. Hôm nay tôi sẽ trình bày về thành phố Đà Nẵng.",
          startMs: 0,
          endMs: 5000,
          confidence: 0.97,
          translations: {
            en: "Hello everyone. Today I will give a presentation about Da Nang city.",
            ja: "皆さん、こんにちは。今日はダナン市について発表します。",
          },
        },
        {
          text:
            "Đà Nẵng nổi tiếng với những bãi biển đẹp và phong cảnh thiên nhiên.",
          startMs: 5500,
          endMs: 10500,
          confidence: 0.95,
          translations: {
            en: "Da Nang is famous for its beautiful beaches and natural scenery.",
            ja: "ダナンは美しいビーチと自然の景色で有名です。",
          },
        },
      ],

      [
        {
          text:
            "This is an active listening exercise for English learners.",
          startMs: 0,
          endMs: 4000,
          confidence: 0.95,
          translations: {
            vi: "Đây là bài luyện nghe chủ động dành cho người học tiếng Anh.",
          },
        },
      ],

      [
        {
          text:
            "この映画はとても面白いですね。",
          startMs: 0,
          endMs: 3000,
          confidence: 0.98,
          translations: {
            en: "This movie is very interesting, isn't it?",
          },
        },
        {
          text:
            "次の場面も楽しみです。",
          startMs: 3500,
          endMs: 6000,
          confidence: 0.96,
          translations: {
            en: "I am looking forward to the next scene too.",
          },
        },
      ],
    ];

    for (
      let sessionIndex = 0;
      sessionIndex < createdSessions.length;
      sessionIndex++
    ) {
      const session =
        createdSessions[sessionIndex];

      const segments =
        transcriptContent[
          sessionIndex
        ] ?? [];

      for (
        let index = 0;
        index < segments.length;
        index++
      ) {
        const segmentData =
          segments[index];

        let segment =
          await segmentRepository.findOne({
            where: {
              sessionId: session.id,
              sequenceNumber: index + 1,
            },
          });

        if (!segment) {
          segment =
            segmentRepository.create({
              sessionId: session.id,
              session,
              sequenceNumber: index + 1,
              text: segmentData.text,
              startMs:
                segmentData.startMs,
              endMs:
                segmentData.endMs,
              confidence:
                segmentData.confidence,
            });

          segment =
            await segmentRepository.save(
              segment,
            );
        }

        // ========================================================
        // 8. SEGMENT TRANSLATIONS
        // ========================================================

        for (
          const [
            languageCode,
            translatedText,
          ] of Object.entries(
            segmentData.translations,
          )
        ) {
          const existingTranslation =
            await translationRepository.findOne({
              where: {
                segmentId: segment.id,
                targetLanguageCode:
                  languageCode,
              },
            });

          if (!existingTranslation) {
            const language =
              languageMap.get(
                languageCode,
              );

            if (!language) {
              continue;
            }

            await translationRepository.save(
              translationRepository.create({
                segmentId: segment.id,
                segment,
                targetLanguageCode:
                  languageCode,
                targetLanguage: language,
                translatedText,
                modelName:
                  "seed-model",
              }),
            );
          }
        }
      }
    }

    console.log(
      "Transcript segments seeded.",
    );

    // ============================================================
    // 9. SESSION METRICS
    // ============================================================

    const metricRepository =
      AppDataSource.getRepository(
        SessionMetric,
      );

    for (
      const session of createdSessions
    ) {
      const existingMetric =
        await metricRepository.findOne({
          where: {
            sessionId: session.id,
            metricName:
              "average_confidence",
          },
        });

      if (!existingMetric) {
        await metricRepository.save(
          metricRepository.create({
            sessionId: session.id,
            session,
            metricName:
              "average_confidence",
            metricValue: 0.95,
            unit: "score",
            metadata: {
              source: "seed",
            },
          }),
        );
      }
    }

    console.log(
      "Session metrics seeded.",
    );

    // ============================================================
    // 10. EXPORT JOBS
    // ============================================================

    const exportJobRepository =
      AppDataSource.getRepository(
        ExportJob,
      );

    const completedSessions =
      createdSessions.filter(
        (session) =>
          session.status ===
          SubtitleSessionStatus.COMPLETED,
      );

    for (
      const session of completedSessions.slice(
        0,
        3,
      )
    ) {
      const existingJob =
        await exportJobRepository.findOne({
          where: {
            sessionId: session.id,
            format:
              SubtitleExportFormat.SRT,
          },
        });

      if (!existingJob) {
        await exportJobRepository.save(
          exportJobRepository.create({
            sessionId: session.id,
            session,
            userId: user.id,
            user,
            format:
              SubtitleExportFormat.SRT,
            languageCode:
              session.sourceLanguageCode ||
              "en",
            status:
              ExportJobStatus.COMPLETED,
            filePath:
              `/exports/${session.id}.srt`,
            errorMessage: null,
          }),
        );
      }
    }

    // Một export đang xử lý để test UI
    if (createdSessions.length > 0) {
      const session =
        createdSessions[0];

      const existingProcessingJob =
        await exportJobRepository.findOne({
          where: {
            sessionId: session.id,
            format:
              SubtitleExportFormat.VTT,
          },
        });

      if (!existingProcessingJob) {
        await exportJobRepository.save(
          exportJobRepository.create({
            sessionId: session.id,
            session,
            userId: user.id,
            user,
            format:
              SubtitleExportFormat.VTT,
            languageCode: "vi",
            status:
              ExportJobStatus.PROCESSING,
            filePath: null,
            errorMessage: null,
          }),
        );
      }
    }

    console.log(
      "Export jobs seeded.",
    );

    // ============================================================
    // SUMMARY
    // ============================================================

    console.log("");
    console.log("=================================");
    console.log("SEED COMPLETED SUCCESSFULLY");
    console.log("=================================");
    console.log(`User: ${user.email}`);
    console.log(`User ID: ${user.id}`);
    console.log(
      `Sessions: ${createdSessions.length}`,
    );
    console.log(
      "Languages: en, vi, ja, ko, zh, fr",
    );
    console.log("Password: Test123456");
    console.log("=================================");

  } catch (error) {
    console.error(
      "SEED FAILED:",
      error,
    );
  } finally {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
  }
}

void seed();
