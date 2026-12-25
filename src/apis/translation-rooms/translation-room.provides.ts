import { BE1StopClient } from "../subtitle-sessions/be1-stop.client";
import { roomPublisher } from "../../realtime/room.publisher";
import { TranslationRoomController } from "./translation-room.controller";
import { TranslationRoomRepository } from "./translation-room.repository";
import { TranslationRoomService } from "./translation-room.service";

const repository = new TranslationRoomRepository();
const service = new TranslationRoomService(
  repository,
  new BE1StopClient(),
);

export const translationRoomController =
  new TranslationRoomController(service, roomPublisher);
