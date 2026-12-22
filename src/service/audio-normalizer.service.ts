import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

/** Decode any supported input and return WAV / PCM signed 16-bit LE / mono / 16 kHz. */
export async function normalizeToPcmWav(input: Buffer, extension: string): Promise<Buffer> {
  const directory = await mkdtemp(path.join(os.tmpdir(), "pbl6-media-"));
  const inputPath = path.join(directory, `source${extension}`);
  const outputPath = path.join(directory, "normalized.wav");
  try {
    await writeFile(inputPath, input, { flag: "wx" });
    await run(process.env.FFMPEG_PATH || "ffmpeg", [
      "-nostdin", "-hide_banner", "-loglevel", "error", "-y", "-i", inputPath,
      "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", "-f", "wav", outputPath,
    ], { timeout: Number(process.env.FFMPEG_TIMEOUT_MS || 600000), maxBuffer: 4 * 1024 * 1024, windowsHide: true });
    const wav = await readFile(outputPath);
    if (wav.length < 44 || wav.toString("ascii", 0, 4) !== "RIFF" || wav.toString("ascii", 8, 12) !== "WAVE") {
      throw new Error("FFmpeg did not produce a valid WAV file.");
    }
    const channels = wav.readUInt16LE(22);
    const sampleRate = wav.readUInt32LE(24);
    const audioFormat = wav.readUInt16LE(20);
    const bitsPerSample = wav.readUInt16LE(34);
    if (audioFormat !== 1 || channels !== 1 || sampleRate !== 16000 || bitsPerSample !== 16) {
      throw new Error("Normalized audio is not PCM s16le mono 16 kHz.");
    }
    if (getPcmWavDurationMs(wav) <= 0) throw new Error("Normalized WAV has no audio samples.");
    return wav;
  } catch (error) {
    const childError = error as NodeJS.ErrnoException;
    if (childError.code === "ENOENT") throw new Error("FFmpeg is not installed or FFMPEG_PATH is invalid.");
    throw error;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export function getPcmWavDurationMs(wav: Buffer): number {
  let offset = 12;
  while (offset + 8 <= wav.length) {
    const chunkName = wav.toString("ascii", offset, offset + 4);
    const chunkSize = wav.readUInt32LE(offset + 4);
    if (chunkName === "data") return Math.round((chunkSize / 32000) * 1000);
    offset += 8 + chunkSize + (chunkSize % 2);
  }
  return 0;
}
