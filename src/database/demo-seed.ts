import "reflect-metadata";
import bcrypt from "bcrypt";
import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { AudioJob } from "../entities/audio-job.entity";
import { ExportJob, ExportJobStatus, SubtitleExportFormat } from "../entities/export-job.entity";
import { Language } from "../entities/language.entity";
import { MediaFile } from "../entities/media-file.entity";
import { MediaJobStatus } from "../entities/media-job-status";
import { SegmentTranslation } from "../entities/segment-translation.entity";
import { SessionMetric } from "../entities/session-metric.entity";
import { SessionTargetLanguage } from "../entities/session-target-language.entity";
import { SubtitleSession, SubtitleSessionStatus } from "../entities/subtitle-session.entity";
import { TranscriptSegment } from "../entities/transcript-segment.entity";
import { User } from "../entities/user.entity";
import { UserDefaultTargetLanguage } from "../entities/user-default-target-language.entity";
import { UserSetting } from "../entities/user-setting.entity";
import { VideoJob } from "../entities/video-job.entity";
import { VocabularyEntry } from "../entities/vocabulary-entry.entity";

const USER_COUNT = 10;
const SESSIONS_PER_USER = 5;
const DEMO_PASSWORD = "Demo12345!";
const demoUserNames = [
  "Nguyễn Minh Anh",
  "Trần Quốc Bảo",
  "Lê Hoàng Phúc",
  "Phạm Ngọc Linh",
  "Võ Gia Huy",
  "Đặng Khánh Vy",
  "Bùi Thanh Tùng",
  "Đỗ Hà My",
  "Hồ Nhật Nam",
  "Phan Thảo Nhi",
];
const sourceCodes = ["en", "vi", "ja"] as const;
type DemoLanguageCode = (typeof sourceCodes)[number];
const DEMO_EMAIL = (index: number) =>
  `demo.user${String(index + 1).padStart(2, "0")}@example.test`;
const DAY_MS = 24 * 60 * 60 * 1000;
const legacyTopicTitles = [
  "Daily conversation",
  "Travel planning",
  "Learning habits",
  "Food and culture",
  "Technology at work",
];

function demoLanguageCode(code: string | null): DemoLanguageCode {
  if (code === "en" || code === "vi" || code === "ja") return code;
  throw new Error(`Unsupported demo language: ${code}`);
}

function targetLanguageCodes(
  sourceCode: DemoLanguageCode,
): DemoLanguageCode[] {
  if (sourceCode === "en") return ["vi", "ja"];
  if (sourceCode === "vi") return ["en", "ja"];
  return ["en", "vi"];
}

const languageData = [
  { code: "vi", name: "Vietnamese", nativeName: "Tiếng Việt" },
  { code: "en", name: "English", nativeName: "English" },
  { code: "ja", name: "Japanese", nativeName: "日本語" },
];

