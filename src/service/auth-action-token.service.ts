import { createHash, randomBytes } from "node:crypto";
import { AppDataSource } from "../config/data-source";
import {
  AuthActionToken,
  type AuthActionTokenPurpose,
} from "../entities/auth-action-token.entity";

const tokenRepository = AppDataSource.getRepository(AuthActionToken);

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function issueAuthActionToken(
  userId: string,
  purpose: AuthActionTokenPurpose,
  ttlMs: number,
): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await tokenRepository.delete({ userId, purpose });
  await tokenRepository.save({
    tokenHash: hashToken(token),
    userId,
    purpose,
    expiresAt: new Date(Date.now() + ttlMs),
  });
  return token;
}

export async function consumeAuthActionToken(
  token: string,
  purpose: AuthActionTokenPurpose,
): Promise<string | null> {
  const tokenHash = hashToken(token);
  const record = await tokenRepository.findOne({
    where: { tokenHash, purpose },
  });

  if (!record || record.expiresAt.getTime() <= Date.now()) {
    if (record) await tokenRepository.delete({ tokenHash, purpose });
    return null;
  }

  const deletion = await tokenRepository.delete({ tokenHash, purpose });
  return deletion.affected ? record.userId : null;
}

export async function revokeAuthActionTokens(
  userId: string,
  purpose: AuthActionTokenPurpose,
): Promise<void> {
  await tokenRepository.delete({ userId, purpose });
}
