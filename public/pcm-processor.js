class PcmProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.outputRate = 16000;
    this.pending = new Float32Array();
    this.muted = false;
    this.port.onmessage = (event) => {
      if (event.data?.type === "mute") {
        this.muted = Boolean(event.data.muted);
        if (this.muted) this.pending = new Float32Array();
        return;
      }
      if (event.data?.type !== "flush") return;
      if (this.pending.length > 0) {
        const finalSamples = new Float32Array(1600);
        finalSamples.set(this.pending.subarray(0, 1600));
        this.postPcmChunk(finalSamples);
        this.pending = new Float32Array();
      }
      this.port.postMessage({ type: "flush-complete" });
    };
  }

  appendPending(samples) {
    const combined = new Float32Array(
      this.pending.length + samples.length,
    );
    combined.set(this.pending);
    combined.set(samples, this.pending.length);
    this.pending = combined;
  }

  process(inputs) {
    if (this.muted) return true;
    const input = inputs[0];
    if (!input || input.length === 0) return true;

    const frameCount = input[0].length;
    const mono = new Float32Array(frameCount);

    for (let i = 0; i < frameCount; i += 1) {
      let sum = 0;
      for (let channel = 0; channel < input.length; channel += 1) {
        sum += input[channel][i] || 0;
      }
      mono[i] = sum / input.length;
    }

    const outputLength = Math.max(
      1,
      Math.round((mono.length * this.outputRate) / sampleRate),
    );
    const resampled = new Float32Array(outputLength);
    const ratio = mono.length / outputLength;

    for (let i = 0; i < outputLength; i += 1) {
      const position = i * ratio;
      const leftIndex = Math.floor(position);
      const rightIndex = Math.min(leftIndex + 1, mono.length - 1);
      const fraction = position - leftIndex;
      resampled[i] =
        mono[leftIndex] * (1 - fraction) +
        mono[rightIndex] * fraction;
    }

    this.appendPending(resampled);

    const completeLength =
      Math.floor(this.pending.length / 1600) * 1600;
    for (let start = 0; start < completeLength; start += 1600) {
      this.postPcmChunk(this.pending.subarray(start, start + 1600));
    }

    if (completeLength > 0) {
      this.pending = this.pending.slice(completeLength);
    }

    return true;
  }

  postPcmChunk(samples) {
    const pcm = new ArrayBuffer(3200);
    const view = new DataView(pcm);
    for (let i = 0; i < 1600; i += 1) {
      const sample = Math.max(-1, Math.min(1, samples[i] || 0));
      const int16 = sample < 0
        ? Math.round(sample * 32768)
        : Math.round(sample * 32767);
      view.setInt16(i * 2, int16, true);
    }
    this.port.postMessage(pcm, [pcm]);
  }
}

registerProcessor("pcm-processor", PcmProcessor);