const conversationSamples = [
  {
    title: "Luyện hội thoại tiếng Anh hằng ngày",
    lines: [
      {
        en: "How was your weekend? Did you get a chance to relax?",
        vi: "Cuối tuần của bạn thế nào? Bạn có thời gian nghỉ ngơi không?",
        ja: "週末はどうでしたか。ゆっくり休めましたか。",
      },
      {
        en: "I visited my parents and tried a new coffee shop near their house.",
        vi: "Tôi đến thăm bố mẹ và thử một quán cà phê mới gần nhà họ.",
        ja: "両親を訪ねて、家の近くにある新しいカフェに行きました。",
      },
      {
        en: "Would you recommend it? I am looking for a quiet place to read.",
        vi: "Bạn có giới thiệu quán đó không? Tôi đang tìm một nơi yên tĩnh để đọc sách.",
        ja: "おすすめですか。読書ができる静かな場所を探しています。",
      },
      {
        en: "The coffee was good, and there were plenty of seats by the window.",
        vi: "Cà phê ngon, và có nhiều chỗ ngồi cạnh cửa sổ.",
        ja: "コーヒーがおいしくて、窓際の席もたくさんありました。",
      },
      {
        en: "That sounds perfect. Maybe we can go there after work on Friday.",
        vi: "Nghe tuyệt đấy. Có lẽ thứ Sáu tan làm chúng ta có thể đến đó.",
        ja: "いいですね。金曜日の仕事の後に一緒に行きませんか。",
      },
      {
        en: "Sure. I will send you the address and check what time it closes.",
        vi: "Được chứ. Tôi sẽ gửi địa chỉ và xem quán đóng cửa lúc mấy giờ.",
        ja: "もちろんです。住所を送って、閉店時間も確認します。",
      },
    ],
  },
  {
    title: "Lên kế hoạch cho chuyến du lịch",
    lines: [
      {
        en: "Have you booked a hotel for the trip to Da Nang yet?",
        vi: "Bạn đã đặt khách sạn cho chuyến đi Đà Nẵng chưa?",
        ja: "ダナン旅行のホテルはもう予約しましたか。",
      },
      {
        en: "Not yet. I am comparing a few places near the beach.",
        vi: "Chưa. Tôi đang so sánh một vài chỗ gần bãi biển.",
        ja: "まだです。ビーチの近くにある宿をいくつか比べています。",
      },
      {
        en: "Let's choose one with breakfast and easy access to the city center.",
        vi: "Mình chọn chỗ có bữa sáng và dễ đi đến trung tâm thành phố nhé.",
        ja: "朝食付きで、市内中心部へ行きやすいところにしましょう。",
      },
      {
        en: "The train arrives around nine, so we should plan how to get there.",
        vi: "Tàu đến khoảng chín giờ, nên mình cần tính cách di chuyển đến đó.",
        ja: "電車は九時ごろ到着するので、ホテルまでの行き方を考えましょう。",
      },
      {
        en: "We can take a taxi, or use the airport shuttle if it is still running.",
        vi: "Mình có thể đi taxi hoặc dùng xe đưa đón nếu vẫn còn hoạt động.",
        ja: "タクシーか、まだ運行していれば空港シャトルを利用できます。",
      },
      {
        en: "I will check the schedule and share the itinerary tonight.",
        vi: "Tối nay tôi sẽ kiểm tra lịch trình và gửi kế hoạch cho mọi người.",
        ja: "今夜、時刻表を確認して旅程を共有します。",
      },
    ],
  },
  {
    title: "Trao đổi kinh nghiệm học ngoại ngữ",
    lines: [
      {
        en: "I understand podcasts better now, but fast conversations are still difficult.",
        vi: "Bây giờ tôi nghe podcast tốt hơn, nhưng hội thoại nhanh vẫn khó.",
        ja: "ポッドキャストは前より聞き取れますが、速い会話はまだ難しいです。",
      },
      {
        en: "Try listening once without subtitles, then listen again with the transcript.",
        vi: "Hãy thử nghe một lần không có phụ đề, rồi nghe lại cùng bản chép lời.",
        ja: "字幕なしで一度聞いてから、書き起こしを見てもう一度聞いてみてください。",
      },
      {
        en: "I usually write down new phrases and review them on the bus.",
        vi: "Tôi thường ghi lại cụm từ mới và ôn chúng trên xe buýt.",
        ja: "新しい表現を書き留めて、バスの中で復習することが多いです。",
      },
      {
        en: "That is helpful. How do you practice pronunciation?",
        vi: "Cách đó hữu ích đấy. Bạn luyện phát âm như thế nào?",
        ja: "それは役に立ちそうですね。発音はどうやって練習していますか。",
      },
      {
        en: "I repeat short sentences and record myself to compare the sounds.",
        vi: "Tôi lặp lại các câu ngắn và ghi âm để so sánh cách phát âm.",
        ja: "短い文を繰り返し、自分の声を録音して発音を比べています。",
      },
      {
        en: "Let's share a few study resources after class.",
        vi: "Sau buổi học, mình chia sẻ một vài tài liệu học nhé.",
        ja: "授業の後で、学習に役立つ資料を共有しましょう。",
      },
    ],
  },
  {
    title: "Gọi món và tìm hiểu ẩm thực địa phương",
    lines: [
      {
        en: "Could you recommend a local dish that is not too spicy?",
        vi: "Bạn có thể gợi ý món địa phương nào không quá cay không?",
        ja: "辛すぎない地元の料理をおすすめしていただけますか。",
      },
      {
        en: "The grilled fish is popular, and we can prepare it with mild seasoning.",
        vi: "Cá nướng rất được ưa chuộng, và chúng tôi có thể nêm vị nhẹ.",
        ja: "焼き魚が人気です。辛さを控えめに調理できます。",
      },
      {
        en: "That sounds good. Does it come with rice and vegetables?",
        vi: "Nghe ngon đấy. Món đó có ăn kèm cơm và rau không?",
        ja: "おいしそうですね。ご飯と野菜は付きますか。",
      },
      {
        en: "Yes, and the vegetables are from a farm just outside the city.",
        vi: "Có, rau được lấy từ một trang trại ngay ngoại ô thành phố.",
        ja: "はい。野菜は市外の農場から仕入れています。",
      },
      {
        en: "I will have that, please. Could we also get some fresh lime?",
        vi: "Cho tôi món đó nhé. Cho chúng tôi thêm chanh tươi được không?",
        ja: "それをお願いします。生のライムもいただけますか。",
      },
      {
        en: "Of course. I will bring the menu back when you are ready.",
        vi: "Tất nhiên. Khi nào mọi người cần, tôi sẽ mang thực đơn lại.",
        ja: "もちろんです。ご希望のときにメニューをお持ちします。",
      },
    ],
  },
  {
    title: "Họp nhóm về tiến độ dự án",
    lines: [
      {
        en: "The new subtitle screen is ready for a review.",
        vi: "Màn hình phụ đề mới đã sẵn sàng để mọi người xem xét.",
        ja: "新しい字幕画面のレビュー準備ができました。",
      },
      {
        en: "I tested it on a phone, and the text remains readable.",
        vi: "Tôi đã kiểm tra trên điện thoại và chữ vẫn dễ đọc.",
        ja: "スマートフォンで確認しましたが、文字は読みやすいままです。",
      },
      {
        en: "Great. Did you also check what happens when the connection drops?",
        vi: "Tốt. Bạn đã kiểm tra tình huống mất kết nối chưa?",
        ja: "いいですね。接続が切れた場合の動作も確認しましたか。",
      },
      {
        en: "Yes, the app reconnects and loads the missing subtitle segments.",
        vi: "Rồi, ứng dụng kết nối lại và tải những đoạn phụ đề còn thiếu.",
        ja: "はい。アプリは再接続し、欠けていた字幕を読み込みます。",
      },
      {
        en: "Please add that result to the test notes before the release.",
        vi: "Trước khi phát hành, hãy ghi kết quả đó vào ghi chú kiểm thử.",
        ja: "リリース前に、その結果をテスト記録へ追加してください。",
      },
      {
        en: "I will update the notes and send the review link this afternoon.",
        vi: "Chiều nay tôi sẽ cập nhật ghi chú và gửi đường dẫn xem xét.",
        ja: "今日の午後に記録を更新し、レビュー用リンクを送ります。",
      },
    ],
  },
];

