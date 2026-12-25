"use client";

import {
  PCM_CHUNK_SAMPLE_COUNT,
  PCM_SAMPLE_RATE,
  createPcmChunks,
  resamplePcm,
} from "./pcm-audio";

export type PcmChunkHandler = (chunk: ArrayBuffer) => void;

export class PcmAudioCapture {
  private audioContext: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private fallbackNode: ScriptProcessorNode | null = null;
  private fallbackPending = new Float32Array();
  private resolveWorkletFlush: (() => void) | null = null;
  private chunkHandler: PcmChunkHandler | null = null;
  private muted = false;

  async start(onChunk: PcmChunkHandler): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Microphone capture is not supported by this browser.");
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
        video: false,
      });
    } catch (error) {
      if (error instanceof DOMException) {
        if (error.name === "NotAllowedError") {
          throw new Error("Microphone permission was denied.");
        }
        if (error.name === "NotFoundError") {
          throw new Error("No microphone device was found.");
        }
      }
      throw error instanceof Error
        ? error
        : new Error("Could not access the microphone.");
    }

    this.stream.getAudioTracks().forEach((track) => {
      track.enabled = !this.muted;
    });
    this.audioContext = new AudioContext();
    if (this.audioContext.state === "suspended") {
      await this.audioContext.resume();
    }
    this.source = this.audioContext.createMediaStreamSource(this.stream);

    await this.connectPcmSource(this.source, onChunk);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.stream?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
    if (muted) {
      this.fallbackPending = new Float32Array();
    }
    this.workletNode?.port.postMessage({ type: "mute", muted });
  }

  private async connectPcmSource(
    source: MediaStreamAudioSourceNode,
    onChunk: PcmChunkHandler,
  ): Promise<void> {
    if (!this.audioContext) throw new Error("Audio context is unavailable.");
    this.chunkHandler = onChunk;

    if (this.audioContext.audioWorklet) {
      await this.audioContext.audioWorklet.addModule("/pcm-processor.js");
      this.workletNode = new AudioWorkletNode(
        this.audioContext,
        "pcm-processor",
        {
          numberOfInputs: 1,
          numberOfOutputs: 0,
          channelCount: 1,
        },
      );
      this.workletNode.port.onmessage = (event: MessageEvent<ArrayBuffer | { type: string }>) => {
        if (event.data instanceof ArrayBuffer) {
          if (!this.muted) onChunk(event.data);
        } else if (event.data.type === "flush-complete") {
          this.resolveWorkletFlush?.();
        }
      };
      this.workletNode.port.postMessage({ type: "mute", muted: this.muted });
      source.connect(this.workletNode);
      return;
    }

    const fallbackBufferSize = 4096;
    this.fallbackNode = this.audioContext.createScriptProcessor(
      fallbackBufferSize,
      1,
      1,
    );
    this.fallbackPending = new Float32Array();

    this.fallbackNode.onaudioprocess = (event) => {
      if (this.muted) {
        this.fallbackPending = new Float32Array();
        return;
      }

      const channelCount = event.inputBuffer.numberOfChannels;
      const mono = new Float32Array(event.inputBuffer.length);
      for (let channel = 0; channel < channelCount; channel += 1) {
        const samples = event.inputBuffer.getChannelData(channel);
        for (let index = 0; index < samples.length; index += 1) {
          mono[index] += samples[index] / channelCount;
        }
      }
      const resampled = resamplePcm(
        mono,
        this.audioContext?.sampleRate ?? PCM_SAMPLE_RATE,
        PCM_SAMPLE_RATE,
      );
      const combined = new Float32Array(
        this.fallbackPending.length + resampled.length,
      );
      combined.set(this.fallbackPending);
      combined.set(resampled, this.fallbackPending.length);

      const completeSampleCount =
        Math.floor(combined.length / PCM_CHUNK_SAMPLE_COUNT) *
        PCM_CHUNK_SAMPLE_COUNT;
      const complete = combined.slice(0, completeSampleCount);
      this.fallbackPending = combined.slice(completeSampleCount);

      for (const chunk of createPcmChunks(complete)) {
        onChunk(chunk);
      }
    };

    source.connect(this.fallbackNode);
    this.fallbackNode.connect(this.audioContext.destination);
  }

  async stop(): Promise<void> {
    if (this.workletNode) {
      await new Promise<void>((resolve) => {
        const timeout = window.setTimeout(resolve, 1_000);
        this.resolveWorkletFlush = () => {
          window.clearTimeout(timeout);
          this.resolveWorkletFlush = null;
          resolve();
        };
        this.workletNode?.port.postMessage({ type: "flush" });
      });
    }
    if (this.fallbackPending.length > 0) {
      const finalSamples = new Float32Array(PCM_CHUNK_SAMPLE_COUNT);
      finalSamples.set(this.fallbackPending.subarray(0, PCM_CHUNK_SAMPLE_COUNT));
      createPcmChunks(finalSamples).forEach((chunk) => this.chunkHandler?.(chunk));
      this.fallbackPending = new Float32Array();
    }
    this.workletNode?.disconnect();
    this.workletNode = null;
    this.fallbackNode?.disconnect();
    this.fallbackNode = null;
    this.source?.disconnect();
    this.source = null;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.muted = false;

    if (this.audioContext && this.audioContext.state !== "closed") {
      await this.audioContext.close();
    }
    this.audioContext = null;
  }

}
