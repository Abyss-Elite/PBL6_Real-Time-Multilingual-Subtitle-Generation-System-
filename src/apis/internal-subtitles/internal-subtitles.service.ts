import type {
  PublishedSubtitle,
  SubtitlePublisher,
} from "../../realtime/subtitle.publisher";
import type { SegmentCallbackDto } from "./internal-subtitles.schema";
import { InternalSubtitleError } from "./internal-subtitles.errors";

export { InternalSubtitleError } from "./internal-subtitles.errors";

export interface InternalSubtitlesRepositoryPort {
  persistSegment(
    sessionId: string,
    dto: SegmentCallbackDto,
  ): Promise<{ segment: PublishedSubtitle; duplicate: boolean }>;
  completeSession(sessionId: string): Promise<{
    completed: boolean;
  }>;
}

export class InternalSubtitlesService {
  constructor(
    private readonly repository: InternalSubtitlesRepositoryPort,
    private readonly publisher: SubtitlePublisher,
  ) {}

  async receiveSegment(sessionId: string, dto: SegmentCallbackDto) {
    return this.publisher.withSessionLock(sessionId, async () => {
      const result = await this.repository.persistSegment(sessionId, dto);
      if (!result.duplicate) {
        this.publisher.publishSubtitle(sessionId, result.segment);
      }
      return result;
    });
  }

  async completeSession(sessionId: string) {
    return this.publisher.withSessionLock(sessionId, async () => {
      const result = await this.repository.completeSession(sessionId);
      if (result.completed) {
        this.publisher.publishCompleted(sessionId);
      }
      return result;
    });
  }
}
