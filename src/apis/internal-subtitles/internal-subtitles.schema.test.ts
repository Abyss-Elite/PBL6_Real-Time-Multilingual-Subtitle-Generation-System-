import assert from "node:assert/strict";
import { test } from "node:test";
import { segmentCallbackSchema } from "./internal-subtitles.schema";

const validPayload = {
  segmentId: "seg-001",
  sequenceNumber: 1,
  text: "Xin chào",
  startMs: 0,
  endMs: 1000,
  confidence: 0.98,
  translations: [
    { targetLanguageCode: "EN", translatedText: "Hello" },
  ],
};

test("segment callback normalizes target language codes", () => {
  const parsed = segmentCallbackSchema.parse(validPayload);
  assert.equal(parsed.translations[0].targetLanguageCode, "en");
});

test("segment callback rejects reversed timestamps", () => {
  const parsed = segmentCallbackSchema.safeParse({
    ...validPayload,
    startMs: 1001,
  });
  assert.equal(parsed.success, false);
});

test("segment callback rejects duplicate translation languages", () => {
  const parsed = segmentCallbackSchema.safeParse({
    ...validPayload,
    translations: [
      { targetLanguageCode: "en", translatedText: "Hello" },
      { targetLanguageCode: "EN", translatedText: "Hi" },
    ],
  });
  assert.equal(parsed.success, false);
});

test("segment callback accepts an empty translation list for a one-language room", () => {
  const parsed = segmentCallbackSchema.safeParse({
    ...validPayload,
    translations: [],
  });
  assert.equal(parsed.success, true);
});
