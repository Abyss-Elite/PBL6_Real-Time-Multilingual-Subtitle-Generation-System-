import { createHash, randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, unlink } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { Router, type Request, type Response } from "express";
import { AppDataSource } from "../../config/data-source";
import { authenticate, type AuthenticatedRequest } from "../../middleware/auth.middleware";
import { MediaFile } from "../../entities/media-file.entity";
import { VideoJob } from "../../entities/video-job.entity";
import { AudioJob, MediaJobStatus } from "../../entities/audio-job.entity";
import { SubtitleSession, SubtitleSessionStatus } from "../../entities/subtitle-session.entity";
import { SessionTargetLanguage } from "../../entities/session-target-language.entity";
import { Language } from "../../entities/language.entity";
import { getPcmWavDurationMs, normalizeToPcmWav } from "../../service/audio-normalizer.service";

const router = Router();
const maxBytes = Number(process.env.MEDIA_MAX_UPLOAD_BYTES || 50 * 1024 * 1024);
const storageRoot = path.resolve(process.env.MEDIA_STORAGE_DIR || "uploads");
const types = new Map([[".mp4", "video/mp4"], [".mov", "video/quicktime"], [".mkv", "video/x-matroska"], [".webm", "video/webm"]]);

function fail(res: Response, status: number, message: string) { return res.status(status).json({ success: false, message }); }
function raw(req: Request, res: Response, next: (error?: unknown) => void) { require("express").raw({ type: "*/*", limit: maxBytes })(req, res, next); }
function readable(buffer: Buffer) { return require("node:stream").Readable.from(buffer) as NodeJS.ReadableStream; }

