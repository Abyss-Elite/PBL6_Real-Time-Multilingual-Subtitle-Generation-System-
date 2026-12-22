import { Router } from "express";
import { requireInternalApiKey } from "./internal-api-key.middleware";
import { internalSubtitlesController } from "./internal-subtitles.provides";
import { AppDataSource } from "../../config/data-source";
import { AudioJob, MediaJobStatus } from "../../entities/audio-job.entity";
import { VideoJob } from "../../entities/video-job.entity";
import { SubtitleSession, SubtitleSessionStatus } from "../../entities/subtitle-session.entity";

const router = Router();

router.use(requireInternalApiKey);
router.post("/sessions/:id/segments", internalSubtitlesController.receiveSegment);
router.post("/sessions/:id/complete", internalSubtitlesController.completeSession);
router.post("/audio-jobs/:id/failed", async (req, res) => {
  const jobId = String(req.params.id);
  const code = typeof req.body?.errorCode === "string" ? req.body.errorCode.slice(0, 100) : "processing_failed";
  const message = typeof req.body?.errorMessage === "string" ? req.body.errorMessage.slice(0, 2000) : "BE1 audio processing failed.";
  const result = await AppDataSource.getRepository(AudioJob).update(
    { id: jobId, status: MediaJobStatus.PROCESSING },
    { status: MediaJobStatus.FAILED, errorCode: code, errorMessage: message, completedAt: new Date() },
  );
  if (!result.affected) return res.status(404).json({ message: "Processing audio job not found." });
  const audioJob = await AppDataSource.getRepository(AudioJob).findOneBy({ id: jobId });
  if (audioJob?.subtitleSessionId) await AppDataSource.getRepository(SubtitleSession).update({ id: audioJob.subtitleSessionId }, { status: SubtitleSessionStatus.FAILED, endedAt: new Date() });
  return res.json({ data: { jobId, status: MediaJobStatus.FAILED } });
});
router.post("/video-jobs/:id/failed", async (req, res) => {
  const jobId = String(req.params.id);
  const code = typeof req.body?.errorCode === "string" ? req.body.errorCode.slice(0, 100) : "processing_failed";
  const message = typeof req.body?.errorMessage === "string" ? req.body.errorMessage.slice(0, 2000) : "BE1 video audio processing failed.";
  const result = await AppDataSource.getRepository(VideoJob).update(
    { id: jobId, status: MediaJobStatus.PROCESSING },
    { status: MediaJobStatus.FAILED, errorCode: code, errorMessage: message, completedAt: new Date() },
  );
  if (!result.affected) return res.status(404).json({ message: "Processing video job not found." });
  const videoJob = await AppDataSource.getRepository(VideoJob).findOneBy({ id: jobId });
  if (videoJob?.subtitleSessionId) await AppDataSource.getRepository(SubtitleSession).update({ id: videoJob.subtitleSessionId }, { status: SubtitleSessionStatus.FAILED, endedAt: new Date() });
  return res.json({ data: { jobId, status: MediaJobStatus.FAILED } });
});
router.post("/audio-jobs/:id/progress", async (req, res) => {
  const progress = Number(req.body?.progressPercent);
  if (!Number.isInteger(progress) || progress < 0 || progress > 99) return res.status(400).json({ message: "progressPercent must be an integer from 0 to 99." });
  const result = await AppDataSource.getRepository(AudioJob).update({ id: String(req.params.id), status: MediaJobStatus.PROCESSING }, { progressPercent: progress });
  if (!result.affected) return res.status(404).json({ message: "Processing audio job not found." });
  return res.json({ data: { jobId: String(req.params.id), progressPercent: progress } });
});
router.post("/video-jobs/:id/progress", async (req, res) => {
  const progress = Number(req.body?.progressPercent);
  if (!Number.isInteger(progress) || progress < 0 || progress > 99) return res.status(400).json({ message: "progressPercent must be an integer from 0 to 99." });
  const result = await AppDataSource.getRepository(VideoJob).update({ id: String(req.params.id), status: MediaJobStatus.PROCESSING }, { progressPercent: progress });
  if (!result.affected) return res.status(404).json({ message: "Processing video job not found." });
  return res.json({ data: { jobId: String(req.params.id), progressPercent: progress } });
});

export default router;
