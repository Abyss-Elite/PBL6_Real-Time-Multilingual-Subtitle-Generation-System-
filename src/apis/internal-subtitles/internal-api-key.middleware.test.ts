import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { test } from "node:test";
import { requireInternalApiKey } from "./internal-api-key.middleware";

test("internal callback key fails closed and rejects incorrect keys", async () => {
  const previousKey = process.env.INTERNAL_API_KEY;
  const app = express();
  app.get("/", requireInternalApiKey, (_req, res) => res.sendStatus(204));
  const server = createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });

  try {
    const address = server.address() as AddressInfo;
    const url = `http://127.0.0.1:${address.port}/`;

    delete process.env.INTERNAL_API_KEY;
    assert.equal((await fetch(url)).status, 503);

    process.env.INTERNAL_API_KEY = "expected-key";
    assert.equal(
      (
        await fetch(url, {
          headers: { "X-Internal-API-Key": "wrong-key" },
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await fetch(url, {
          headers: { "X-Internal-API-Key": "expected-key" },
        })
      ).status,
      204,
    );
  } finally {
    if (previousKey === undefined) {
      delete process.env.INTERNAL_API_KEY;
    } else {
      process.env.INTERNAL_API_KEY = previousKey;
    }
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
