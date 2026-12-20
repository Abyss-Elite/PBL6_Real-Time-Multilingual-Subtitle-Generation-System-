import { describe, expect, it } from "vitest";
import {
  PCM_CHUNK_BYTE_LENGTH,
  PCM_CHUNK_SAMPLE_COUNT,
  createPcmChunks,
  floatSamplesToInt16Pcm,
  resamplePcm,
} from "./pcm-audio";

describe("PCM audio utilities", () => {
  it("resamples audio to the requested output rate", () => {
    const input = new Float32Array([0, 0.5, -0.5, 1]);
    const result = resamplePcm(input, 8_000, 16_000);
    expect(result).toHaveLength(8);
  });

  it("converts float samples to signed 16-bit values", () => {
    const result = floatSamplesToInt16Pcm(
      new Float32Array([-1, 0, 1]),
    );
    expect(Array.from(result)).toEqual([-32768, 0, 32767]);
  });

  it("creates exact 100 ms PCM chunks", () => {
    const result = createPcmChunks(
      new Float32Array(PCM_CHUNK_SAMPLE_COUNT * 2),
    );
    expect(result).toHaveLength(2);
    expect(result[0].byteLength).toBe(PCM_CHUNK_BYTE_LENGTH);
    expect(new Int16Array(result[0]).length).toBe(
      PCM_CHUNK_SAMPLE_COUNT,
    );
  });

  it("encodes samples as little-endian Int16 PCM", () => {
    const samples = new Float32Array(PCM_CHUNK_SAMPLE_COUNT);
    samples[0] = -1;
    samples[1] = 1;
    const chunk = createPcmChunks(samples)[0];
    const bytes = new Uint8Array(chunk);

    expect(Array.from(bytes.slice(0, 4))).toEqual([0, 128, 255, 127]);
  });
});
