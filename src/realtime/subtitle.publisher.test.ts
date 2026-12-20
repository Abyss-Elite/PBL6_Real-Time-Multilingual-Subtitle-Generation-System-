import assert from "node:assert/strict";
import { test } from "node:test";
import { SubtitlePublisher } from "./subtitle.publisher";

test("publisher delivers events to subscribers and supports cleanup", () => {
  const publisher = new SubtitlePublisher();
  const received: string[] = [];
  const unsubscribe = publisher.subscribe("session-1", (event) => {
    received.push(event.type);
  });

  publisher.publishCompleted("session-1");
  unsubscribe();
  publisher.publishCompleted("session-1");

  assert.deepEqual(received, ["session-completed"]);
});

test("publisher serializes operations for one session", async () => {
  const publisher = new SubtitlePublisher();
  const order: string[] = [];

  await Promise.all([
    publisher.withSessionLock("session-1", async () => {
      order.push("first:start");
      await new Promise((resolve) => setTimeout(resolve, 5));
      order.push("first:end");
    }),
    publisher.withSessionLock("session-1", async () => {
      order.push("second:start");
      order.push("second:end");
    }),
  ]);

  assert.deepEqual(order, [
    "first:start",
    "first:end",
    "second:start",
    "second:end",
  ]);
});
