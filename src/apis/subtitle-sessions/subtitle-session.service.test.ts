import assert from "node:assert/strict";
import { test } from "node:test";
import {
  SubtitleSession,
  SubtitleSessionStatus,
} from "../../entities/subtitle-session.entity";
import { Language } from "../../entities/language.entity";
import { User } from "../../entities/user.entity";
import { SubtitleSessionService } from "./subtitle-session.service";
import type { SubtitleSessionRepository } from "./subtitle-session.repository";

test("stop leaves the session active until the completion callback", async () => {
  const session = Object.assign(new SubtitleSession(), {
    id: "00000000-0000-4000-8000-000000000001",
    userId: "00000000-0000-4000-8000-000000000006",
    user: Object.assign(new User(), {
      id: "00000000-0000-4000-8000-000000000006",
    }),
    status: SubtitleSessionStatus.ACTIVE,
    startedAt: new Date(),
    endedAt: null,
    targetLanguages: [],
  });

  let saveCalls = 0;
  const repository: Pick<
    SubtitleSessionRepository,
    "findLanguages" | "create" | "findById" | "save" | "findSegments"
  > = {
    async findLanguages() {
      return [];
    },
    async create() {
      return session;
    },
    async findById() {
      return session;
    },
    async save(value) {
      saveCalls += 1;
      return value;
    },
    async findSegments() {
      return [];
    },
  };
  let stopRequestedFor = "";
  const service = new SubtitleSessionService(repository, {
    async requestStop(sessionId) {
      stopRequestedFor = sessionId;
    },
  });

  const result = await service.stop(session.id, session.userId);

  assert.equal(result.status, SubtitleSessionStatus.ACTIVE);
  assert.equal(result.completionPending, true);
  assert.equal(stopRequestedFor, session.id);
  assert.equal(session.endedAt, null);
  assert.equal(saveCalls, 0);
});

test("create associates a session with the authenticated user", async () => {
  const session = Object.assign(new SubtitleSession(), {
    id: "00000000-0000-4000-8000-000000000002",
    status: SubtitleSessionStatus.CREATED,
    targetLanguages: [],
  });
  let createdForUser = "";
  const repository: Pick<
    SubtitleSessionRepository,
    "findLanguages" | "create" | "findById" | "save" | "findSegments"
  > = {
    async findLanguages(codes) {
      return codes.map((code) =>
        Object.assign(new Language(), { code }),
      );
    },
    async create(_data, userId) {
      createdForUser = userId;
      session.userId = userId;
      return session;
    },
    async findById() {
      return session;
    },
    async save(value) {
      return value;
    },
    async findSegments() {
      return [];
    },
  };
  const service = new SubtitleSessionService(repository, {
    async requestStop() {},
  });

  const created = await service.create(
    {
      sourceLanguageCode: "vi",
      targetLanguageCodes: ["en"],
      autoDetectSourceLanguage: false,
    },
    "00000000-0000-4000-8000-000000000003",
  );

  assert.equal(
    createdForUser,
    "00000000-0000-4000-8000-000000000003",
  );
  assert.equal(
    created.userId,
    "00000000-0000-4000-8000-000000000003",
  );
});

test("getById assigns a null session owner to the authenticated user", async () => {
  const session = Object.assign(new SubtitleSession(), {
    id: "00000000-0000-4000-8000-000000000004",
    userId: null,
    user: null,
    status: SubtitleSessionStatus.CREATED,
    targetLanguages: [],
  });
  const userId = "00000000-0000-4000-8000-000000000005";
  let savedForUser = "";
  const repository: Pick<
    SubtitleSessionRepository,
    "findLanguages" | "create" | "findById" | "save" | "findSegments"
  > = {
    async findLanguages() {
      return [];
    },
    async create() {
      return session;
    },
    async findById() {
      return session;
    },
    async save(value, currentUserId) {
      savedForUser = currentUserId ?? "";
      value.userId = currentUserId ?? null;
      value.user = Object.assign(new User(), { id: currentUserId });
      return value;
    },
    async findSegments() {
      return [];
    },
  };
  const service = new SubtitleSessionService(repository, {
    async requestStop() {},
  });

  const result = await service.getById(session.id, userId);

  assert.equal(savedForUser, userId);
  assert.equal(result.userId, userId);
  assert.equal(result.user?.id, userId);
});
