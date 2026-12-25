import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { SubtitleSessionService, SessionError } from "./subtitle-session.service";
import {
  createSubtitleSessionSchema,
  segmentQuerySchema,
  sessionIdSchema,
} from "./subtitle-session.schema";
import {
  subtitlePublisher,
  type PublishedSubtitle,
  type SubtitleEvent,
} from "../../realtime/subtitle.publisher";
import type { AuthenticatedRequest } from "../../middleware/auth.middleware";
import type { SubtitleSession } from "../../entities/subtitle-session.entity";

export class SubtitleSessionController {
  constructor(private service: SubtitleSessionService) {}

  private serializeSession(session: SubtitleSession) {
    const { user, ...data } = session;

    return {
      ...data,
      user: user
        ? {
            id: user.id,
            email: user.email,
            displayName: user.displayName,
          }
        : null,
    };
  }

  private handleError(error: unknown, res: Response) {
    if (error instanceof ZodError) {
      return res.status(400).json({
        message: "Validation failed",
        errors: error.issues,
      });
    }

    if (error instanceof SessionError) {
      return res.status(error.statusCode).json({
        message: error.message,
      });
    }

    console.error(error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }

  create = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const dto = createSubtitleSessionSchema.parse(req.body);
      const session = await this.service.create(dto, req.user?.id);
      const data = this.serializeSession(session);

      return res.status(201).json({ data });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  getById = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id } = sessionIdSchema.parse(req.params);
      const session = await this.service.getById(id, req.user?.id);
      const data = this.serializeSession(session);

      return res.status(200).json({ data });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  start = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id } = sessionIdSchema.parse(req.params);
      const session = await this.service.start(id, req.user?.id);
      const data = this.serializeSession(session);

      return res.status(200).json({ data });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  stop = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id } = sessionIdSchema.parse(req.params);
      const session = await this.service.stop(id, req.user?.id);
      const data = {
        ...this.serializeSession(session),
        completionPending: true,
      };

      return res.status(200).json({ data });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  getSegments = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { id } = sessionIdSchema.parse(req.params);
      const { limit, afterSequence } = segmentQuerySchema.parse(req.query);

      const data = await this.service.getSegments(
        id,
        afterSequence,
        limit,
        req.user?.id,
      );

      return res.status(200).json({ data });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  events = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction,
  ) => {
    let unsubscribe: (() => void) | undefined;
    let heartbeat: NodeJS.Timeout | undefined;
    let disconnected = false;
    let replaying = true;
    let completionSent = false;
    let resumeAfterSequence = 0;
    const sentSequences = new Set<number>();
    const pending: SubtitleEvent[] = [];

    const cleanup = () => {
      disconnected = true;
      unsubscribe?.();
      if (heartbeat) {
        clearInterval(heartbeat);
      }
    };

    try {
      const { id } = sessionIdSchema.parse({ id: req.params.id });
      const headerCursor = req.get("Last-Event-ID");
      const cursor = segmentQuerySchema.parse({
        afterSequence: headerCursor ?? req.query.afterSequence,
      }).afterSequence;
      resumeAfterSequence = cursor;

      await this.service.getById(id, req.user?.id);

      res.status(200);
      res.set({
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });
      res.flushHeaders();
      res.write(`event: connected\ndata: ${JSON.stringify({ sessionId: id })}\n\n`);

      const sendCompletion = (data: unknown) => {
        if (disconnected || completionSent) {
          return;
        }
        completionSent = true;
        res.write(
          `event: session-completed\ndata: ${JSON.stringify(data)}\n\n`,
        );
        cleanup();
        res.end();
      };

      const sendSubtitle = (data: PublishedSubtitle) => {
        if (
          disconnected ||
          data.sequenceNumber <= resumeAfterSequence ||
          sentSequences.has(data.sequenceNumber)
        ) {
          return;
        }
        sentSequences.add(data.sequenceNumber);
        res.write(
          `id: ${data.sequenceNumber}\nevent: subtitle\ndata: ${JSON.stringify(data)}\n\n`,
        );
      };

      const sendEvent = (event: SubtitleEvent) => {
        if (event.type === "session-completed") {
          sendCompletion(event.data);
          return;
        }
        sendSubtitle(event.data);
      };

      unsubscribe = subtitlePublisher.subscribe(id, (event) => {
        try {
          if (replaying) {
            pending.push(event);
          } else {
            sendEvent(event);
          }
        } catch (writeError) {
          console.error("SSE client write failed:", writeError);
          cleanup();
          if (!res.writableEnded) {
            res.destroy();
          }
        }
      });

      heartbeat = setInterval(() => {
        if (!disconnected) {
          try {
            res.write(": heartbeat\n\n");
          } catch (writeError) {
            console.error("SSE heartbeat write failed:", writeError);
            cleanup();
            if (!res.writableEnded) {
              res.destroy();
            }
          }
        }
      }, 15_000);
      res.on("close", cleanup);

      let afterSequence = cursor;
      while (!disconnected) {
        const page = await this.service.getSegments(
          id,
          afterSequence,
          100,
          req.user?.id,
        );
        for (const segment of page) {
          sendSubtitle({
            id: segment.id,
            sequenceNumber: segment.sequenceNumber,
            text: segment.text,
            startMs: segment.startMs,
            endMs: segment.endMs,
            confidence: segment.confidence,
            translations: segment.translations.map((translation) => ({
              targetLanguageCode: translation.languageCode,
              translatedText: translation.text,
            })),
          });
        }

        if (page.length < 100) {
          break;
        }
        afterSequence = page[page.length - 1].sequenceNumber;
      }

      replaying = false;
      pending.sort((left, right) => {
        if (left.type === "session-completed") {
          return right.type === "session-completed" ? 0 : 1;
        }
        if (right.type === "session-completed") {
          return -1;
        }
        return left.data.sequenceNumber - right.data.sequenceNumber;
      });
      for (const event of pending) {
        sendEvent(event);
      }

      if (!disconnected && !completionSent) {
        const current = await this.service.getById(id, req.user?.id);
        if (current.status === "completed") {
          sendCompletion({ sessionId: id, status: "COMPLETED" });
        }
      }
    } catch (error) {
      cleanup();
      if (!res.headersSent) {
        if (error instanceof ZodError) {
          res.status(400).json({
            message: "Validation failed",
            errors: error.issues,
          });
        } else {
          next(error);
        }
      } else if (!res.writableEnded) {
        console.error("SSE event stream failed:", error);
        res.write(
          `event: error\ndata: ${JSON.stringify({ message: "Unable to load session events" })}\n\n`,
        );
        res.end();
      }
    }
  };
}
