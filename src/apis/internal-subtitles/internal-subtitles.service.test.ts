import assert from "node:assert/strict";
import { test } from "node:test";
import { InternalSubtitlesService } from "./internal-subtitles.service";
import {
  SubtitlePublisher,
  type SubtitleEvent,
} from "../../realtime/subtitle.publisher";
import type { SegmentCallbackDto } from "./internal-subtitles.schema";

const dto: SegmentCallbackDto = {
  segmentId: "seg-001",
  sequenceNumber: 1,
  text: "Xin chào",
  startMs: 0,
  endMs: 1000,
  confidence: 0.9,
  translations: [
    { targetLanguageCode: "en", translatedText: "Hello" },
  ],
};

const segment = {
  id: "42",
  sequenceNumber: 1,
  text: "Xin chào",
  startMs: 0,
  endMs: 1000,
  confidence: 0.9,
  translations: [
    { targetLanguageCode: "en", translatedText: "Hello" },
  ],
};

test("service publishes only newly committed segments", async () => {
  const publisher = new SubtitlePublisher();
  const received: SubtitleEvent[] = [];
  publisher.subscribe("session-1", (event) => received.push(event));
  let duplicate = false;
  const service = new InternalSubtitlesService(
    {
      async persistSegment() {
        return { segment, duplicate };
      },
      async completeSession() {
        return { completed: false };
      },
    },
    publisher,
  );

  await service.receiveSegment("session-1", dto);
  duplicate = true;
  await service.receiveSegment("session-1", dto);

  assert.deepEqual(received, [
    { type: "subtitle", data: segment },
  ]);
});

test("service publishes completion only after a state change", async () => {
  const publisher = new SubtitlePublisher();
  const received: string[] = [];
  publisher.subscribe("session-1", (event) => received.push(event.type));
  let completed = true;
  const service = new InternalSubtitlesService(
    {
      async persistSegment() {
        return { segment, duplicate: true };
      },
      async completeSession() {
        const wasCompleted = completed;
        completed = false;
        return { completed: wasCompleted };
      },
    },
    publisher,
  );

  await service.completeSession("session-1");
  await service.completeSession("session-1");

  assert.deepEqual(received, ["session-completed"]);
});
