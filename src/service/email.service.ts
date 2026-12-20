import nodemailer from "nodemailer";

function getRequiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

function createTransport() {
  const host = getRequiredEnv("SMTP_HOST");
  const user = getRequiredEnv("SMTP_USER");
  const pass = getRequiredEnv("SMTP_PASS");
  const port = Number(process.env.SMTP_PORT || 587);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_PORT must be a valid port number");
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: process.env.SMTP_SECURE === "true" || port === 465,
    auth: { user, pass },
  });
}

function frontendUrl(path: string, token: string): string {
  const baseUrl = (process.env.FRONTEND_URL || process.env.CORS_ORIGIN || "http://localhost:3001")
    .replace(/\/$/, "");
  return `${baseUrl}/${path}?token=${encodeURIComponent(token)}`;
}

async function sendActionEmail(
  to: string,
  subject: string,
  heading: string,
  actionText: string,
  url: string,
  expiration: string,
): Promise<void> {
  const from = process.env.SMTP_FROM?.trim() || getRequiredEnv("SMTP_USER");
  const safeUrl = url.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

  await createTransport().sendMail({
    from,
    to,
    subject,
    text: `${heading}\n\n${actionText}: ${url}\n\nThis link expires in ${expiration}. If you did not request this, ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;line-height:1.6"><h2>${heading}</h2><p>${actionText}</p><p><a href="${safeUrl}" style="display:inline-block;padding:12px 20px;background:#2563eb;color:#fff;text-decoration:none;border-radius:6px">Continue</a></p><p>Or copy this link into your browser:</p><p><a href="${safeUrl}">${safeUrl}</a></p><p>This link expires in ${expiration}. If you did not request this, ignore this email.</p></div>`,
  });
}

export function sendVerificationEmail(to: string, token: string): Promise<void> {
  return sendActionEmail(
    to,
    "Activate your PBL6 account",
    "Confirm your email address",
    "Activate your account",
    frontendUrl("verify-email", token),
    "24 hours",
  );
}

export function sendPasswordResetEmail(to: string, token: string): Promise<void> {
  return sendActionEmail(
    to,
    "Reset your PBL6 password",
    "Password reset requested",
    "Choose a new password",
    frontendUrl("reset-password", token),
    "15 minutes",
  );
}
