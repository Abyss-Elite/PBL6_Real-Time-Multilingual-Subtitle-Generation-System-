import { SubtitleSessionRepository } from "./subtitle-session.repository";
import { SubtitleSessionService } from "./subtitle-session.service";
import { SubtitleSessionController } from "./subtitle-session.controller";

const repository = new SubtitleSessionRepository();
const service = new SubtitleSessionService(repository);

export const subtitleSessionController =
  new SubtitleSessionController(service);