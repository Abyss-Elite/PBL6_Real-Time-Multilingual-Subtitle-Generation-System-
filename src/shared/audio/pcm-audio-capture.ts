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

    this.audioContext = new AudioContext();
    if (this.audioContext.state === "suspended") {
      await this.audioContext.resume();
    }
    this.source = this.audioContext.createMediaStreamSource(this.stream);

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
      this.workletNode.port.onmessage = (event: MessageEvent<ArrayBuffer>) => {
        onChunk(event.data);
      };
      this.source.connect(this.workletNode);
      return;
    }

    const fallbackBufferSize = 4096;
    this.fallbackNode = this.audioContext.createScriptProcessor(
      fallbackBufferSize,
      1,
      1,
    );
    let pending = new Float32Array();

    this.fallbackNode.onaudioprocess = (event) => {
      const input = event.inputBuffer.getChannelData(0);
      const resampled = resamplePcm(
        input,
        this.audioContext?.sampleRate ?? PCM_SAMPLE_RATE,
        PCM_SAMPLE_RATE,
      );
      const combined = new Float32Array(
        pending.length + resampled.length,
      );
      combined.set(pending);
      combined.set(resampled, pending.length);

      const completeSampleCount =
        Math.floor(combined.length / PCM_CHUNK_SAMPLE_COUNT) *
        PCM_CHUNK_SAMPLE_COUNT;
      const complete = combined.slice(0, completeSampleCount);
      pending = combined.slice(completeSampleCount);

      for (const chunk of createPcmChunks(complete)) {
        onChunk(chunk);
      }
    };

    this.source.connect(this.fallbackNode);
    this.fallbackNode.connect(this.audioContext.destination);
  }

  async stop(): Promise<void> {
    this.workletNode?.disconnect();
    this.workletNode = null;
    this.fallbackNode?.disconnect();
    this.fallbackNode = null;
    this.source?.disconnect();
    this.source = null;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;

    if (this.audioContext && this.audioContext.state !== "closed") {
      await this.audioContext.close();
    }
    this.audioContext = null;
  }
}
