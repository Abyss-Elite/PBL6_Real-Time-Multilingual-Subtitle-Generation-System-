import type { Request, Response } from "express";
import { ZodError } from "zod";
import { SubtitleSessionService, SessionError } from "./subtitle-session.service";
import {
  createSubtitleSessionSchema,
  sessionIdSchema,
  segmentQuerySchema,
} from "./subtitle-session.schema";

export class SubtitleSessionController {
  constructor(private service: SubtitleSessionService) {}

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

  create = async (req: Request, res: Response) => {
    try {
      const dto = createSubtitleSessionSchema.parse(req.body);
      const data = await this.service.create(dto);

      return res.status(201).json({ data });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  getById = async (req: Request, res: Response) => {
    try {
      const { id } = sessionIdSchema.parse(req.params);
      const data = await this.service.getById(id);

      return res.status(200).json({ data });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  start = async (req: Request, res: Response) => {
    try {
      const { id } = sessionIdSchema.parse(req.params);
      const data = await this.service.start(id);

      return res.status(200).json({ data });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  stop = async (req: Request, res: Response) => {
    try {
      const { id } = sessionIdSchema.parse(req.params);
      const data = await this.service.stop(id);

      return res.status(200).json({ data });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  getSegments = async (req: Request, res: Response) => {
    try {
      const { id } = sessionIdSchema.parse(req.params);
      const { limit, afterSequence } = segmentQuerySchema.parse(req.query);

      const data = await this.service.getSegments(
        id,
        afterSequence,
        limit
      );

      return res.status(200).json({ data });
    } catch (error) {
      return this.handleError(error, res);
    }
  };
}