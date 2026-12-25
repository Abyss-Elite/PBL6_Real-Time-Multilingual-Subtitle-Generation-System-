import type {
  PublishedSubtitle,
  SubtitlePublisher,
} from "../../realtime/subtitle.publisher";
import type { RoomPublisher } from "../../realtime/room.publisher";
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
    roomId?: string;
    roomCompleted?: boolean;
  }>;
}

export class InternalSubtitlesService {
  constructor(
    private readonly repository: InternalSubtitlesRepositoryPort,
    private readonly publisher: SubtitlePublisher,
    private readonly roomPublisher?: RoomPublisher,
  ) {}

  async receiveSegment(sessionId: string, dto: SegmentCallbackDto) {
    return this.publisher.withSessionLock(sessionId, async () => {
      const result = await this.repository.persistSegment(sessionId, dto);
      if (!result.duplicate) {
        this.publisher.publishSubtitle(sessionId, result.segment);
        if (
          this.roomPublisher &&
          result.segment.roomId &&
          result.segment.participantId &&
          result.segment.sourceLanguageCode &&
          result.segment.createdAt
        ) {
          this.roomPublisher.publishSubtitle(result.segment.roomId, {
            id: result.segment.id,
            sequenceNumber: result.segment.sequenceNumber,
            text: result.segment.text,
            sourceLanguageCode: result.segment.sourceLanguageCode,
            createdAt: result.segment.createdAt,
            participantId: result.segment.participantId,
            participantName:
              result.segment.participantName ?? "Participant",
            translations: result.segment.translations,
          });
        }
      }
      return result;
    });
  }

  async completeSession(sessionId: string) {
    return this.publisher.withSessionLock(sessionId, async () => {
      const result = await this.repository.completeSession(sessionId);
      if (result.completed) {
        this.publisher.publishCompleted(sessionId);
        if (
          this.roomPublisher &&
          result.roomCompleted &&
          result.roomId
        ) {
          this.roomPublisher.publishCompleted(result.roomId);
        }
      }
      return result;
    });
  }
}
