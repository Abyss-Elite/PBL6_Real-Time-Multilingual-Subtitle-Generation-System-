export const PCM_SAMPLE_RATE = 16_000;
export const PCM_CHUNK_SAMPLE_COUNT = 1_600;
export const PCM_CHUNK_BYTE_LENGTH = 3_200;

export function resamplePcm(
  input: Float32Array,
  inputRate: number,
  outputRate = PCM_SAMPLE_RATE,
): Float32Array {
  if (inputRate <= 0) throw new Error("Input sample rate must be positive.");
  if (input.length === 0) return new Float32Array();
  if (inputRate === outputRate) return input.slice();

  const outputLength = Math.max(
    1,
    Math.round((input.length * outputRate) / inputRate),
  );
  const output = new Float32Array(outputLength);
  const ratio = input.length / outputLength;

  for (let i = 0; i < outputLength; i += 1) {
    const position = i * ratio;
    const leftIndex = Math.floor(position);
    const rightIndex = Math.min(leftIndex + 1, input.length - 1);
    const fraction = position - leftIndex;
    output[i] =
      input[leftIndex] * (1 - fraction) +
      input[rightIndex] * fraction;
  }

  return output;
}

export function floatSamplesToInt16Pcm(
  input: Float32Array,
): Int16Array {
  const output = new Int16Array(input.length);

  for (let i = 0; i < input.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, input[i]));
    output[i] =
      sample < 0
        ? Math.round(sample * 32768)
        : Math.round(sample * 32767);
  }

  return output;
}

export function createPcmChunks(
  samples: Float32Array,
): ArrayBuffer[] {
  const int16 = floatSamplesToInt16Pcm(samples);
  const completeChunkCount = Math.floor(
    int16.length / PCM_CHUNK_SAMPLE_COUNT,
  );
  const chunks: ArrayBuffer[] = [];

  for (let i = 0; i < completeChunkCount; i += 1) {
    const start = i * PCM_CHUNK_SAMPLE_COUNT;
    const buffer = new ArrayBuffer(PCM_CHUNK_BYTE_LENGTH);
    const view = new DataView(buffer);
    for (let sampleIndex = 0; sampleIndex < PCM_CHUNK_SAMPLE_COUNT; sampleIndex += 1) {
      view.setInt16(
        sampleIndex * Int16Array.BYTES_PER_ELEMENT,
        int16[start + sampleIndex],
        true,
      );
    }
    chunks.push(buffer);
  }

  return chunks;
}