router.post("/", authenticate, (req, res, next) => {
  const mime = String(req.headers["content-type"] || "").split(";")[0].toLowerCase();
  if (![...types.values()].includes(mime)) return fail(res, 415, "Supported video MIME types are MP4, MOV, MKV and WebM.");
  raw(req, res, next);
}, async (req, res) => {
  try {
    const body = req.body;
    if (!Buffer.isBuffer(body) || !body.length) return fail(res, 400, "Video file is empty.");
    if (body.length > maxBytes) return fail(res, 413, "Video exceeds the configured upload size limit.");
    if (!process.env.BE1_AUDIO_FILE_URL) return fail(res, 503, "Audio processing is not configured. Set BE1_AUDIO_FILE_URL before uploading.");
    let filename = String(req.header("x-file-name") || "video");
    try { filename = decodeURIComponent(filename); } catch { /* keep the raw name */ }
    filename = path.basename(filename).slice(0, 512);
    const extension = path.extname(filename).toLowerCase();
    const mime = String(req.headers["content-type"] || "").split(";")[0].toLowerCase();
    if (!types.has(extension) || types.get(extension) !== mime) return fail(res, 415, "Video extension and MIME type do not match.");
    const autoDetect = req.header("x-auto-detect") !== "false";
    const sourceCode = autoDetect ? null : req.header("x-source-language")?.toLowerCase() || null;
    const targets = [...new Set(String(req.header("x-target-languages") || "").split(",").map((code) => code.trim().toLowerCase()).filter(Boolean))];
    if (!targets.length || targets.length > 20 || (!autoDetect && !sourceCode) || targets.includes(sourceCode || "")) return fail(res, 400, "Choose a valid source and one to twenty different target languages.");
    const durationMs = Number(req.header("x-duration-ms"));
    if (!Number.isFinite(durationMs) || durationMs <= 0 || durationMs > 7_200_000) return fail(res, 400, "Video duration must be between 1 ms and 2 hours.");
    const codes = [...targets, ...(sourceCode ? [sourceCode] : [])];
    const supported = await AppDataSource.getRepository(Language).findBy(codes.map((code) => ({ code })));
    if (supported.length !== codes.length || supported.some((language) => !language.isActive)) return fail(res, 400, "One or more selected languages are unsupported.");

    let wav: Buffer;
    try { wav = await normalizeToPcmWav(body, extension); }
    catch (error) { const message = error instanceof Error ? error.message : "Could not extract audio from video."; return fail(res, message.startsWith("FFmpeg is not installed") ? 503 : 422, message); }
    const audioDurationMs = getPcmWavDurationMs(wav);
    if (audioDurationMs > 7_200_000) return fail(res, 413, "Extracted audio exceeds the 2 hour limit.");

    await mkdir(storageRoot, { recursive: true });
    const storageKey = path.join(storageRoot, `${randomUUID()}${extension}`);
    await pipeline(readable(body), createWriteStream(storageKey, { flags: "wx" }));
    const checksum = createHash("sha256").update(body).digest("hex");
    const userId = (req as AuthenticatedRequest).user!.id;
    let created: { job: VideoJob; session: SubtitleSession } | null = null;
    try {
      created = await AppDataSource.transaction(async (manager) => {
        const mediaFile = await manager.getRepository(MediaFile).save(manager.create(MediaFile, { ownerUserId: userId, mediaKind: "video", originalFileName: filename, storageKey, mimeType: mime, fileExtension: extension.slice(1), fileSizeBytes: String(body.length), durationMs: String(Math.round(durationMs)), checksumSha256: checksum, metadata: { extractedAudio: "pcm_s16le/16000/mono", extractedAudioDurationMs: audioDurationMs } }));
        const session = await manager.getRepository(SubtitleSession).save(manager.create(SubtitleSession, { userId, sourceLanguageCode: sourceCode, autoDetectSourceLanguage: autoDetect, title: filename, status: SubtitleSessionStatus.ACTIVE, startedAt: new Date() }));
        await manager.getRepository(SessionTargetLanguage).save(targets.map((languageCode) => manager.create(SessionTargetLanguage, { sessionId: session.id, languageCode })));
        const job = await manager.getRepository(VideoJob).save(manager.create(VideoJob, { userId, mediaFileId: mediaFile.id, subtitleSessionId: session.id, sourceLanguageCode: sourceCode, autoDetectSourceLanguage: autoDetect, targetLanguageCodes: targets, status: MediaJobStatus.PROCESSING, renderStatus: MediaJobStatus.QUEUED, startedAt: new Date() }));
        return { job, session };
      });

      const response = await fetch(process.env.BE1_AUDIO_FILE_URL!, {
        method: "POST",
        headers: { "content-type": "audio/wav", "x-audio-codec": "pcm_s16le", "x-audio-sample-rate": "16000", "x-audio-channels": "1", "x-audio-container": "wav", "x-media-kind": "video", "x-video-job-id": created.job.id, "x-session-id": created.session.id, "x-source-language": sourceCode || "auto", "x-target-languages": targets.join(","), "x-callback-url": `${process.env.BE2_PUBLIC_URL || "http://localhost:4000"}/api/internal/sessions/${created.session.id}/complete`, "x-failure-callback-url": `${process.env.BE2_PUBLIC_URL || "http://localhost:4000"}/api/internal/video-jobs/${created.job.id}/failed`, "x-progress-callback-url": `${process.env.BE2_PUBLIC_URL || "http://localhost:4000"}/api/internal/video-jobs/${created.job.id}/progress` },
        body: new Uint8Array(wav), signal: AbortSignal.timeout(Number(process.env.BE1_REQUEST_TIMEOUT_MS || 30000)),
      });
      if (!response.ok) throw new Error(`BE1 rejected extracted audio (${response.status}).`);
      return res.status(201).json({ success: true, data: { id: created.job.id, status: created.job.status, progressPercent: created.job.progressPercent, sessionId: created.session.id, fileName: filename, durationMs: Math.round(durationMs), sourceLanguageCode: sourceCode, targetLanguageCodes: targets } });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Video job dispatch failed.";
      if (created) {
        await AppDataSource.getRepository(VideoJob).update({ id: created.job.id }, { status: MediaJobStatus.FAILED, errorCode: "be1_dispatch_failed", errorMessage: message, completedAt: new Date() });
        await AppDataSource.getRepository(SubtitleSession).update({ id: created.session.id }, { status: SubtitleSessionStatus.FAILED, endedAt: new Date() });
      } else {
        await unlink(storageKey).catch(() => undefined);
      }
      return fail(res, 502, message);
    }
  } catch (error) {
    console.error("Video job upload failed:", error);
    return fail(res, 500, "Could not create video job.");
  }
});

router.get("/:id", authenticate, async (req, res) => {
  const job = await AppDataSource.getRepository(VideoJob).findOne({ where: { id: String(req.params.id), userId: (req as AuthenticatedRequest).user!.id }, relations: { mediaFile: true } });
  if (!job) return fail(res, 404, "Video job not found.");
  return res.json({ success: true, data: { ...job, fileName: job.mediaFile.originalFileName, durationMs: job.mediaFile.durationMs } });
});

router.get("/:id/result", authenticate, async (req, res) => {
  const job = await AppDataSource.getRepository(VideoJob).findOne({ where: { id: String(req.params.id), userId: (req as AuthenticatedRequest).user!.id } });
  if (!job) return fail(res, 404, "Video job not found.");
  if (!job.subtitleSessionId) return fail(res, 409, "Video job has no transcript session yet.");
  const session = await AppDataSource.getRepository(SubtitleSession).findOne({ where: { id: job.subtitleSessionId }, relations: { segments: { translations: true }, sourceLanguage: true } });
  return res.json({ success: true, data: { job, session } });
});

export default router;
