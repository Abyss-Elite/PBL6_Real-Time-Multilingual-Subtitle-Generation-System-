import { afterEach, describe, expect, it, vi } from "vitest";
import { PcmAudioCapture } from "./pcm-audio-capture";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("PcmAudioCapture", () => {
  it("mutes microphone tracks and stops forwarding audio until unmuted", async () => {
    const track = { enabled: true, stop: vi.fn() };
    const stream = {
      getAudioTracks: () => [track],
      getTracks: () => [track],
    } as unknown as MediaStream;
    const source = {
      connect: vi.fn(),
      disconnect: vi.fn(),
    } as unknown as MediaStreamAudioSourceNode;
    const processor = {
      onaudioprocess: null as ScriptProcessorNode["onaudioprocess"],
      connect: vi.fn(),
      disconnect: vi.fn(),
    } as unknown as ScriptProcessorNode;
    const audioContext = {
      state: "running",
      sampleRate: 16_000,
      destination: {},
      createMediaStreamSource: vi.fn(() => source),
      createScriptProcessor: vi.fn(() => processor),
      close: vi.fn(async () => undefined),
    };
    const getUserMedia = vi.fn(async () => stream);
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
    vi.stubGlobal(
      "AudioContext",
      class {
        constructor() {
          return audioContext as unknown as AudioContext;
        }
      },
    );

    const capture = new PcmAudioCapture();
    const onChunk = vi.fn();
    await capture.start(onChunk);

    const samples = new Float32Array(1_600).fill(0.25);
    const processAudio = () =>
      processor.onaudioprocess?.({
        inputBuffer: {
          numberOfChannels: 1,
          length: samples.length,
          getChannelData: () => samples,
        },
      } as unknown as AudioProcessingEvent);

    capture.setMuted(true);
    expect(track.enabled).toBe(false);
    processAudio();
    expect(onChunk).not.toHaveBeenCalled();

    capture.setMuted(false);
    expect(track.enabled).toBe(true);
    processAudio();
    expect(onChunk).toHaveBeenCalledTimes(1);

    await capture.stop();
    expect(track.stop).toHaveBeenCalledOnce();
  });
});
