import { afterEach, describe, expect, it, vi } from "vitest";
import {
  HttpAiAudioClient,
  MockAiAudioClient,
  UnconfiguredAiAudioClient,
} from "./ai-audio-client";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("BE1 audio adapter boundary", () => {
  it("connects mock mode without sending audio", async () => {
    const client = new MockAiAudioClient({
      sessionId: "session-1",
      sourceLanguageCode: "vi",
      targetLanguageCodes: ["en"],
    });
    await client.connect();
    expect(client.getStatus()).toBe("connected");
  });

  it("reports an error when the BE1 endpoint is not configured", async () => {
    const client = new UnconfiguredAiAudioClient({
      sessionId: "session-1",
      sourceLanguageCode: "vi",
      targetLanguageCodes: ["en"],
    });
    await expect(client.connect()).rejects.toThrow(
      "BE1 audio chunk endpoint is not configured",
    );
  });

  it("posts ordered chunks with the BE1 JSON contract", async () => {
    const fetchMock = vi.fn<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const client = new HttpAiAudioClient({
      audioChunkUrl: "http://be1.test/v1/audio/chunks",
      sessionId: "session_001",
      sourceLanguageCode: "vi",
      targetLanguageCodes: ["en", "ja"],
    });
    const chunk = new Uint8Array(3_200);
    chunk[0] = 0x34;
    chunk[1] = 0x12;
    chunk[3_199] = 0xff;

    await client.connect();
    client.sendPcmChunk(chunk.buffer);
    client.sendPcmChunk(chunk.buffer);
    await client.finalize();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstRequest = JSON.parse(
      String(fetchMock.mock.calls[0][1]?.body),
    );
    const secondRequest = JSON.parse(
      String(fetchMock.mock.calls[1][1]?.body),
    );
    expect(firstRequest).toMatchObject({
      session_id: "session_001",
      chunk_id: 1,
      source_lang: "vi",
      target_langs: ["en", "ja"],
    });
    expect(secondRequest.chunk_id).toBe(2);
    const decodedPcm = atob(firstRequest.pcm_chunk);
    expect(decodedPcm).toHaveLength(3_200);
    expect(decodedPcm.charCodeAt(0)).toBe(0x34);
    expect(decodedPcm.charCodeAt(1)).toBe(0x12);
    expect(decodedPcm.charCodeAt(3_199)).toBe(0xff);
  });

  it("rejects malformed chunks and reports failed BE1 requests", async () => {
    const fetchMock = vi.fn<
      (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
    >(async () => new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    const client = new HttpAiAudioClient({
      audioChunkUrl: "http://be1.test/v1/audio/chunks",
      sessionId: "session_001",
      sourceLanguageCode: "vi",
      targetLanguageCodes: ["en"],
    });
    const onError = vi.fn();

    client.onError(onError);
    await client.connect();
    client.sendPcmChunk(new ArrayBuffer(8));
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "BE1 audio chunks must be exactly 3200 bytes.",
      }),
    );
    expect(fetchMock).not.toHaveBeenCalled();

    const retryClient = new HttpAiAudioClient({
      audioChunkUrl: "http://be1.test/v1/audio/chunks",
      sessionId: "session_001",
      sourceLanguageCode: "vi",
      targetLanguageCodes: ["en"],
    });
    await retryClient.connect();
    retryClient.sendPcmChunk(new ArrayBuffer(3_200));
    await expect(retryClient.finalize()).rejects.toThrow(
      "BE1 request failed (503)",
    );
  });
});
