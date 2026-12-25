import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, unlink } from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { Router, type Request, type Response } from "express";
import { AppDataSource } from "../../config/data-source";
import { authenticate, type AuthenticatedRequest } from "../../middleware/auth.middleware";
import { AudioJob, MediaJobStatus } from "../../entities/audio-job.entity";
import { MediaFile } from "../../entities/media-file.entity";
import { SubtitleSession, SubtitleSessionStatus } from "../../entities/subtitle-session.entity";
import { Language } from "../../entities/language.entity";
import { SessionTargetLanguage } from "../../entities/session-target-language.entity";
import { getPcmWavDurationMs, normalizeToPcmWav } from "../../service/audio-normalizer.service";
import { cancelPcmChunkDispatch, dispatchStoredPcmJob, isPcmChunkDispatchConfigured } from "../../service/be1-pcm-chunk-dispatch.service";

const router = Router();
const maxBytes = Number(process.env.MEDIA_MAX_UPLOAD_BYTES || 50 * 1024 * 1024);
const storageRoot = path.resolve(process.env.MEDIA_STORAGE_DIR || "uploads");
const supported = new Map([[".wav", "audio/wav"], [".mp3", "audio/mpeg"], [".m4a", "audio/mp4"], [".flac", "audio/flac"]]);

function fail(res: Response, status: number, message: string) {
  res.status(status).json({ success: false, message });
}

function asUser(req: Request): AuthenticatedRequest {
  return req as AuthenticatedRequest;
}

