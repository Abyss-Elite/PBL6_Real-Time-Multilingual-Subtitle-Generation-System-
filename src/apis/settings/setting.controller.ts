import type { Request, Response } from "express";
import { ZodError } from "zod";

import { updateSettingSchema } from "./setting.schema";
import { SettingService, SettingError } from "./setting.service";

export class SettingController {
  constructor(
    private readonly service: SettingService
  ) {}

  getMe = async (_req: Request, res: Response) => {
    try {
      const setting = await this.service.getMe();

      return res.status(200).json({
        data: setting,
      });
    } catch (error) {
      return this.handleError(error, res);
    }
  };

  updateMe = async (req: Request, res: Response) => {
    try {
      const data = updateSettingSchema.parse(req.body);

      const setting = await this.service.updateMe(data);

      return res.status(200).json({
        message: "Settings updated successfully",
        data: setting,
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

    if (error instanceof SettingError) {
      return res.status(error.statusCode).json({
        message: error.message,
      });
    }

    console.error("Setting API error:", error);

    return res.status(500).json({
      message: "Internal server error",
    });
  }
}