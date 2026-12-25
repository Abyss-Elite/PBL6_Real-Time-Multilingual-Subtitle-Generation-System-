import { BE1StopClient } from "../apis/subtitle-sessions/be1-stop.client";
import { AppDataSource } from "../config/data-source";
import { AudioJob, MediaJobStatus } from "../entities/audio-job.entity";
import { VideoJob } from "../entities/video-job.entity";
import { SubtitleSession, SubtitleSessionStatus } from "../entities/subtitle-session.entity";

const BYTES_PER_CHUNK = 3_200;
const activeDispatches = new Map<string, AbortController>();

export function isPcmChunkDispatchConfigured(): boolean {
  return Boolean(
    (process.env.BE1_AUDIO_CHUNK_URL?.trim() || process.env.BE1_BASE_URL?.trim()) &&
    process.env.BE1_BASE_URL?.trim() &&
    process.env.BE1_INTERNAL_API_KEY?.trim(),
  );
}

export function cancelPcmChunkDispatch(jobId: string): void {
  activeDispatches.get(jobId)?.abort();
}

function resolveChunkUrl(): string {
  const configured = process.env.BE1_AUDIO_CHUNK_URL?.trim();
  if (configured) return configured;
  const baseUrl = process.env.BE1_BASE_URL?.trim();
  if (!baseUrl) throw new Error("Set BE1_AUDIO_CHUNK_URL or BE1_BASE_URL to send audio chunks.");
  return new URL("/v1/audio/chunks", baseUrl).toString();
}

function extractPcmData(wav: Buffer): Buffer {
  if (wav.length < 44 || wav.toString("ascii", 0, 4) !== "RIFF" || wav.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("Normalized audio is not a valid WAV file.");
  }
  if (wav.readUInt16LE(20) !== 1 || wav.readUInt16LE(22) !== 1 || wav.readUInt32LE(24) !== 16_000 || wav.readUInt16LE(34) !== 16) {
    throw new Error("Normalized audio must be PCM signed 16-bit mono at 16 kHz.");
  }

  let offset = 12;
  while (offset + 8 <= wav.length) {
    const size = wav.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (wav.toString("ascii", offset, offset + 4) === "data") {
      const end = Math.min(start + size, wav.length);
      const pcm = wav.subarray(start, end);
      if (!pcm.length || pcm.length % 2 !== 0) throw new Error("Normalized PCM data has an invalid byte length.");
      return pcm;
    }
    offset = start + size + (size % 2);
  }
  throw new Error("Normalized WAV has no PCM data chunk.");
}

export async function sendPcmWavToBe1(options: {
  wav: Buffer;
  sessionId: string;
  sourceLanguageCode: string | null;
  targetLanguageCodes: string[];
  signal?: AbortSignal;
  onProgress?: (sent: number, total: number) => Promise<void> | void;
}): Promise<number> {
  const pcm = extractPcmData(options.wav);
  const totalChunks = Math.ceil(pcm.length / BYTES_PER_CHUNK);
  const endpoint = resolveChunkUrl();
  for (let index = 0; index < totalChunks; index += 1) {
    if (options.signal?.aborted) throw new Error("PCM chunk dispatch was cancelled.");
    const start = index * BYTES_PER_CHUNK;
    const chunk = Buffer.alloc(BYTES_PER_CHUNK);
    pcm.copy(chunk, 0, start, Math.min(start + BYTES_PER_CHUNK, pcm.length));
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        session_id: options.sessionId,
        chunk_id: index + 1,
        source_lang: options.sourceLanguageCode || "auto",
        target_langs: options.targetLanguageCodes,
        pcm_chunk: chunk.toString("base64"),
      }),
      signal: AbortSignal.any([options.signal || new AbortController().signal, AbortSignal.timeout(Number(process.env.BE1_CHUNK_REQUEST_TIMEOUT_MS || 10_000))]),
    });
    if (!response.ok) throw new Error(`BE1 rejected audio chunk ${index + 1} (${response.status}).`);
    await options.onProgress?.(index + 1, totalChunks);
  }
  await new BE1StopClient().requestStop(options.sessionId);
  return totalChunks;
}

export async function dispatchStoredPcmJob(options: {
  jobId: string;
  sessionId: string;
  mediaKind: "audio" | "video";
  wav: Buffer;
  sourceLanguageCode: string | null;
  targetLanguageCodes: string[];
}): Promise<void> {
  const audioJobs = AppDataSource.getRepository(AudioJob);
  const videoJobs = AppDataSource.getRepository(VideoJob);
  const jobRepository = options.mediaKind === "audio" ? audioJobs : videoJobs;
  const existingJob = await jobRepository.findOneBy({ id: options.jobId });
  if (!existingJob || existingJob.status !== MediaJobStatus.QUEUED) return;
  const controller = new AbortController();
  activeDispatches.set(options.jobId, controller);
  const startedAt = new Date();
  await jobRepository.update({ id: options.jobId }, { status: MediaJobStatus.PROCESSING, progressPercent: 0, startedAt });
  await AppDataSource.getRepository(SubtitleSession).update({ id: options.sessionId }, { status: SubtitleSessionStatus.ACTIVE, startedAt });

  let previousProgress = -1;
  try {
    const sentChunkCount = await sendPcmWavToBe1({
      wav: options.wav,
      sessionId: options.sessionId,
      sourceLanguageCode: options.sourceLanguageCode,
      targetLanguageCodes: options.targetLanguageCodes,
      signal: controller.signal,
      onProgress: async (sent, total) => {
        const progress = Math.min(99, Math.floor((sent / total) * 100));
        if (progress === previousProgress) return;
        previousProgress = progress;
        await jobRepository.update({ id: options.jobId, status: MediaJobStatus.PROCESSING }, { progressPercent: progress });
      },
    });
    console.info(`${options.mediaKind} PCM chunks accepted by BE1`, {
      jobId: options.jobId,
      sessionId: options.sessionId,
      sentChunkCount,
    });
  } catch (error) {
    const latestJob = await jobRepository.findOneBy({ id: options.jobId });
    if (controller.signal.aborted && latestJob?.status === MediaJobStatus.CANCELLED) return;
    const message = error instanceof Error ? error.message : "Failed to dispatch PCM audio chunks to BE1.";
    await jobRepository.update({ id: options.jobId }, { status: MediaJobStatus.FAILED, errorCode: "be1_chunk_dispatch_failed", errorMessage: message, completedAt: new Date() });
    await AppDataSource.getRepository(SubtitleSession).update({ id: options.sessionId }, { status: SubtitleSessionStatus.FAILED, endedAt: new Date() });
    console.error(`${options.mediaKind} PCM chunk dispatch failed:`, error);
  } finally {
    activeDispatches.delete(options.jobId);
  }
}

