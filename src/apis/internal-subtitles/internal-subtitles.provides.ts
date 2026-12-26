import { subtitlePublisher } from "../../realtime/subtitle.publisher";
import { InternalSubtitlesController } from "./internal-subtitles.controller";
import { InternalSubtitlesRepository } from "./internal-subtitles.repository";
import { InternalSubtitlesService } from "./internal-subtitles.service";

const repository = new InternalSubtitlesRepository();
const service = new InternalSubtitlesService(
  repository,
  subtitlePublisher,
);

export const internalSubtitlesController =
  new InternalSubtitlesController(service);
