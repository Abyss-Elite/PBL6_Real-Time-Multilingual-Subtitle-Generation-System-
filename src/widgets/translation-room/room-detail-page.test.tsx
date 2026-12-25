import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TranslationRoom } from "@/entities/translation-room/model/translation-room.types";

const {
  getTranslationRoom,
  stopSubtitleSession,
  createAiAudioClient,
  connect,
  finalize,
  close,
  roomEvents,
} = vi.hoisted(() => ({
  getTranslationRoom: vi.fn(),
  stopSubtitleSession: vi.fn(),
  createAiAudioClient: vi.fn(),
  connect: vi.fn(),
  finalize: vi.fn(),
  close: vi.fn(),
  roomEvents: { events: [] as Array<Record<string, unknown>> },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/entities/translation-room/api/translation-room.api", () => ({
  endTranslationRoom: vi.fn(),
  getTranslationRoom,
  leaveTranslationRoom: vi.fn(),
  selectRoomLanguage: vi.fn(),
  startTranslationRoom: vi.fn(),
}));

vi.mock("@/entities/subtitle-session/api/subtitle-session.api", () => ({
  stopSubtitleSession,
}));

vi.mock("@/shared/audio/pcm-audio-capture", () => ({
  PcmAudioCapture: class {},
}));

vi.mock("@/shared/realtime/ai-audio-client", () => ({
  createAiAudioClient,
  DEFAULT_BE1_AUDIO_CHUNK_URL: "http://localhost:8100/v1/audio/chunks",
}));

vi.mock("@/features/translation-room/model/use-room-events", () => ({
  useRoomEvents: () => ({
    ...roomEvents,
    connectionState: "connected",
    error: null,
  }),
}));

import RoomDetailPage from "./room-detail-page";

const activeRoom: TranslationRoom = {
  id: "room-1",
  hostUserId: "user-1",
  roomCode: "ROOM1234",
  name: "Test room",
  status: "active",
  startedAt: "2026-12-25T00:00:00.000Z",
  endedAt: null,
  createdAt: "2026-12-25T00:00:00.000Z",
  languages: [
    { code: "vi", name: "Vietnamese" },
    { code: "en", name: "English" },
  ],
  participants: [
    {
      id: "participant-1",
      displayName: "Tester",
      role: "host",
      status: "joined",
      sourceLanguageCode: "vi",
      joinedAt: "2026-12-25T00:00:00.000Z",
      leftAt: null,
    },
  ],
  sessions: [],
  myParticipant: {
    id: "participant-1",
    displayName: "Tester",
    role: "host",
    status: "joined",
    sourceLanguageCode: "vi",
    joinedAt: "2026-12-25T00:00:00.000Z",
    leftAt: null,
  },
  mySession: {
    id: "session-1",
    sourceLanguageCode: "vi",
    targetLanguageCodes: ["en"],
    status: "active",
  },
};

describe("RoomDetailPage microphone controls", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    roomEvents.events = [];
    vi.stubEnv("NEXT_PUBLIC_ENABLE_MOCK_MODE", "true");
    getTranslationRoom.mockResolvedValue(activeRoom);
    stopSubtitleSession.mockResolvedValue({ id: "session-1" });
    connect.mockResolvedValue(undefined);
    finalize.mockResolvedValue(undefined);
    createAiAudioClient.mockReturnValue({
      connect,
      finalize,
      close,
      sendPcmChunk: vi.fn(),
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  it("requests BE1 to stop the session after flushing audio", async () => {
    render(<RoomDetailPage roomId="room-1" />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Start microphone" }));
    });
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: "End microphone session" }),
      );
    });

    expect(finalize).toHaveBeenCalledOnce();
    expect(stopSubtitleSession).toHaveBeenCalledWith("session-1");
    expect(close).toHaveBeenCalledOnce();
    expect(
      screen.getByRole("button", { name: "Microphone session ended" }),
    ).toBeDisabled();
  });

  it("renders translated text received through room events", async () => {
    roomEvents.events = [
      {
        id: "1",
        sequenceNumber: 1,
        createdAt: "2026-12-25T00:00:01.000Z",
        participantId: "participant-2",
        participantName: "Guest",
        sourceLanguageCode: "vi",
        languageCode: "vi",
        text: "Xin chào",
        isOriginal: true,
        translations: [
          { targetLanguageCode: "en", translatedText: "Hello" },
        ],
      },
    ];
    render(<RoomDetailPage roomId="room-1" />);

    expect(await screen.findByText("Xin chào")).toBeInTheDocument();
    expect(screen.getByText("Hello")).toBeInTheDocument();
    expect(screen.getByText("en")).toBeInTheDocument();
  });
});
