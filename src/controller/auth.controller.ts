
import type { Request, Response } from "express";
import {
  getUserById,
  loginUser,
  logoutUser,
  refreshUserTokens,
  registerUser,
  requestPasswordReset,
  resetUserPassword,
  updateUserProfile,
  verifyUserEmail,
} from "../service/auth.service";
import type { AuthenticatedRequest } from "../middleware/auth.middleware";

function errorResponse(error: unknown, res: Response) {
  const code = error instanceof Error ? error.message : "INTERNAL_ERROR";

  const errors: Record<string, { status: number; message: string }> = {
    INVALID_EMAIL: { status: 400, message: "Email is invalid" },
    WEAK_PASSWORD: { status: 400, message: "Password must contain at least 8 characters" },
    EMAIL_EXISTS: { status: 409, message: "Email is already registered" },
    INVALID_CREDENTIALS: { status: 401, message: "Email or password is incorrect" },
    EMAIL_NOT_VERIFIED: { status: 403, message: "Please verify your email before logging in" },
    USER_NOT_FOUND: { status: 404, message: "User not found" },
    INVALID_REFRESH_TOKEN: { status: 401, message: "Refresh token is invalid or expired" },
    INVALID_RESET_TOKEN: { status: 400, message: "Password reset token is invalid or expired" },
    INVALID_VERIFICATION_TOKEN: { status: 400, message: "Email verification link is invalid or expired" },
  };

  const knownError = errors[code];

  if (knownError) {
    res.status(knownError.status).json({
      success: false,
      message: knownError.message,
    });
    return;
  }

  console.error("Auth error:", error);
  res.status(500).json({
    success: false,
    message: "Internal server error",
  });
}

export async function register(req: Request, res: Response) {
  try {
    const { email, password, displayName } = req.body ?? {};

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      (displayName !== undefined && typeof displayName !== "string")
    ) {
      res.status(400).json({
        success: false,
        message: "email and password are required",
      });
      return;
    }

    const data = await registerUser({ email, password, displayName });

    res.status(201).json({
      success: true,
      message: "Registration successful. Check your email to activate your account.",
      data,
    });
  } catch (error) {
    errorResponse(error, res);
  }
}

export async function verifyEmail(req: Request, res: Response) {
  try {
    const { token } = req.body ?? {};
    if (typeof token !== "string" || !token) {
      res.status(400).json({ success: false, message: "token is required" });
      return;
    }

    await verifyUserEmail(token);
    res.status(200).json({
      success: true,
      message: "Email verified successfully. You can now log in.",
    });
  } catch (error) {
    errorResponse(error, res);
  }
}

export async function login(req: Request, res: Response) {
  try {
    const { email, password } = req.body ?? {};

    if (typeof email !== "string" || typeof password !== "string") {
      res.status(400).json({
        success: false,
        message: "email and password are required",
      });
      return;
    }

    const data = await loginUser({ email, password });

    res.status(200).json({
      success: true,
      message: "Login successful",
      data,
    });
  } catch (error) {
    errorResponse(error, res);
  }
}

export async function me(req: AuthenticatedRequest, res: Response) {
  try {
    const data = await getUserById(req.user!.id);

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    errorResponse(error, res);
  }
}

export async function refresh(req: Request, res: Response) {
  try {
    const { refreshToken } = req.body ?? {};

    if (typeof refreshToken !== "string" || !refreshToken) {
      res.status(400).json({
        success: false,
        message: "refreshToken is required",
      });
      return;
    }

    const data = await refreshUserTokens(refreshToken);

    res.status(200).json({
      success: true,
      message: "Token refreshed successfully",
      data,
    });
  } catch (error) {
    errorResponse(error, res);
  }
}

export async function logout(req: AuthenticatedRequest, res: Response) {
  try {
    await logoutUser(req.user!.id);

    res.status(200).json({
      success: true,
      message: "Logout successful. Remove stored tokens on the client.",
    });
  } catch (error) {
    errorResponse(error, res);
  }
}

export async function forgotPassword(req: Request, res: Response) {
  try {
    const { email } = req.body ?? {};

    if (typeof email !== "string") {
      res.status(400).json({
        success: false,
        message: "email is required",
      });
      return;
    }

    await requestPasswordReset(email);

    res.status(200).json({
      success: true,
      message: "If the email is registered, password reset instructions will be sent.",
    });
  } catch (error) {
    errorResponse(error, res);
  }
}

export async function resetPassword(req: Request, res: Response) {
  try {
    const { token, newPassword } = req.body ?? {};

    if (typeof token !== "string" || typeof newPassword !== "string") {
      res.status(400).json({
        success: false,
        message: "token and newPassword are required",
      });
      return;
    }

    await resetUserPassword(token, newPassword);

    res.status(200).json({
      success: true,
      message: "Password reset successful. Please log in again.",
    });
  } catch (error) {
    errorResponse(error, res);
  }
}

export async function updateProfile(
  req: AuthenticatedRequest,
  res: Response,
) {
  try {
    const { displayName } = req.body ?? {};

    if (
      displayName !== undefined &&
      typeof displayName !== "string"
    ) {
      res.status(400).json({
        success: false,
        message: "displayName must be a string",
      });
      return;
    }

    const data = await updateUserProfile(
      req.user!.id,
      { displayName },
    );

    res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data,
    });
  } catch (error) {
    errorResponse(error, res);
  }
}
