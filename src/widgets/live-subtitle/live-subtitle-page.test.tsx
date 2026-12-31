import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsProvider } from "@/shared/settings/SettingsProvider";

const {
  createSubtitleSession,
  getSubtitleSession,
  startSubtitleSession,
  stopSubtitleSession,
  createAiAudioClient,
  captureStart,
  captureStop,
} = vi.hoisted(() => ({
  createSubtitleSession: vi.fn(),
  getSubtitleSession: vi.fn(),
  startSubtitleSession: vi.fn(),
  stopSubtitleSession: vi.fn(),
  createAiAudioClient: vi.fn(),
  captureStart: vi.fn(),
  captureStop: vi.fn(),
}));

vi.mock(
  "@/entities/subtitle-session/api/subtitle-session.api",
  () => ({
    createSubtitleSession,
    getSubtitleSession,
    startSubtitleSession,
    stopSubtitleSession,
  }),
);

vi.mock("@/entities/language/api/language.api", () => ({
  getLanguages: vi.fn().mockResolvedValue([
    { code: "vi", name: "Vietnamese" },
    { code: "en", name: "English" },
  ]),
}));

vi.mock("@/features/language-settings/ui/language-settings", () => ({
  default: ({
    onTargetLanguagesChange,
    disabled,
  }: {
    onTargetLanguagesChange: (languages: string[]) => void;
    disabled: boolean;
  }) => (
    <>
      <button onClick={() => onTargetLanguagesChange(["en"])}>
        Set target language
      </button>
      <output data-testid="language-settings-disabled">{String(disabled)}</output>
    </>
  ),
}));

vi.mock("@/features/live-subtitle/ui/subtitle-list", () => ({
  default: () => null,
}));

vi.mock("@/features/live-subtitle/model/use-subtitle-events", () => ({
  useSubtitleEvents: () => ({
    segments: [],
    connectionState: "disconnected",
    error: null,
    close: vi.fn(),
  }),
}));

vi.mock("@/shared/realtime/ai-audio-client", () => ({
  DEFAULT_BE1_AUDIO_CHUNK_URL: "http://localhost:8000/audio",
  createAiAudioClient,
}));

vi.mock("@/shared/audio/pcm-audio-capture", () => ({
  PcmAudioCapture: class {
    start = captureStart;
    stop = captureStop;
  },
}));

import LiveSubtitlePage from "./live-subtitle-page";

describe("LiveSubtitlePage", () => {
  const renderPage = () => render(<SettingsProvider><LiveSubtitlePage /></SettingsProvider>);
  beforeEach(() => {
    vi.useFakeTimers();
    process.env.NEXT_PUBLIC_ENABLE_MOCK_MODE = "true";
    createSubtitleSession.mockResolvedValue({ id: "session-1" });
    startSubtitleSession.mockResolvedValue({ id: "session-1" });
    stopSubtitleSession.mockResolvedValue({ completionPending: true });
    getSubtitleSession.mockResolvedValue({
      id: "session-1",
      status: "completed",
    });
    createAiAudioClient.mockReturnValue({
      connect: vi.fn().mockResolvedValue(undefined),
      finalize: vi.fn().mockResolvedValue(undefined),
      close: vi.fn(),
      onError: vi.fn(),
    });
    captureStart.mockResolvedValue(undefined);
    captureStop.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.clearAllMocks();
    delete process.env.NEXT_PUBLIC_ENABLE_MOCK_MODE;
  });

  it("recovers from a missed completion event by checking backend status", async () => {
    renderPage();
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });

    fireEvent.click(screen.getByRole("button", { name: "Set target language" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Start" }));
    });

    expect(screen.getByRole("button", { name: "Start" })).toBeDisabled();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });

    expect(getSubtitleSession).toHaveBeenCalledWith("session-1");
    expect(screen.getByRole("button", { name: "Start" })).toBeEnabled();
    expect(screen.getByTestId("language-settings-disabled")).toHaveTextContent("false");
  });

  it("starts capture before session setup and flushes buffered audio", async () => {
    delete process.env.NEXT_PUBLIC_ENABLE_MOCK_MODE;
    const sendPcmChunk = vi.fn();
    const chunk = new ArrayBuffer(3_200);
    let resolveSession!: (session: { id: string }) => void;
    createSubtitleSession.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSession = resolve;
        }),
    );
    captureStart.mockImplementation(
      async (onChunk: (data: ArrayBuffer) => void) => {
        onChunk(chunk);
      },
    );
    createAiAudioClient.mockReturnValue({
      connect: vi.fn().mockResolvedValue(undefined),
      sendPcmChunk,
      finalize: vi.fn().mockResolvedValue(undefined),
      close: vi.fn(),
      onError: vi.fn(),
    });

    renderPage();
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });

    fireEvent.click(screen.getByRole("button", { name: "Set target language" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Start" }));
      await Promise.resolve();
    });

    expect(captureStart).toHaveBeenCalledOnce();
    expect(createSubtitleSession).toHaveBeenCalledOnce();

    await act(async () => {
      resolveSession({ id: "session-1" });
      await Promise.resolve();
    });

    expect(sendPcmChunk).toHaveBeenCalledWith(chunk);
  });
});
