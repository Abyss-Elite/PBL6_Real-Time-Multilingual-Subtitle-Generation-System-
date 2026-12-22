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
  const contentType = String(req.headers["content-type"] || "").split(";")[0].toLowerCase();
  if (!supportedHasMime(contentType)) return fail(res, 415, "Unsupported audio MIME type.");
  expressRaw(req, res, next);
}, async (req, res) => {
  try {
    const body = req.body;
    if (!Buffer.isBuffer(body) || body.length === 0) return fail(res, 400, "Audio file is empty.");
    if (body.length > maxBytes) return fail(res, 413, `Audio file exceeds the ${Math.floor(maxBytes / 1024 / 1024)} MB limit.`);
    if (!process.env.BE1_AUDIO_FILE_URL) return fail(res, 503, "Audio processing is not configured. Set BE1_AUDIO_FILE_URL before uploading.");

    let filename = String(req.header("x-file-name") || "audio");
    try { filename = decodeURIComponent(filename); } catch { /* retain the plain filename */ }
    filename = filename.slice(0, 512);
    const extension = path.extname(filename).toLowerCase();
    const mimeType = String(req.headers["content-type"] || "").split(";")[0].toLowerCase();
    if (!supported.has(extension) || supported.get(extension) !== mimeType) return fail(res, 415, "Supported matching formats are WAV, MP3, M4A and FLAC.");

    const autoDetect = req.header("x-auto-detect") !== "false";
    const sourceCode = autoDetect ? null : req.header("x-source-language")?.toLowerCase() || null;
    const targets = [...new Set(String(req.header("x-target-languages") || "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean))];
    if (!targets.length || targets.length > 20 || targets.includes(sourceCode || "")) return fail(res, 400, "Choose one to twenty target languages different from the source.");
    if (!autoDetect && !sourceCode) return fail(res, 400, "Choose a source language or enable automatic detection.");
    const reportedDurationMs = Number(req.header("x-duration-ms"));
    if (!Number.isFinite(reportedDurationMs) || reportedDurationMs <= 0) return fail(res, 400, "Audio duration is required.");
    if (reportedDurationMs > 7_200_000) return fail(res, 413, "Audio duration exceeds the 2 hour limit.");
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

      const be1Url = process.env.BE1_AUDIO_FILE_URL;
      if (be1Url) {
        created.job.status = MediaJobStatus.PROCESSING;
        created.job.startedAt = new Date();
        created.session.status = SubtitleSessionStatus.ACTIVE;
        created.session.startedAt = created.job.startedAt;
        await AppDataSource.transaction(async (manager) => {
          await manager.getRepository(AudioJob).save(created.job);
          await manager.getRepository(SubtitleSession).save(created.session);
        });
        try {
          const response = await fetch(be1Url, {
            method: "POST",
            headers: {
            "content-type": "audio/wav",
            "x-audio-codec": "pcm_s16le",
            "x-audio-sample-rate": "16000",
            "x-audio-channels": "1",
            "x-audio-container": "wav",
            "x-media-kind": "audio",
              "x-audio-job-id": created.job.id,
              "x-session-id": created.session.id,
              "x-source-language": sourceCode || "auto",
              "x-target-languages": targets.join(","),
              "x-callback-url": `${process.env.BE2_PUBLIC_URL || "http://localhost:4000"}/api/internal/sessions/${created.session.id}/complete`,
              "x-failure-callback-url": `${process.env.BE2_PUBLIC_URL || "http://localhost:4000"}/api/internal/audio-jobs/${created.job.id}/failed`,
              "x-progress-callback-url": `${process.env.BE2_PUBLIC_URL || "http://localhost:4000"}/api/internal/audio-jobs/${created.job.id}/progress`,
            },
            body: new Uint8Array(normalizedWav),
            signal: AbortSignal.timeout(Number(process.env.BE1_REQUEST_TIMEOUT_MS || 30000)),
          });
          if (!response.ok) throw new Error(`BE1 rejected audio (${response.status}).`);
        } catch (error) {
          created.job.status = MediaJobStatus.FAILED;
          created.job.errorCode = "be1_dispatch_failed";
          created.job.errorMessage = error instanceof Error ? error.message : "Unable to send audio to BE1.";
          created.session.status = SubtitleSessionStatus.FAILED;
          created.session.endedAt = new Date();
          await AppDataSource.transaction(async (manager) => {
            await manager.getRepository(AudioJob).save(created.job);
            await manager.getRepository(SubtitleSession).save(created.session);
          });
        }
      }

      return res.status(201).json({ success: true, data: { id: created.job.id, status: created.job.status, progressPercent: created.job.progressPercent, sessionId: created.session.id, sourceLanguageCode: sourceCode, targetLanguageCodes: targets, fileName: path.basename(filename), durationMs: Math.round(durationMs), createdAt: created.job.createdAt } });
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
  const be1Url = process.env.BE1_AUDIO_FILE_URL;
  if (!be1Url) return fail(res, 503, "BE1 audio processing is not configured.");
  try {
    job.status = MediaJobStatus.PROCESSING; job.progressPercent = 0; job.retryCount += 1; job.errorCode = null; job.errorMessage = null; job.startedAt = new Date(); job.completedAt = null;
    await repository.save(job);
    if (job.subtitleSessionId) await AppDataSource.getRepository(SubtitleSession).update({ id: job.subtitleSessionId }, { status: SubtitleSessionStatus.ACTIVE, startedAt: job.startedAt, endedAt: null });
    const bytes = await (await import("node:fs/promises")).readFile(media.storageKey);
    const wav = await normalizeToPcmWav(bytes, `.${media.fileExtension}`);
    const response = await fetch(be1Url, { method: "POST", headers: { "content-type": "audio/wav", "x-audio-codec": "pcm_s16le", "x-audio-sample-rate": "16000", "x-audio-channels": "1", "x-audio-container": "wav", "x-media-kind": "audio", "x-audio-job-id": job.id, "x-session-id": job.subtitleSessionId || "", "x-source-language": job.sourceLanguageCode || "auto", "x-target-languages": job.targetLanguageCodes.join(","), "x-callback-url": `${process.env.BE2_PUBLIC_URL || "http://localhost:4000"}/api/internal/sessions/${job.subtitleSessionId}/complete`, "x-failure-callback-url": `${process.env.BE2_PUBLIC_URL || "http://localhost:4000"}/api/internal/audio-jobs/${job.id}/failed`, "x-progress-callback-url": `${process.env.BE2_PUBLIC_URL || "http://localhost:4000"}/api/internal/audio-jobs/${job.id}/progress` }, body: new Uint8Array(wav), signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`BE1 rejected audio (${response.status}).`);
    return res.json({ success: true, data: job });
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
  if (job.status === MediaJobStatus.PROCESSING) {
    const cancelUrl = process.env.BE1_AUDIO_CANCEL_URL;
    if (!cancelUrl) return fail(res, 503, "BE1 does not expose an audio cancellation endpoint.");
    try {
      const response = await fetch(cancelUrl, { method: "POST", headers: { "content-type": "application/json", "x-audio-job-id": job.id }, body: JSON.stringify({ jobId: job.id }), signal: AbortSignal.timeout(10000) });
      if (!response.ok) return fail(res, 502, "BE1 could not cancel this job.");
    } catch { return fail(res, 502, "Could not reach BE1 to cancel this job."); }
  }
  job.status = MediaJobStatus.CANCELLED; job.completedAt = new Date(); await repository.save(job);
  return res.json({ success: true, data: job });
});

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
