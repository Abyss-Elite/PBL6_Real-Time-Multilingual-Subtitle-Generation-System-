import { SubtitleSessionRepository } from "./subtitle-session.repository";
import { SubtitleSessionService } from "./subtitle-session.service";
import { SubtitleSessionController } from "./subtitle-session.controller";
import { BE1StopClient } from "./be1-stop.client";

const repository = new SubtitleSessionRepository();
const be1StopClient = new BE1StopClient();
const service = new SubtitleSessionService(repository, be1StopClient);

export const subtitleSessionController =
  new SubtitleSessionController(service);