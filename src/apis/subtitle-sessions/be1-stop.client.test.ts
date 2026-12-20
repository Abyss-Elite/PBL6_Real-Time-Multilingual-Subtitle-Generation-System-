import assert from "node:assert/strict";
import { test } from "node:test";
import { BE1StopClient } from "./be1-stop.client";

test("requestStop sends the designed BE1 stop contract", async () => {
  const originalBaseUrl = process.env.BE1_BASE_URL;
  const originalApiKey = process.env.BE1_INTERNAL_API_KEY;
  process.env.BE1_BASE_URL = "http://be1.local:4001";
  process.env.BE1_INTERNAL_API_KEY = "test-key";

  let requestUrl = "";
  let requestInit: RequestInit | undefined;

  const fetchImpl = (async (
    input: string | URL | Request,
    init?: RequestInit,
  ) => {
    requestUrl = input.toString();
    requestInit = init;
    return new Response(null, { status: 202 });
  }) as typeof fetch;

  try {
    const client = new BE1StopClient(fetchImpl);
    await client.requestStop("00000000-0000-4000-8000-000000000001");

    assert.equal(
      requestUrl,
      "http://be1.local:4001/api/internal/sessions/00000000-0000-4000-8000-000000000001/stop",
    );
    assert.equal(requestInit?.method, "POST");
    assert.equal(
      (requestInit?.headers as Record<string, string>)["X-Internal-API-Key"],
      "test-key",
    );
    assert.deepEqual(JSON.parse(String(requestInit?.body)), {
      sessionId: "00000000-0000-4000-8000-000000000001",
      action: "stop",
    });
  } finally {
    if (originalBaseUrl === undefined) {
      delete process.env.BE1_BASE_URL;
    } else {
      process.env.BE1_BASE_URL = originalBaseUrl;
    }

    if (originalApiKey === undefined) {
      delete process.env.BE1_INTERNAL_API_KEY;
    } else {
      process.env.BE1_INTERNAL_API_KEY = originalApiKey;
    }
  }
});
