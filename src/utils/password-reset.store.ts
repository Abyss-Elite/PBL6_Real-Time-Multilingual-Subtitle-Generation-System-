
import { createHash, randomBytes } from "node:crypto";

interface PasswordResetRecord {
  userId: string;
  expiresAt: number;
}

const resetTokens = new Map<string, PasswordResetRecord>();

const TOKEN_TTL_MS = 15 * 60 * 1000;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createPasswordResetToken(userId: string): string {
  const token = randomBytes(32).toString("hex");

  resetTokens.set(hashToken(token), {
    userId,
    expiresAt: Date.now() + TOKEN_TTL_MS,
  });

  return token;
}

export function consumePasswordResetToken(
  token: string,
): string | null {
  const hashedToken = hashToken(token);
  const record = resetTokens.get(hashedToken);

  if (!record) {
    return null;
  }

  resetTokens.delete(hashedToken);

  if (record.expiresAt <= Date.now()) {
    return null;
  }

  return record.userId;
}
