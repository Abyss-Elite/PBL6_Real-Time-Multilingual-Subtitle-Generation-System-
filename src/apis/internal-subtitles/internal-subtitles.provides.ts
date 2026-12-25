import { subtitlePublisher } from "../../realtime/subtitle.publisher";
import { InternalSubtitlesController } from "./internal-subtitles.controller";
import { InternalSubtitlesRepository } from "./internal-subtitles.repository";
import { InternalSubtitlesService } from "./internal-subtitles.service";
import { roomPublisher } from "../../realtime/room.publisher";

const repository = new InternalSubtitlesRepository();
const service = new InternalSubtitlesService(
  repository,
  subtitlePublisher,
  roomPublisher,
);

export const internalSubtitlesController =
  new InternalSubtitlesController(service);