const vocabularySamples = [
  {
    term: "communication",
    translation: "giao tiếp",
    definition: "The act of sharing information, ideas, or feelings.",
    partOfSpeech: "noun",
    example: "Clear communication helps teams work together.",
  },
  {
    term: "practice",
    translation: "luyện tập",
    definition: "Repeated activity that helps improve a skill.",
    partOfSpeech: "noun",
    example: "Daily practice improves listening skills.",
  },
  {
    term: "respond",
    translation: "phản hồi",
    definition: "To say or do something as an answer.",
    partOfSpeech: "verb",
    example: "Take a moment to respond thoughtfully.",
  },
  {
    term: "expression",
    translation: "cách diễn đạt",
    definition: "A word or phrase used to convey an idea.",
    partOfSpeech: "noun",
    example: "That expression is common in conversation.",
  },
];

async function seedDemoData() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Demo seeding is disabled when NODE_ENV=production.");
  }

  await AppDataSource.initialize();

  try {
    const languageRepository = AppDataSource.getRepository(Language);
    for (const language of languageData) {
      await languageRepository.upsert(
        { ...language, isActive: true },
        ["code"],
      );
    }

    const languages = new Map(
      (await languageRepository.find()).map((language) => [
        language.code,
        language,
      ]),
    );
    const requireLanguage = (code: string) => {
      const language = languages.get(code);
      if (!language) throw new Error(`Missing language: ${code}`);
      return language;
    };

    const userRepository = AppDataSource.getRepository(User);
    const emails = Array.from({ length: USER_COUNT }, (_, index) =>
      DEMO_EMAIL(index),
    );
    const existingUsers = await userRepository.find({
      where: { email: In(emails) },
    });
    const usersByEmail = new Map(existingUsers.map((user) => [user.email, user]));
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
    let createdUserCount = 0;

    for (let index = 0; index < USER_COUNT; index++) {
      const email = DEMO_EMAIL(index);
      const existingUser = usersByEmail.get(email);
      if (existingUser) {
        const displayName = demoUserNames[index];
        if (existingUser.displayName !== displayName) {
          existingUser.displayName = displayName;
          usersByEmail.set(email, await userRepository.save(existingUser));
        }
        continue;
      }
      const user = userRepository.create({
        email,
        displayName: demoUserNames[index],
        passwordHash,
        refreshTokenHash: null,
        emailVerifiedAt: new Date(),
        role: "USER",
      });
      usersByEmail.set(email, await userRepository.save(user));
      createdUserCount++;
    }

    const users = emails.map((email) => {
      const user = usersByEmail.get(email);
      if (!user) throw new Error(`Failed to load demo user ${email}`);
      return user;
    });
    const userIds = users.map((user) => user.id);
    const settingRepository = AppDataSource.getRepository(UserSetting);
    const existingSettings = await settingRepository.find({
      where: { userId: In(userIds) },
    });
    const settingsByUser = new Set(existingSettings.map((setting) => setting.userId));
    const settings = users
      .filter((user) => !settingsByUser.has(user.id))
      .map((user, index) =>
        settingRepository.create({
          userId: user.id,
          user,
          defaultSourceLanguageCode: sourceCodes[index % sourceCodes.length],
          defaultSourceLanguage: requireLanguage(
            sourceCodes[index % sourceCodes.length],
          ),
          interfaceLanguage: index % 2 === 0 ? "vi" : "en",
          saveTranscriptHistory: true,
          preferences: { theme: index % 2 === 0 ? "light" : "dark" },
        }),
      );
    if (settings.length) await settingRepository.save(settings);

    const defaultTargetRepository = AppDataSource.getRepository(
      UserDefaultTargetLanguage,
    );
    const existingDefaults = await defaultTargetRepository.find({
      where: {
        userId: In(userIds),
        languageCode: In(["en", "vi", "ja"]),
      },
    });
    const defaultKeys = new Set(
      existingDefaults.map((item) => `${item.userId}:${item.languageCode}`),
    );
    const defaultTargets = users.flatMap((user, index) => {
      const codes = sourceCodes[index % sourceCodes.length] === "en"
        ? ["vi", "ja"]
        : sourceCodes[index % sourceCodes.length] === "vi"
          ? ["en", "ja"]
          : ["en", "vi"];
      return codes
        .filter((code) => !defaultKeys.has(`${user.id}:${code}`))
        .map((languageCode) =>
          defaultTargetRepository.create({
            userId: user.id,
            languageCode,
            user,
            language: requireLanguage(languageCode),
          }),
        );
    });
    if (defaultTargets.length) await defaultTargetRepository.save(defaultTargets);

    const sessionRepository = AppDataSource.getRepository(SubtitleSession);
    const plannedSessions = users.flatMap((user, userIndex) =>
      Array.from({ length: SESSIONS_PER_USER }, (_, sessionIndex) => ({
        user,
        userIndex,
        sessionIndex,
        title: conversationSamples[sessionIndex].title,
      })),
    );
    const existingSessions = await sessionRepository.find({
      where: { userId: In(userIds) },
    });
    const sessionsByKey = new Map(
      existingSessions.map((session) => [
        `${session.userId}:${session.title}`,
        session,
      ]),
    );
    const sessionStatuses = [
      SubtitleSessionStatus.COMPLETED,
      SubtitleSessionStatus.ACTIVE,
      SubtitleSessionStatus.PAUSED,
      SubtitleSessionStatus.FAILED,
      SubtitleSessionStatus.CREATED,
    ];
    const newSessions: SubtitleSession[] = [];
    const renamedSessions: SubtitleSession[] = [];

    for (const planned of plannedSessions) {
      const key = `${planned.user.id}:${planned.title}`;
      if (sessionsByKey.has(key)) continue;
      const legacyTitle =
        `Demo session ${String(planned.userIndex + 1).padStart(2, "0")}-` +
        `${planned.sessionIndex + 1}: ${legacyTopicTitles[planned.sessionIndex]}`;
      const legacySession = sessionsByKey.get(
        `${planned.user.id}:${legacyTitle}`,
      );
      if (legacySession) {
        legacySession.title = planned.title;
        sessionsByKey.set(key, legacySession);
        renamedSessions.push(legacySession);
        continue;
      }
      const status =
        sessionStatuses[(planned.userIndex + planned.sessionIndex) % sessionStatuses.length];
      const startedAt = new Date(
        Date.now() - (planned.userIndex * 3 + planned.sessionIndex + 1) * DAY_MS,
      );
      const endedAt =
        status === SubtitleSessionStatus.COMPLETED ||
        status === SubtitleSessionStatus.FAILED
          ? new Date(startedAt.getTime() + 8 * 60 * 1000)
          : null;
      const sourceLanguageCode =
        sourceCodes[(planned.userIndex + planned.sessionIndex) % sourceCodes.length];
      const session = sessionRepository.create({
        userId: planned.user.id,
        user: planned.user,
        title: planned.title,
        sourceLanguageCode,
        sourceLanguage: requireLanguage(sourceLanguageCode),
        status,
        autoDetectSourceLanguage: planned.sessionIndex % 2 === 0,
        startedAt:
          status === SubtitleSessionStatus.CREATED ? null : startedAt,
        endedAt,
      });
      newSessions.push(session);
      sessionsByKey.set(key, session);
    }
    if (newSessions.length || renamedSessions.length) {
      await sessionRepository.save([...newSessions, ...renamedSessions]);
    }

    const sessions = plannedSessions.map((planned) => {
      const session = sessionsByKey.get(`${planned.user.id}:${planned.title}`);
      if (!session) throw new Error(`Failed to create session: ${planned.title}`);
      return { ...planned, session };
    });
    const sessionIds = sessions.map(({ session }) => session.id);
    const sessionById = new Map(
      sessions.map(({ session, sessionIndex }) => [
        session.id,
        { session, sessionIndex },
      ]),
    );

    const targetRepository = AppDataSource.getRepository(SessionTargetLanguage);
    const existingTargets = await targetRepository.find({
      where: {
        sessionId: In(sessionIds),
        languageCode: In(["en", "vi", "ja"]),
      },
    });
    const targetKeys = new Set(
      existingTargets.map((item) => `${item.sessionId}:${item.languageCode}`),
    );
    const targets = sessions.flatMap(({ session }) => {
      const source = session.sourceLanguageCode ?? "en";
      const codes = source === "en" ? ["vi", "ja"] : source === "vi" ? ["en", "ja"] : ["en", "vi"];
      return codes
        .filter((code) => !targetKeys.has(`${session.id}:${code}`))
        .map((languageCode) =>
          targetRepository.create({
            sessionId: session.id,
            languageCode,
            session,
            language: requireLanguage(languageCode),
          }),
        );
    });
    if (targets.length) await targetRepository.save(targets);

    const segmentRepository = AppDataSource.getRepository(TranscriptSegment);
    const existingSegments = await segmentRepository.find({
      where: { sessionId: In(sessionIds) },
    });
    const segmentKeys = new Set(
      existingSegments.map(
        (segment) => `${segment.sessionId}:${segment.sequenceNumber}`,
      ),
    );
    const newSegments: TranscriptSegment[] = [];
    const updatedSegments: TranscriptSegment[] = [];
    const existingSegmentsByKey = new Map(
      existingSegments.map((segment) => [
        `${segment.sessionId}:${segment.sequenceNumber}`,
        segment,
      ]),
    );

    for (const { session, sessionIndex } of sessions) {
      if (session.status === SubtitleSessionStatus.CREATED) continue;
      const sourceCode = demoLanguageCode(session.sourceLanguageCode);
      const lines = conversationSamples[sessionIndex].lines;
      for (let index = 0; index < lines.length; index++) {
        const key = `${session.id}:${index + 1}`;
        const line = lines[index];
        if (segmentKeys.has(key)) {
          const existingSegment = existingSegmentsByKey.get(key);
          if (existingSegment && existingSegment.text !== line[sourceCode]) {
            existingSegment.text = line[sourceCode];
            existingSegment.startMs = index * 5000;
            existingSegment.endMs = index * 5000 + 4200;
            existingSegment.confidence = 0.91 + (index % 8) / 100;
            existingSegment.speakerLabel = "Speaker 1";
            updatedSegments.push(existingSegment);
          }
          continue;
        }
        newSegments.push(
          segmentRepository.create({
            sessionId: session.id,
            session,
            sequenceNumber: index + 1,
            text: line[sourceCode],
            startMs: index * 5000,
            endMs: index * 5000 + 4200,
            confidence: 0.91 + (index % 8) / 100,
            speakerLabel: "Speaker 1",
          }),
        );
        segmentKeys.add(key);
      }
    }
    if (newSegments.length || updatedSegments.length) {
      await segmentRepository.save([...newSegments, ...updatedSegments]);
    }

    const allSegments = existingSegments.concat(newSegments);
    const segmentIds = allSegments.map((segment) => segment.id);
    const translationRepository = AppDataSource.getRepository(SegmentTranslation);
    const existingTranslations = segmentIds.length
      ? await translationRepository.find({
          where: { segmentId: In(segmentIds) },
        })
      : [];
    const translationKeys = new Set(
      existingTranslations.map(
        (translation) =>
          `${translation.segmentId}:${translation.targetLanguageCode}`,
      ),
    );
    const newTranslations = allSegments.flatMap((segment) => {
      const plannedSession = sessionById.get(segment.sessionId);
      if (!plannedSession) return [];
      const { session, sessionIndex } = plannedSession;
      const targetsForSession = targetLanguageCodes(
        demoLanguageCode(session.sourceLanguageCode),
      );
      const line =
        conversationSamples[sessionIndex].lines[segment.sequenceNumber - 1];
      return targetsForSession
        .filter(
          (code) =>
            !translationKeys.has(`${segment.id}:${code}`),
        )
        .map((targetLanguageCode) =>
          translationRepository.create({
            segmentId: segment.id,
            segment,
            targetLanguageCode,
            targetLanguage: requireLanguage(targetLanguageCode),
            translatedText: line[targetLanguageCode],
            modelName: "demo-translation",
          }),
        );
    });
    if (newTranslations.length) await translationRepository.save(newTranslations);

    const segmentById = new Map(allSegments.map((segment) => [segment.id, segment]));
    const updatedTranslations = existingTranslations.filter((translation) => {
      const segment = segmentById.get(translation.segmentId);
      if (!segment) return false;
      const plannedSession = sessionById.get(segment.sessionId);
      if (!plannedSession) return false;
      const targetsForSession = targetLanguageCodes(
        demoLanguageCode(plannedSession.session.sourceLanguageCode),
      );
      if (
        translation.targetLanguageCode !== "en" &&
        translation.targetLanguageCode !== "vi" &&
        translation.targetLanguageCode !== "ja"
      ) {
        return false;
      }
      const targetLanguageCode = demoLanguageCode(
        translation.targetLanguageCode,
      );
      if (!targetsForSession.includes(targetLanguageCode)) {
        return false;
      }
      const line =
        conversationSamples[plannedSession.sessionIndex].lines[
          segment.sequenceNumber - 1
        ];
      const expectedText =
        line[targetLanguageCode];
      if (translation.translatedText === expectedText) return false;
      translation.translatedText = expectedText;
      translation.modelName = "demo-translation";
      return true;
    });
    if (updatedTranslations.length) {
      await translationRepository.save(updatedTranslations);
    }

    const metricRepository = AppDataSource.getRepository(SessionMetric);
    const existingMetrics = await metricRepository.find({
      where: { sessionId: In(sessionIds) },
    });
    const metricKeys = new Set(
      existingMetrics.map((metric) => `${metric.sessionId}:${metric.metricName}`),
    );
    const newMetrics = sessions.flatMap(({ session, sessionIndex }) => {
      const values = [
        { metricName: "average_confidence", metricValue: 0.94, unit: "score" },
        { metricName: "duration_seconds", metricValue: 480, unit: "seconds" },
        {
          metricName: "segment_count",
          metricValue:
            session.status === SubtitleSessionStatus.CREATED
              ? 0
              : conversationSamples[sessionIndex].lines.length,
          unit: "segments",
        },
      ];
      return values
        .filter((value) => !metricKeys.has(`${session.id}:${value.metricName}`))
        .map((value) =>
          metricRepository.create({
            sessionId: session.id,
            session,
            ...value,
            metadata: { generatedBy: "demo-seed" },
          }),
        );
    });
    if (newMetrics.length) await metricRepository.save(newMetrics);

    const exportRepository = AppDataSource.getRepository(ExportJob);
    const existingExports = await exportRepository.find({
      where: { sessionId: In(sessionIds) },
    });
    const exportKeys = new Set(
      existingExports.map((job) => `${job.sessionId}:${job.format}`),
    );
    const newExports = sessions
      .filter(({ session }) => session.status === SubtitleSessionStatus.COMPLETED)
      .filter(({ session }) => !exportKeys.has(`${session.id}:${SubtitleExportFormat.SRT}`))
      .map(({ session, user }) =>
        exportRepository.create({
          sessionId: session.id,
          session,
          userId: user.id,
          user,
          format: SubtitleExportFormat.SRT,
          languageCode: session.sourceLanguageCode ?? "en",
          status: ExportJobStatus.PENDING,
          filePath: null,
          errorMessage: null,
        }),
      );
    if (newExports.length) await exportRepository.save(newExports);

    const mediaRepository = AppDataSource.getRepository(MediaFile);
    const plannedMedia = users.flatMap((user, index) => [
      {
        user,
        index,
        kind: "audio" as const,
        name: `demo-audio-${String(index + 1).padStart(2, "0")}.m4a`,
        mimeType: "audio/mp4",
        extension: ".m4a",
      },
      {
        user,
        index,
        kind: "video" as const,
        name: `demo-video-${String(index + 1).padStart(2, "0")}.mp4`,
        mimeType: "video/mp4",
        extension: ".mp4",
      },
    ]);
    const existingMedia = await mediaRepository.find({
      where: { originalFileName: In(plannedMedia.map((item) => item.name)) },
    });
    const mediaByName = new Map(
      existingMedia.map((file) => [file.originalFileName, file]),
    );
    const newMedia = plannedMedia
      .filter((item) => !mediaByName.has(item.name))
      .map((item) => {
        const file = mediaRepository.create({
          ownerUserId: item.user.id,
          owner: item.user,
          mediaKind: item.kind,
          originalFileName: item.name,
          storageKey: `demo/${item.kind}/${item.name}`,
          mimeType: item.mimeType,
          fileExtension: item.extension,
          fileSizeBytes: String((item.index + 1) * 1024 * 1024),
          durationMs: String((item.index + 1) * 60_000),
          checksumSha256: null,
          metadata: { generatedBy: "demo-seed", metadataOnly: true },
        });
        mediaByName.set(item.name, file);
        return file;
      });
    if (newMedia.length) await mediaRepository.save(newMedia);

    const audioRepository = AppDataSource.getRepository(AudioJob);
    const videoRepository = AppDataSource.getRepository(VideoJob);
    const audioFiles = plannedMedia.filter((item) => item.kind === "audio");
    const videoFiles = plannedMedia.filter((item) => item.kind === "video");
    const allMediaIds = plannedMedia.map((item) => {
      const file = mediaByName.get(item.name);
      if (!file) throw new Error(`Failed to create media record ${item.name}`);
      return file.id;
    });
    const existingAudio = await audioRepository.find({
      where: { mediaFileId: In(allMediaIds) },
    });
    const existingVideo = await videoRepository.find({
      where: { mediaFileId: In(allMediaIds) },
    });
    const audioFileIds = new Set(existingAudio.map((job) => job.mediaFileId));
    const videoFileIds = new Set(existingVideo.map((job) => job.mediaFileId));
    const statusCycle = [
      MediaJobStatus.QUEUED,
      MediaJobStatus.PROCESSING,
      MediaJobStatus.FAILED,
    ];

    const newAudioJobs = audioFiles
      .filter((item) => !audioFileIds.has(mediaByName.get(item.name)!.id))
      .map((item) => {
        const session = sessions[item.index * SESSIONS_PER_USER].session;
        const status = statusCycle[item.index % statusCycle.length];
        return audioRepository.create({
          userId: item.user.id,
          user: item.user,
          mediaFileId: mediaByName.get(item.name)!.id,
          mediaFile: mediaByName.get(item.name)!,
          subtitleSessionId: session.id,
          session,
          status,
          sourceLanguageCode: session.sourceLanguageCode,
          sourceLanguage: session.sourceLanguageCode
            ? requireLanguage(session.sourceLanguageCode)
            : null,
          autoDetectSourceLanguage: false,
          targetLanguageCodes: targetLanguageCodes(
            demoLanguageCode(session.sourceLanguageCode),
          ),
          progressPercent:
            status === MediaJobStatus.PROCESSING ? 48 : 0,
          retryCount: status === MediaJobStatus.FAILED ? 1 : 0,
          errorCode: status === MediaJobStatus.FAILED ? "DEMO_FAILURE" : null,
          errorMessage:
            status === MediaJobStatus.FAILED
              ? "Sample failed job for demonstrating error states."
              : null,
          startedAt:
            status === MediaJobStatus.QUEUED ? null : new Date(),
          completedAt:
            status === MediaJobStatus.FAILED ? new Date() : null,
        });
      });
    if (newAudioJobs.length) await audioRepository.save(newAudioJobs);

    const newVideoJobs = videoFiles
      .filter((item) => !videoFileIds.has(mediaByName.get(item.name)!.id))
      .map((item) => {
        const session = sessions[item.index * SESSIONS_PER_USER + 1].session;
        const status = statusCycle[(item.index + 1) % statusCycle.length];
        return videoRepository.create({
          userId: item.user.id,
          user: item.user,
          mediaFileId: mediaByName.get(item.name)!.id,
          mediaFile: mediaByName.get(item.name)!,
          subtitleSessionId: session.id,
          session,
          status,
          sourceLanguageCode: session.sourceLanguageCode,
          sourceLanguage: session.sourceLanguageCode
            ? requireLanguage(session.sourceLanguageCode)
            : null,
          autoDetectSourceLanguage: false,
          targetLanguageCodes: targetLanguageCodes(
            demoLanguageCode(session.sourceLanguageCode),
          ),
          progressPercent:
            status === MediaJobStatus.PROCESSING ? 62 : 0,
          retryCount: status === MediaJobStatus.FAILED ? 1 : 0,
          renderStatus:
            status === MediaJobStatus.FAILED
              ? MediaJobStatus.FAILED
              : MediaJobStatus.QUEUED,
          outputFileId: null,
          outputFile: null,
          errorCode: status === MediaJobStatus.FAILED ? "DEMO_FAILURE" : null,
          errorMessage:
            status === MediaJobStatus.FAILED
              ? "Sample failed job for demonstrating error states."
              : null,
          startedAt:
            status === MediaJobStatus.QUEUED ? null : new Date(),
          completedAt:
            status === MediaJobStatus.FAILED ? new Date() : null,
        });
      });
    if (newVideoJobs.length) await videoRepository.save(newVideoJobs);

    const vocabularyRepository = AppDataSource.getRepository(VocabularyEntry);
    const existingVocabulary = await vocabularyRepository.find({
      where: { userId: In(userIds) },
    });
    const vocabularyKeys = new Set(
      existingVocabulary.map(
        (entry) =>
          `${entry.userId}:${entry.term}:${entry.sourceLanguageCode}:${entry.targetLanguageCode}`,
      ),
    );
    const newVocabulary = users.flatMap((user, userIndex) => {
      const sourceLanguageCode = "en";
      const targetLanguageCode = "vi";
      const session = sessions[userIndex * SESSIONS_PER_USER].session;
      const segment = allSegments.find(
        (item) => item.sessionId === session.id,
      );
      return vocabularySamples
        .filter(
          (sample) =>
            !vocabularyKeys.has(
              `${user.id}:${sample.term}:${sourceLanguageCode}:${targetLanguageCode}`,
            ),
        )
        .map((sample, sampleIndex) =>
          vocabularyRepository.create({
            userId: user.id,
            user,
            term: sample.term,
            sourceLanguageCode,
            sourceLanguage: requireLanguage(sourceLanguageCode),
            targetLanguageCode,
            targetLanguage: requireLanguage(targetLanguageCode),
            sourceContext: segment?.text ?? null,
            translation: sample.translation,
            definition: sample.definition,
            partOfSpeech: sample.partOfSpeech,
            pronunciation: null,
            exampleSentence: sample.example,
            collocations: [],
            relatedWords: [],
            sessionId: session.id,
            session,
            segmentId: segment?.id ?? null,
            segment: segment ?? null,
            notes: "Sample vocabulary entry",
            isMastered: sampleIndex === 0 && userIndex % 2 === 0,
          }),
        );
    });
    if (newVocabulary.length) await vocabularyRepository.save(newVocabulary);

    console.log("Demo data seed complete.");
    console.log(
      `Accounts: ${users.length} total, ${createdUserCount} created; ` +
        `new accounts use password ${DEMO_PASSWORD}. Sessions: ${sessions.length}; ` +
        `segments: ${allSegments.length}; translations: ${existingTranslations.length + newTranslations.length}; ` +
        `audio/video jobs: ${newAudioJobs.length + existingAudio.length}/${newVideoJobs.length + existingVideo.length}; ` +
        `vocabulary: ${existingVocabulary.length + newVocabulary.length}.`,
    );
    console.log("Media rows are metadata-only; no audio/video files were created.");
  } finally {
    await AppDataSource.destroy();
  }
}

seedDemoData().catch((error: unknown) => {
  console.error("Demo data seed failed:", error);
  process.exitCode = 1;
});
