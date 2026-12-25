import assert from "node:assert/strict";
import { test } from "node:test";
import { getRoomTargetLanguages } from "./translation-room.utils";

test("calculates two targets for a three-language room", () => {
  assert.deepEqual(
    getRoomTargetLanguages(["vi", "en", "ja"], "vi"),
    ["en", "ja"],
  );
});

test("calculates one target for a two-language room", () => {
  assert.deepEqual(
    getRoomTargetLanguages(["vi", "en"], "en"),
    ["vi"],
  );
});

test("calculates no targets for a one-language room", () => {
  assert.deepEqual(
    getRoomTargetLanguages(["vi"], "vi"),
    [],
  );
});
