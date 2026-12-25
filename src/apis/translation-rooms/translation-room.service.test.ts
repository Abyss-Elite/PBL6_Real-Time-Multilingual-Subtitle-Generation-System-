import assert from "node:assert/strict";
import { test } from "node:test";
import { Language } from "../../entities/language.entity";
import { RoomLanguage } from "../../entities/room-language.entity";
import {
  RoomParticipant,
  RoomParticipantStatus,
} from "../../entities/room-participant.entity";
import { SessionTargetLanguage } from "../../entities/session-target-language.entity";
import {
  SubtitleSession,
  SubtitleSessionStatus,
} from "../../entities/subtitle-session.entity";
import {
  TranslationRoom,
  TranslationRoomStatus,
} from "../../entities/translation-room.entity";
import type { TranslationRoomRepository } from "./translation-room.repository";
import { TranslationRoomService } from "./translation-room.service";

test("participants can preview and join an active translation room", async () => {
  const roomId = "00000000-0000-4000-8000-000000000001";
  const participantId = "00000000-0000-4000-8000-000000000002";
  const room = Object.assign(new TranslationRoom(), {
    id: roomId,
    roomCode: "ABCD1234",
    hostUserId: "00000000-0000-4000-8000-000000000003",
    status: TranslationRoomStatus.ACTIVE,
    languages: [
      Object.assign(new RoomLanguage(), {
        roomId,
        languageCode: "vi",
        language: Object.assign(new Language(), {
          code: "vi",
          name: "Vietnamese",
        }),
      }),
    ],
    participants: [
      Object.assign(new RoomParticipant(), {
        id: participantId,
        userId: "00000000-0000-4000-8000-000000000004",
        displayName: "Guest",
        role: "participant" as const,
        status: RoomParticipantStatus.JOINED,
        sourceLanguageCode: "vi",
        joinedAt: new Date(),
        leftAt: null,
      }),
    ],
    sessions: [
      Object.assign(new SubtitleSession(), {
        id: "00000000-0000-4000-8000-000000000005",
        roomParticipantId: participantId,
        sourceLanguageCode: "vi",
        status: SubtitleSessionStatus.ACTIVE,
        targetLanguages: [
          Object.assign(new SessionTargetLanguage(), {
            languageCode: "en",
          }),
        ],
      }),
    ],
  });
  let joined = false;
  const repository = {
    async findByCode() {
      return room;
    },
    async findById() {
      return room;
    },
    async join() {
      joined = true;
    },
  } as unknown as TranslationRoomRepository;
  const service = new TranslationRoomService(repository, {
    async requestStop() {},
  });

  const info = await service.getJoinInfo(room.roomCode);
  const joinedRoom = await service.join(
    { roomCode: room.roomCode, sourceLanguageCode: "vi" },
    room.participants[0].userId!,
  );

  assert.equal(info.status, TranslationRoomStatus.ACTIVE);
  assert.deepEqual(info.languages, [
    { code: "vi", name: "Vietnamese" },
  ]);
  assert.equal(joined, true);
  assert.equal(joinedRoom.mySession?.id, room.sessions[0].id);
});

test("participants cannot preview a closed translation room", async () => {
  const room = Object.assign(new TranslationRoom(), {
    id: "00000000-0000-4000-8000-000000000006",
    roomCode: "CLOSED12",
    status: TranslationRoomStatus.CLOSED,
    languages: [],
  });
  const repository = {
    async findByCode() {
      return room;
    },
  } as unknown as TranslationRoomRepository;
  const service = new TranslationRoomService(repository, {
    async requestStop() {},
  });

  await assert.rejects(
    service.getJoinInfo(room.roomCode),
    /Room is no longer accepting participants/,
  );
});
