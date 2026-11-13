import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/auth.middleware";

import {
  deleteTranscriptHistory,
  getTranscriptHistory,
  getTranscriptHistoryDetail,
} from "../service/transcript-history.service";

function handleError(
  error: unknown,
  res: Response,
) {
  const code =
    error instanceof Error
      ? error.message
      : "INTERNAL_ERROR";

  if (code === "SESSION_NOT_FOUND") {
    res.status(404).json({
      success: false,
      message: "Transcript session not found",
    });

    return;
  }

  console.error(
    "Transcript history error:",
    error,
  );

  res.status(500).json({
    success: false,
    message: "Internal server error",
  });
}

export async function getHistory(
  req: AuthenticatedRequest,
  res: Response,
) {
  try {
    const data = await getTranscriptHistory(
      req.user!.id,
    );

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    handleError(error, res);
  }
}

export async function getHistoryDetail(
  req: AuthenticatedRequest,
  res: Response,
) {
  try {
    const data =
      await getTranscriptHistoryDetail(
        req.user!.id,
        req.params.id,
      );

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    handleError(error, res);
  }
}

export async function removeHistory(
  req: AuthenticatedRequest,
  res: Response,
) {
  try {
    await deleteTranscriptHistory(
      req.user!.id,
      req.params.id,
    );

    res.status(200).json({
      success: true,
      message:
        "Transcript session deleted successfully",
    });
  } catch (error) {
    handleError(error, res);
  }
}