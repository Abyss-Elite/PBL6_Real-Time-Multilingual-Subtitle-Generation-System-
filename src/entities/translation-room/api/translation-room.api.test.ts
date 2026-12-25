import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createTranslationRoom,
  getJoinRoomInfo,
  joinTranslationRoom,
} from "./translation-room.api";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("translation room API", () => {
  it("creates a room with 1-3 language codes", async () => {
    localStorage.setItem("accessToken", "test-access-token");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            id: "room-1",
            roomCode: "ABC12345",
            name: "Team room",
            status: "waiting",
            languages: [
              { code: "vi", name: "Vietnamese" },
              { code: "en", name: "English" },
              { code: "ja", name: "Japanese" },
            ],
          },
        }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const room = await createTranslationRoom(
      "Team room",
      ["vi", "en", "ja"],
    );

    expect(room.roomCode).toBe("ABC12345");
    expect(fetchMock.mock.calls[0][0]).toContain("/translation-rooms");
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      name: "Team room",
      languageCodes: ["vi", "en", "ja"],
    });
  });

  it("previews allowed languages and joins by room code", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: "room-1",
              roomCode: "ABC12345",
              name: "Team room",
              status: "waiting",
              languages: [
                { code: "vi", name: "Vietnamese" },
                { code: "en", name: "English" },
              ],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: "room-1",
              roomCode: "ABC12345",
              name: "Team room",
              status: "waiting",
              myParticipant: {
                sourceLanguageCode: "en",
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const info = await getJoinRoomInfo("ABC12345");
    const room = await joinTranslationRoom("ABC12345", "en");

    expect(info.languages.map((item) => item.code)).toEqual(["vi", "en"]);
    expect(room.myParticipant.sourceLanguageCode).toBe("en");
  });
});
