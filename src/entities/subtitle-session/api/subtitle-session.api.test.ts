import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createSubtitleSession,
  getSubtitleSegments,
  startSubtitleSession,
  stopSubtitleSession,
} from "./subtitle-session.api";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("subtitle session API", () => {
  it("creates and starts a subtitle session", async () => {
    localStorage.setItem("accessToken", "test-access-token");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: "session-1",
              status: "created",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: "session-1",
              status: "active",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    const created = await createSubtitleSession({
      sourceLanguageCode: "vi",
      targetLanguageCodes: ["en"],
      autoDetectSourceLanguage: false,
    });
    const started = await startSubtitleSession(created.id);

    expect(created.id).toBe("session-1");
    expect(started.status).toBe("active");
    expect(fetchMock.mock.calls[0][1]?.headers).toBeInstanceOf(Headers);
    expect(
      (fetchMock.mock.calls[0][1]?.headers as Headers).get("Authorization"),
    ).toBe("Bearer test-access-token");
  });

  it("surfaces API error messages", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ message: "Source language is invalid" }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    await expect(
      createSubtitleSession({
        sourceLanguageCode: "",
        targetLanguageCodes: [],
        autoDetectSourceLanguage: false,
      }),
    ).rejects.toThrow("Source language is invalid");
  });

  it("requests segments after a sequence number", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await getSubtitleSegments("session-1", 12, 50);
    expect(fetchMock.mock.calls[0][0]).toContain(
      "/subtitle-sessions/session-1/segments",
    );
    expect(fetchMock.mock.calls[0][0]).toContain("afterSequence=12");
  });

  it("stops a subtitle session", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: { id: "session-1", status: "completed" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );
    await expect(stopSubtitleSession("session-1")).resolves.toMatchObject({
      status: "completed",
    });
  });
});