router.post("/", authenticate, (req, res, next) => {
  const contentType = normalizeAudioMime(String(req.headers["content-type"] || "").split(";")[0].toLowerCase());
  if (!supportedHasMime(contentType)) return fail(res, 415, "Unsupported audio MIME type.");
  expressRaw(req, res, next);
}, async (req, res) => {
  try {
    const body = req.body;
    if (!Buffer.isBuffer(body) || body.length === 0) return fail(res, 400, "Audio file is empty.");
    if (body.length > maxBytes) return fail(res, 413, `Audio file exceeds the ${Math.floor(maxBytes / 1024 / 1024)} MB limit.`);
    if (!isPcmChunkDispatchConfigured()) return fail(res, 503, "Configure BE1_AUDIO_CHUNK_URL or BE1_BASE_URL, plus BE1_INTERNAL_API_KEY, before uploading.");

    let filename = String(req.header("x-file-name") || "audio");
    try { filename = decodeURIComponent(filename); } catch { /* retain the plain filename */ }
    filename = filename.slice(0, 512);
    const extension = path.extname(filename).toLowerCase();
    const mimeType = normalizeAudioMime(String(req.headers["content-type"] || "").split(";")[0].toLowerCase());
    if (!supported.has(extension) || supported.get(extension) !== mimeType) return fail(res, 415, "Supported matching formats are WAV, MP3, M4A and FLAC.");

    const autoDetect = req.header("x-auto-detect") !== "false";
    const sourceCode = autoDetect ? null : req.header("x-source-language")?.toLowerCase() || null;
    const targets = [...new Set(String(req.header("x-target-languages") || "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean))];
    if (!targets.length || targets.length > 20 || targets.includes(sourceCode || "")) return fail(res, 400, "Choose one to twenty target languages different from the source.");
    if (!autoDetect && !sourceCode) return fail(res, 400, "Choose a source language or enable automatic detection.");
    if (!matchesAudioSignature(extension, body)) return fail(res, 415, "The uploaded content does not match its audio file extension.");

    let normalizedWav: Buffer;
    try {
      normalizedWav = await normalizeToPcmWav(body, extension);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Audio decoding failed.";
      return fail(res, message.startsWith("FFmpeg is not installed") ? 503 : 422, message);
    }
    const durationMs = getPcmWavDurationMs(normalizedWav);
    if (durationMs > 7_200_000) return fail(res, 413, "Decoded audio duration exceeds the 2 hour limit.");

    const codes = [...targets, ...(sourceCode ? [sourceCode] : [])];
    const languages = await AppDataSource.getRepository(Language).findBy(codes.map((code) => ({ code })));
    if (languages.length !== codes.length || languages.some((language) => !language.isActive)) return fail(res, 400, "One or more selected languages are unsupported.");

    await mkdir(storageRoot, { recursive: true });
    const storedName = `${randomUUID()}${extension}`;
    const storageKey = path.join(storageRoot, storedName);
    await pipeline(requireReadable(body), createWriteStream(storageKey, { flags: "wx" }));
    const checksum = createHash("sha256").update(body).digest("hex");
    const userId = asUser(req).user!.id;

    try {
      const created = await AppDataSource.transaction(async (manager) => {
        const media = await manager.getRepository(MediaFile).save(manager.create(MediaFile, {
          ownerUserId: userId, mediaKind: "audio", originalFileName: path.basename(filename), storageKey,
          mimeType, fileExtension: extension.slice(1), fileSizeBytes: String(body.length), durationMs: String(Math.round(durationMs)), checksumSha256: checksum, metadata: {},
        }));
        const session = await manager.getRepository(SubtitleSession).save(manager.create(SubtitleSession, {
          userId, sourceLanguageCode: sourceCode, autoDetectSourceLanguage: autoDetect, title: path.basename(filename), status: SubtitleSessionStatus.CREATED,
        }));
        const targetsToSave = targets.map((languageCode) => manager.create(SessionTargetLanguage, { sessionId: session.id, languageCode }));
        await manager.getRepository(SessionTargetLanguage).save(targetsToSave);
        const job = await manager.getRepository(AudioJob).save(manager.create(AudioJob, {
          userId, mediaFileId: media.id, subtitleSessionId: session.id, sourceLanguageCode: sourceCode,
          autoDetectSourceLanguage: autoDetect, targetLanguageCodes: targets, status: MediaJobStatus.QUEUED,
        }));
        return { job, session };
      });

      void dispatchStoredPcmJob({ jobId: created.job.id, sessionId: created.session.id, mediaKind: "audio", wav: normalizedWav, sourceLanguageCode: sourceCode, targetLanguageCodes: targets });
      return res.status(201).json({ success: true, data: { id: created.job.id, status: MediaJobStatus.QUEUED, progressPercent: 0, sessionId: created.session.id, sourceLanguageCode: sourceCode, targetLanguageCodes: targets, fileName: path.basename(filename), durationMs: Math.round(durationMs), mediaKind: "audio", createdAt: created.job.createdAt } });
    } catch (error) {
      await unlink(storageKey).catch(() => undefined);
      throw error;
    }
  } catch (error) {
    console.error("Audio job upload failed:", error);
    fail(res, 500, "Could not create audio job.");
  }
});

router.get("/:id", authenticate, async (req, res) => {
  const job = await AppDataSource.getRepository(AudioJob).findOne({ where: { id: String(req.params.id), userId: asUser(req).user!.id } });
  if (!job) return fail(res, 404, "Audio job not found.");
  const media = await AppDataSource.getRepository(MediaFile).findOneBy({ id: job.mediaFileId });
  return res.json({ success: true, data: { ...job, fileName: media?.originalFileName ?? "audio", durationMs: media?.durationMs ?? null } });
});

router.get("/:id/result", authenticate, async (req, res) => {
  const job = await AppDataSource.getRepository(AudioJob).findOne({ where: { id: String(req.params.id), userId: asUser(req).user!.id } });
  if (!job) return fail(res, 404, "Audio job not found.");
  if (!job.subtitleSessionId) return fail(res, 409, "Audio job has no transcript session yet.");
  const session = await AppDataSource.getRepository(SubtitleSession).findOne({ where: { id: job.subtitleSessionId }, relations: { segments: { translations: true }, sourceLanguage: true } });
  return res.json({ success: true, data: { job, session } });
});

router.get("/:id/audio", authenticate, async (req, res) => {
  const job = await AppDataSource.getRepository(AudioJob).findOne({ where: { id: String(req.params.id), userId: asUser(req).user!.id } });
  if (!job) return fail(res, 404, "Audio job not found.");
  const media = await AppDataSource.getRepository(MediaFile).findOneBy({ id: job.mediaFileId });
  if (!media || !path.resolve(media.storageKey).startsWith(`${storageRoot}${path.sep}`)) return fail(res, 404, "Audio file not found.");
  res.setHeader("content-type", media.mimeType);
  res.setHeader("content-disposition", `inline; filename*=UTF-8''${encodeURIComponent(media.originalFileName)}`);
  await pipeline(createReadStream(media.storageKey), res).catch(() => { if (!res.headersSent) fail(res, 404, "Audio file not found."); });
});

router.post("/:id/retry", authenticate, async (req, res) => {
  const repository = AppDataSource.getRepository(AudioJob);
  const job = await repository.findOne({ where: { id: String(req.params.id), userId: asUser(req).user!.id } });
  if (!job) return fail(res, 404, "Audio job not found.");
  if (job.status !== MediaJobStatus.FAILED) return fail(res, 409, "Only failed jobs can be retried.");
  const media = await AppDataSource.getRepository(MediaFile).findOneBy({ id: job.mediaFileId });
  if (!media) return fail(res, 404, "Audio file is unavailable.");
  if (!isPcmChunkDispatchConfigured()) return fail(res, 503, "BE1 audio chunk processing is not configured.");
  try {
    const bytes = await (await import("node:fs/promises")).readFile(media.storageKey);
    const wav = await normalizeToPcmWav(bytes, `.${media.fileExtension}`);
    const session = await AppDataSource.transaction(async (manager) => {
      const newSession = await manager.getRepository(SubtitleSession).save(manager.create(SubtitleSession, { userId: job.userId, sourceLanguageCode: job.sourceLanguageCode, autoDetectSourceLanguage: job.autoDetectSourceLanguage, title: media.originalFileName, status: SubtitleSessionStatus.CREATED }));
      await manager.getRepository(SessionTargetLanguage).save(job.targetLanguageCodes.map((languageCode) => manager.create(SessionTargetLanguage, { sessionId: newSession.id, languageCode })));
      job.subtitleSessionId = newSession.id;
      job.status = MediaJobStatus.QUEUED; job.progressPercent = 0; job.retryCount += 1; job.errorCode = null; job.errorMessage = null; job.startedAt = null; job.completedAt = null;
      await manager.getRepository(AudioJob).save(job);
      return newSession;
    });
    void dispatchStoredPcmJob({ jobId: job.id, sessionId: session.id, mediaKind: "audio", wav, sourceLanguageCode: job.sourceLanguageCode, targetLanguageCodes: job.targetLanguageCodes });
    return res.json({ success: true, data: { ...job, sessionId: session.id, mediaKind: "audio" } });
  } catch (error) {
    job.status = MediaJobStatus.FAILED; job.errorCode = "be1_dispatch_failed"; job.errorMessage = error instanceof Error ? error.message : "Retry failed."; job.completedAt = new Date(); await repository.save(job);
    if (job.subtitleSessionId) await AppDataSource.getRepository(SubtitleSession).update({ id: job.subtitleSessionId }, { status: SubtitleSessionStatus.FAILED, endedAt: new Date() });
    return fail(res, 502, job.errorMessage);
  }
});

router.post("/:id/cancel", authenticate, async (req, res) => {
  const repository = AppDataSource.getRepository(AudioJob);
  const job = await repository.findOne({ where: { id: String(req.params.id), userId: asUser(req).user!.id } });
  if (!job) return fail(res, 404, "Audio job not found.");
  if (![MediaJobStatus.QUEUED, MediaJobStatus.UPLOADING, MediaJobStatus.PROCESSING].includes(job.status)) return fail(res, 409, "This audio job can no longer be cancelled.");
  cancelPcmChunkDispatch(job.id);
  job.status = MediaJobStatus.CANCELLED; job.completedAt = new Date(); await repository.save(job);
  if (job.subtitleSessionId) await AppDataSource.getRepository(SubtitleSession).update({ id: job.subtitleSessionId }, { status: SubtitleSessionStatus.FAILED, endedAt: new Date() });
  return res.json({ success: true, data: job });
});

function normalizeAudioMime(mime: string) {
  if (["audio/x-wav", "audio/wave", "audio/vnd.wave", "audio/wavelet"].includes(mime)) return "audio/wav";
  if (mime === "audio/x-flac") return "audio/flac";
  if (mime === "audio/mp3") return "audio/mpeg";
  if (["audio/x-m4a", "audio/m4a"].includes(mime)) return "audio/mp4";
  return mime;
}
function supportedHasMime(mime: string) { return [...supported.values()].includes(mime); }
function matchesAudioSignature(extension: string, bytes: Buffer) {
  if (extension === ".wav") return bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WAVE";
  if (extension === ".flac") return bytes.length >= 4 && bytes.toString("ascii", 0, 4) === "fLaC";
  if (extension === ".m4a") return bytes.length >= 12 && bytes.toString("ascii", 4, 8) === "ftyp";
  if (extension === ".mp3") return bytes.length >= 3 && (bytes.toString("ascii", 0, 3) === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0));
  return false;
}
function requireReadable(buffer: Buffer) { return require("node:stream").Readable.from(buffer) as NodeJS.ReadableStream; }
function expressRaw(req: Request, res: Response, next: (error?: unknown) => void) {
  require("express").raw({ type: "*/*", limit: maxBytes })(req, res, next);
}

export default router;
