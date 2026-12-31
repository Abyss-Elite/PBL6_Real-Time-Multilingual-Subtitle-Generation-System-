import { In } from "typeorm";
import { AppDataSource } from "../config/data-source";
import { AudioJob } from "../entities/audio-job.entity";
import { VideoJob } from "../entities/video-job.entity";
import { SubtitleSession } from "../entities/subtitle-session.entity";
import { TranscriptSegment } from "../entities/transcript-segment.entity";
import { SegmentTranslation } from "../entities/segment-translation.entity";

const sessionRepository =
  AppDataSource.getRepository(SubtitleSession);

const segmentRepository =
  AppDataSource.getRepository(TranscriptSegment);

const translationRepository =
  AppDataSource.getRepository(SegmentTranslation);

async function getSessionMedia(userId: string, sessionIds: string[]) {
  if (sessionIds.length === 0) return new Map<string, {
    kind: "audio" | "video";
    jobId: string;
    fileName: string;
    mimeType: string;
    durationMs: string | null;
  }>();

  const [audioJobs, videoJobs] = await Promise.all([
    AppDataSource.getRepository(AudioJob).find({
      where: { userId, subtitleSessionId: In(sessionIds) },
      relations: { mediaFile: true },
    }),
    AppDataSource.getRepository(VideoJob).find({
      where: { userId, subtitleSessionId: In(sessionIds) },
      relations: { mediaFile: true },
    }),
  ]);
  const mediaBySessionId = new Map<string, {
    kind: "audio" | "video";
    jobId: string;
    fileName: string;
    mimeType: string;
    durationMs: string | null;
  }>();

  for (const job of audioJobs) {
    if (!job.subtitleSessionId || !job.mediaFile) continue;
    mediaBySessionId.set(job.subtitleSessionId, {
      kind: "audio",
      jobId: job.id,
      fileName: job.mediaFile.originalFileName,
      mimeType: job.mediaFile.mimeType,
      durationMs: job.mediaFile.durationMs,
    });
  }
  for (const job of videoJobs) {
    if (!job.subtitleSessionId || !job.mediaFile) continue;
    mediaBySessionId.set(job.subtitleSessionId, {
      kind: "video",
      jobId: job.id,
      fileName: job.mediaFile.originalFileName,
      mimeType: job.mediaFile.mimeType,
      durationMs: job.mediaFile.durationMs,
    });
  }

  return mediaBySessionId;
}

export async function getTranscriptHistory(
  userId: string,
) {
  const sessions = await sessionRepository.find({
    where: {
      userId,
    },
    relations: {
      sourceLanguage: true,
      targetLanguages: {
        language: true,
      },
    },
    order: {
      createdAt: "DESC",
    },
  });
  const mediaBySessionId = await getSessionMedia(
    userId,
    sessions.map((session) => session.id),
  );

  return Promise.all(
    sessions.map(async (session) => {
      const segmentCount =
        await segmentRepository.count({
          where: {
            sessionId: session.id,
          },
        });

      const duration =
        session.startedAt && session.endedAt
          ? Math.max(
              0,
              Math.round(
                (new Date(session.endedAt).getTime() -
                  new Date(session.startedAt).getTime()) /
                  1000,
              ),
            )
          : null;

      return {
        id: session.id,
        title: session.title,
        status: session.status,

        sourceLanguage: session.sourceLanguage
          ? {
              code: session.sourceLanguage.code,
              name: session.sourceLanguage.name,
              nativeName: session.sourceLanguage.nativeName,
            }
          : null,

        targetLanguages: session.targetLanguages.map(
          (target) => ({
            code: target.language.code,
            name: target.language.name,
            nativeName: target.language.nativeName,
          }),
        ),

        startedAt: session.startedAt,
        endedAt: session.endedAt,
        createdAt: session.createdAt,

        durationSeconds: duration,
        segmentCount,
        media: mediaBySessionId.get(session.id) ?? null,
      };
    }),
  );
}

export async function getTranscriptHistoryDetail(
  userId: string,
  sessionId: string,
) {
  const session = await sessionRepository.findOne({
    where: {
      id: sessionId,
      userId,
    },
    relations: {
      sourceLanguage: true,
      targetLanguages: {
        language: true,
      },
    },
  });

  if (!session) {
    throw new Error("SESSION_NOT_FOUND");
  }
  const mediaBySessionId = await getSessionMedia(userId, [session.id]);

  const segments = await segmentRepository.find({
    where: {
      sessionId,
    },
    order: {
      sequenceNumber: "ASC",
    },
  });

  const segmentIds = segments.map(
    (segment) => segment.id,
  );

  const translations =
    segmentIds.length > 0
      ? await translationRepository
          .createQueryBuilder("translation")
          .leftJoinAndSelect(
            "translation.targetLanguage",
            "language",
          )
          .where(
            "translation.segmentId IN (:...segmentIds)",
            { segmentIds },
          )
          .getMany()
      : [];

  const translationsBySegment = new Map<
    string,
    typeof translations
  >();

  for (const translation of translations) {
    const current =
      translationsBySegment.get(
        translation.segmentId,
      ) || [];

    current.push(translation);

    translationsBySegment.set(
      translation.segmentId,
      current,
    );
  }

  return {
    id: session.id,
    title: session.title,
    status: session.status,

    sourceLanguage: session.sourceLanguage
      ? {
          code: session.sourceLanguage.code,
          name: session.sourceLanguage.name,
          nativeName: session.sourceLanguage.nativeName,
        }
      : null,

    targetLanguages: session.targetLanguages.map(
      (target) => ({
        code: target.language.code,
        name: target.language.name,
        nativeName: target.language.nativeName,
      }),
    ),

    startedAt: session.startedAt,
    endedAt: session.endedAt,
    createdAt: session.createdAt,
    media: mediaBySessionId.get(session.id) ?? null,

    segments: segments.map((segment) => ({
      id: segment.id,
      sequenceNumber: segment.sequenceNumber,
      text: segment.text,
      startMs: segment.startMs,
      endMs: segment.endMs,
      confidence: segment.confidence,

      translations: (
        translationsBySegment.get(segment.id) || []
      ).map((translation) => ({
        id: translation.id,
        languageCode:
          translation.targetLanguageCode,
        languageName:
          translation.targetLanguage?.name ||
          translation.targetLanguageCode,
        text: translation.translatedText,
        modelName: translation.modelName,
      })),
    })),
  };
}

export async function deleteTranscriptHistory(
  userId: string,
  sessionId: string,
) {
  const session = await sessionRepository.findOne({
    where: {
      id: sessionId,
      userId,
    },
  });

  if (!session) {
    throw new Error("SESSION_NOT_FOUND");
  }

  await sessionRepository.remove(session);
}

export async function updateTranscriptHistory(
  userId: string,
  sessionId: string,
  title: string,
) {
  const session = await sessionRepository.findOne({ where: { id: sessionId, userId } });
  if (!session) throw new Error("SESSION_NOT_FOUND");
  session.title = title;
  return sessionRepository.save(session);
}
