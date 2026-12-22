import type { Request, Response } from "express";
import { ZodError } from "zod";
import { sessionIdSchema } from "../subtitle-sessions/subtitle-session.schema";
import {
  completeSessionSchema,
  segmentCallbackSchema,
} from "./internal-subtitles.schema";
import {
  InternalSubtitleError,
  InternalSubtitlesService,
} from "./internal-subtitles.service";
import { AppDataSource } from "../../config/data-source";
import { AudioJob, MediaJobStatus } from "../../entities/audio-job.entity";
import { VideoJob } from "../../entities/video-job.entity";

export class InternalSubtitlesController {
  constructor(private readonly service: InternalSubtitlesService) {}

  receiveSegment = async (req: Request, res: Response) => {
    try {
      const { id } = sessionIdSchema.parse({ id: req.params.id });
      const dto = segmentCallbackSchema.parse(req.body);
      const result = await this.service.receiveSegment(id, dto);

      return res.status(result.duplicate ? 200 : 201).json({
        data: {
          id: result.segment.id,
          sequenceNumber: result.segment.sequenceNumber,
          duplicate: result.duplicate,
        },
      });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  completeSession = async (req: Request, res: Response) => {
    try {
      const { id } = sessionIdSchema.parse({ id: req.params.id });
      completeSessionSchema.parse(req.body);
      const result = await this.service.completeSession(id);

      await AppDataSource.getRepository(AudioJob).update(
        { subtitleSessionId: id, status: MediaJobStatus.PROCESSING },
        { status: MediaJobStatus.COMPLETED, progressPercent: 100, completedAt: new Date(), errorCode: null, errorMessage: null },
      );
      await AppDataSource.getRepository(VideoJob).update(
        { subtitleSessionId: id, status: MediaJobStatus.PROCESSING },
        { status: MediaJobStatus.COMPLETED, progressPercent: 100, completedAt: new Date(), errorCode: null, errorMessage: null },
      );

      return res.status(200).json({
        data: {
          sessionId: id,
          status: "COMPLETED",
          duplicate: !result.completed,
        },
      });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  private handleError(error: unknown, res: Response) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        message: "Validation failed",
        errors: error.issues,
      });
    }

    if (error instanceof InternalSubtitleError) {
      return res.status(error.statusCode).json({
        message: error.message,
      });
    }

    console.error("Internal subtitle callback error:", error);
    return res.status(500).json({
      message: "Internal server error",
    });
  }
}
