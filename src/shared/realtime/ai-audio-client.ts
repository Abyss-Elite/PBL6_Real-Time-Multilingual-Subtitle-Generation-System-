import { PCM_CHUNK_BYTE_LENGTH } from "@/shared/audio/pcm-audio";

export type AiAudioConnectionStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "error";

export interface AiAudioClient {
  connect(): Promise<void>;
  sendPcmChunk(chunk: ArrayBuffer): void;
  finalize(): Promise<void>;
  close(): void;
  getStatus(): AiAudioConnectionStatus;
  onStatusChange?(handler: (status: AiAudioConnectionStatus) => void): () => void;
  onError?(handler: (error: Error) => void): () => void;
}

export interface AiAudioClientConfig {
  audioChunkUrl?: string;
  sessionId: string;
  sourceLanguageCode: string;
  targetLanguageCodes: string[];
}

export const DEFAULT_BE1_AUDIO_CHUNK_URL =
  "http://192.168.11.183:8100/v1/audio/chunks";

export class MockAiAudioClient implements AiAudioClient {
  private status: AiAudioConnectionStatus = "disconnected";
  private statusHandlers = new Set<(status: AiAudioConnectionStatus) => void>();

  constructor(private readonly config: AiAudioClientConfig) {}

  async connect(): Promise<void> {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Mock AI audio mode is not available in production.");
    }
    this.setStatus("connected");
  }

  sendPcmChunk(): void {
    // Development-only boundary: no audio leaves the browser in mock mode.
  }

  async finalize(): Promise<void> {
    // Mock mode does not claim AI processing or BE1 confirmation.
  }

  close(): void {
    this.setStatus("disconnected");
  }

  getStatus(): AiAudioConnectionStatus {
    return this.status;
  }

  onStatusChange(
    handler: (status: AiAudioConnectionStatus) => void,
  ): () => void {
    this.statusHandlers.add(handler);
    return () => this.statusHandlers.delete(handler);
  }

  private setStatus(status: AiAudioConnectionStatus): void {
    this.status = status;
    this.statusHandlers.forEach((handler) => handler(status));
  }
}

export class UnconfiguredAiAudioClient implements AiAudioClient {
  private status: AiAudioConnectionStatus = "disconnected";
  private errorHandlers = new Set<(error: Error) => void>();

  constructor(private readonly config: AiAudioClientConfig) {}

  async connect(): Promise<void> {
    const error = new Error(
      this.config.audioChunkUrl
        ? "BE1 HTTP audio adapter is unavailable."
        : "BE1 audio chunk endpoint is not configured.",
    );
    this.status = "error";
    this.errorHandlers.forEach((handler) => handler(error));
    throw error;
  }

  sendPcmChunk(): void {}

  async finalize(): Promise<void> {}

  close(): void {
    this.status = "disconnected";
  }

  getStatus(): AiAudioConnectionStatus {
    return this.status;
  }

  onError(handler: (error: Error) => void): () => void {
    this.errorHandlers.add(handler);
    return () => this.errorHandlers.delete(handler);
  }
}

export class HttpAiAudioClient implements AiAudioClient {
  private status: AiAudioConnectionStatus = "disconnected";
  private nextChunkId = 1;
  private sendQueue: Promise<void> = Promise.resolve();
  private sendError: Error | null = null;
  private endpoint: string | null = null;
  private activeRequest: AbortController | null = null;
  private statusHandlers = new Set<(status: AiAudioConnectionStatus) => void>();
  private errorHandlers = new Set<(error: Error) => void>();

  constructor(private readonly config: AiAudioClientConfig) {}

  async connect(): Promise<void> {
    if (!this.config.audioChunkUrl) {
      const error = new Error("BE1 audio chunk endpoint is not configured.");
      this.fail(error);
      throw error;
    }

    try {
      new URL(this.config.audioChunkUrl);
    } catch {
      const error = new Error("BE1 audio chunk endpoint URL is invalid.");
      this.fail(error);
      throw error;
    }

    this.endpoint = this.config.audioChunkUrl;
    this.setStatus("connecting");
    this.setStatus("connected");
  }

  sendPcmChunk(chunk: ArrayBuffer): void {
    if (this.status !== "connected") {
      if (this.status !== "error") {
        this.fail(new Error("Cannot send audio while BE1 is disconnected."));
      }
      return;
    }
    const endpoint = this.endpoint;
    if (!endpoint) {
      this.fail(new Error("BE1 audio chunk endpoint is not configured."));
      return;
    }
    if (chunk.byteLength !== PCM_CHUNK_BYTE_LENGTH) {
      this.fail(
        new Error(
          `BE1 audio chunks must be exactly ${PCM_CHUNK_BYTE_LENGTH} bytes.`,
        ),
      );
      return;
    }

    const chunkId = this.nextChunkId++;
    const pcmChunk = bytesToBase64(new Uint8Array(chunk));
    this.sendQueue = this.sendQueue.then(async () => {
      if (this.sendError) return;

      const controller = new AbortController();
      this.activeRequest = controller;
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            session_id: this.config.sessionId,
            chunk_id: chunkId,
            source_lang: this.config.sourceLanguageCode,
            target_langs: this.config.targetLanguageCodes,
            pcm_chunk: pcmChunk,
          }),
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`BE1 request failed (${response.status}).`);
        }
      } catch (error) {
        if (this.status !== "disconnected") {
          this.fail(
            error instanceof Error
              ? error
              : new Error("Failed to send audio chunk to BE1."),
          );
        }
      } finally {
        if (this.activeRequest === controller) {
          this.activeRequest = null;
        }
      }
    });
  }

  async finalize(): Promise<void> {
    await this.sendQueue;
    if (this.sendError) throw this.sendError;
  }

  close(): void {
    this.activeRequest?.abort();
    this.activeRequest = null;
    this.setStatus("disconnected");
  }

  getStatus(): AiAudioConnectionStatus {
    return this.status;
  }

  onStatusChange(
    handler: (status: AiAudioConnectionStatus) => void,
  ): () => void {
    this.statusHandlers.add(handler);
    return () => this.statusHandlers.delete(handler);
  }

  onError(handler: (error: Error) => void): () => void {
    this.errorHandlers.add(handler);
    return () => this.errorHandlers.delete(handler);
  }

  private fail(error: Error): void {
    this.sendError = error;
    this.setStatus("error");
    this.errorHandlers.forEach((handler) => handler(error));
  }

  private setStatus(status: AiAudioConnectionStatus): void {
    this.status = status;
    this.statusHandlers.forEach((handler) => handler(status));
  }
}

export function createAiAudioClient(
  config: AiAudioClientConfig,
  mockMode: boolean,
): AiAudioClient {
  if (mockMode) return new MockAiAudioClient(config);
  if (config.audioChunkUrl) return new HttpAiAudioClient(config);
  return new UnconfiguredAiAudioClient(config);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const blockSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += blockSize) {
    binary += String.fromCharCode(
      ...bytes.subarray(offset, offset + blockSize),
    );
  }
  return btoa(binary);
}
