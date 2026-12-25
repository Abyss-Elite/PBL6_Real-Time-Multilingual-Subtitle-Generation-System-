
import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: "USER" | "ADMIN";
  };
}

export function authenticate(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  const authorization = req.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    res.status(401).json({
      success: false,
      message: "Access token is required",
    });
    return;
  }

  const token = authorization.slice("Bearer ".length);
  const secret = process.env.JWT_ACCESS_SECRET;

  if (!secret) {
    res.status(500).json({
      success: false,
      message: "Authentication is not configured",
    });
    return;
  }

  try {
    const payload = jwt.verify(token, secret) as jwt.JwtPayload;

    if (
      payload.type !== "access" ||
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string"
    ) {
      res.status(401).json({
        success: false,
        message: "Invalid access token",
      });
      return;
    }

    req.user = {
      id: payload.sub,
      email: payload.email,
      role: payload.role === "ADMIN" ? "ADMIN" : "USER",
    };

    next();
  } catch {
    res.status(401).json({
      success: false,
      message: "Access token is invalid or expired",
    });
  }
}

export function authenticateOptional(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  if (!req.headers.authorization) {
    next();
    return;
  }
  authenticate(req, res, next);
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  if (!req.user) {
    res.status(401).json({ success: false, message: "Access token is required" });
    return;
  }
  if (req.user.role !== "ADMIN") {
    res.status(403).json({ success: false, message: "Admin access is required" });
    return;
  }
  next();
}
