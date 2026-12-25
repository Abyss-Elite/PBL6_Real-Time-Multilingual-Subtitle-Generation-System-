
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { createHash } from "node:crypto";
import { AppDataSource } from "../config/data-source";
import { User } from "../entities/user.entity";
import {
  issueAuthActionToken,
  consumeAuthActionToken,
  revokeAuthActionTokens,
} from "./auth-action-token.service";
import { sendPasswordResetEmail, sendVerificationEmail } from "./email.service";

const userRepository = AppDataSource.getRepository(User);

function getSecret(name: "JWT_ACCESS_SECRET" | "JWT_REFRESH_SECRET"): string {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing environment variable: ${name}`);
  }

  return value;
}

function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function signAccessToken(user: User): string {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, type: "access" },
    getSecret("JWT_ACCESS_SECRET"),
    {
      expiresIn: (process.env.JWT_ACCESS_EXPIRES_IN || "15m") as jwt.SignOptions["expiresIn"],
    },
  );
}

function signRefreshToken(user: User): string {
  return jwt.sign(
    { sub: user.id, type: "refresh" },
    getSecret("JWT_REFRESH_SECRET"),
    {
      expiresIn: (process.env.JWT_REFRESH_EXPIRES_IN || "7d") as jwt.SignOptions["expiresIn"],
    },
  );
}

function publicUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

async function createTokenPair(user: User) {
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  user.refreshTokenHash = hashRefreshToken(refreshToken);
  await userRepository.save(user);

  return {
    user: publicUser(user),
    accessToken,
    refreshToken,
  };
}

export async function registerUser(input: {
  email: string;
  password: string;
  displayName?: string;
}) {
  const email = input.email.trim().toLowerCase();
  const displayName = input.displayName?.trim() || null;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("INVALID_EMAIL");
  }

  if (input.password.length < 8) {
    throw new Error("WEAK_PASSWORD");
  }

  const existingUser = await userRepository.findOne({ where: { email } });

  if (existingUser) {
    throw new Error("EMAIL_EXISTS");
  }

  const user = userRepository.create({
    email,
    passwordHash: await bcrypt.hash(input.password, 12),
    displayName,
    refreshTokenHash: null,
    emailVerifiedAt: null,
  });

  const savedUser = await userRepository.save(user);
  try {
    const token = await issueAuthActionToken(savedUser.id, "verify_email", 24 * 60 * 60 * 1000);
    await sendVerificationEmail(savedUser.email, token);
  } catch (error) {
    await userRepository.remove(savedUser);
    throw error;
  }

  return { email: savedUser.email };
}

export async function loginUser(input: {
  email: string;
  password: string;
}) {
  const email = input.email.trim().toLowerCase();
  const user = await userRepository.findOne({ where: { email } });

  if (!user || !user.passwordHash) {
    throw new Error("INVALID_CREDENTIALS");
  }

  const validPassword = await bcrypt.compare(input.password, user.passwordHash);

  if (!validPassword) {
    throw new Error("INVALID_CREDENTIALS");
  }

  if (!user.emailVerifiedAt) {
    throw new Error("EMAIL_NOT_VERIFIED");
  }

  return createTokenPair(user);
}

export async function verifyUserEmail(token: string): Promise<void> {
  const userId = await consumeAuthActionToken(token, "verify_email");
  if (!userId) throw new Error("INVALID_VERIFICATION_TOKEN");

  const user = await userRepository.findOne({ where: { id: userId } });
  if (!user) throw new Error("INVALID_VERIFICATION_TOKEN");

  if (!user.emailVerifiedAt) {
    user.emailVerifiedAt = new Date();
    await userRepository.save(user);
  }
}

export async function getUserById(userId: string) {
  const user = await userRepository.findOne({ where: { id: userId } });

  if (!user) {
    throw new Error("USER_NOT_FOUND");
  }

  return publicUser(user);
}

export async function refreshUserTokens(refreshToken: string) {
  let payload: jwt.JwtPayload;

  try {
    payload = jwt.verify(
      refreshToken,
      getSecret("JWT_REFRESH_SECRET"),
    ) as jwt.JwtPayload;
  } catch {
    throw new Error("INVALID_REFRESH_TOKEN");
  }

  if (payload.type !== "refresh" || typeof payload.sub !== "string") {
    throw new Error("INVALID_REFRESH_TOKEN");
  }

  const user = await userRepository.findOne({
    where: { id: payload.sub },
  });

  if (
    !user ||
    !user.refreshTokenHash ||
    user.refreshTokenHash !== hashRefreshToken(refreshToken)
  ) {
    throw new Error("INVALID_REFRESH_TOKEN");
  }

  // Xoay vòng token: token cũ không còn hợp lệ sau lần refresh thành công.
  return createTokenPair(user);
}

export async function logoutUser(userId: string) {
  const user = await userRepository.findOne({ where: { id: userId } });

  if (user) {
    user.refreshTokenHash = null;
    await userRepository.save(user);
  }
}

export async function requestPasswordReset(emailInput: string) {
  const email = emailInput.trim().toLowerCase();
  const user = await userRepository.findOne({ where: { email } });

  // Không tiết lộ email có tồn tại trong hệ thống hay không.
  if (!user || !user.emailVerifiedAt) return;

  const token = await issueAuthActionToken(user.id, "reset_password", 15 * 60 * 1000);
  try {
    await sendPasswordResetEmail(user.email, token);
  } catch (error) {
    await revokeAuthActionTokens(user.id, "reset_password");
    console.error("Password reset email delivery failed:", error);
  }
}

export async function resetUserPassword(token: string, newPassword: string) {
  if (newPassword.length < 8) {
    throw new Error("WEAK_PASSWORD");
  }

  const userId = await consumeAuthActionToken(token, "reset_password");

  if (!userId) {
    throw new Error("INVALID_RESET_TOKEN");
  }

  const user = await userRepository.findOne({ where: { id: userId } });

  if (!user) {
    throw new Error("INVALID_RESET_TOKEN");
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  user.refreshTokenHash = null;

  await userRepository.save(user);
}

export async function updateUserProfile(
  userId: string,
  input: {
    displayName?: string;
  },
) {
  const user = await userRepository.findOne({
    where: { id: userId },
  });

  if (!user) {
    throw new Error("USER_NOT_FOUND");
  }

  if (input.displayName !== undefined) {
    const displayName = input.displayName.trim();

    user.displayName = displayName || null;
  }

  const updatedUser = await userRepository.save(user);

  return publicUser(updatedUser);
}
