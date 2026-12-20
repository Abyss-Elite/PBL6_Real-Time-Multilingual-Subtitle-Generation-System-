import { timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";

export const requireInternalApiKey: RequestHandler = (
  req,
  res,
  next,
) => {
  const expectedKey = process.env.INTERNAL_API_KEY;
  if (!expectedKey) {
    res.status(503).json({
      message: "Internal callback API is not configured",
    });
    return;
  }

  const suppliedKey = req.get("X-Internal-API-Key");
  if (!suppliedKey) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }

  const expected = Buffer.from(expectedKey);
  const supplied = Buffer.from(suppliedKey);
  if (
    expected.length !== supplied.length ||
    !timingSafeEqual(expected, supplied)
  ) {
    res.status(401).json({ message: "Unauthorized" });
    return;
  }

  next();
};
