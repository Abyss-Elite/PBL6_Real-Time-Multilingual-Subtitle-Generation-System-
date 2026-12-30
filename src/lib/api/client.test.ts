import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authenticatedFetch } from "./client";

describe("authenticatedFetch", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("accessToken", "expired-access-token");
    localStorage.setItem("refreshToken", "valid-refresh-token");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    localStorage.clear();
  });

  it("refreshes an expired access token and retries the protected request", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: false }), { status: 401 }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              accessToken: "new-access-token",
              refreshToken: "new-refresh-token",
              user: { id: "user-1" },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const response = await authenticatedFetch(
      "http://localhost:4000/api/transcript-history",
    );

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(new Headers(fetchMock.mock.calls[0][1].headers).get("Authorization"))
      .toBe("Bearer expired-access-token");
    expect(new Headers(fetchMock.mock.calls[2][1].headers).get("Authorization"))
      .toBe("Bearer new-access-token");
    expect(localStorage.getItem("refreshToken")).toBe("new-refresh-token");
  });
});
