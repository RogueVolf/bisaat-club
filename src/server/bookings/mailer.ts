import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import nodemailer, { type Transporter } from "nodemailer";
import { ConfigError } from "@/server/errors";
import { localStandInsAllowed } from "./standins";

export type MailMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: { filename: string; content: Buffer; contentType: string }[];
};

const OUTBOX = ".data/outbox";
const gmailUser = () => process.env.GMAIL_USER?.trim() ?? "";
const gmailPassword = () => process.env.GMAIL_APP_PASSWORD?.trim() ?? "";
const gmailConfigured = () => Boolean(gmailUser() && gmailPassword());
// "production" here means no local stand-in: a real production server (see standins.ts)
const production = () => !localStandInsAllowed();

/** Mail can be sent: Gmail credentials, or the file stand-in outside production. */
export function mailConfigured(): boolean {
  return gmailConfigured() || !production();
}

// One transporter per server instance; the connection is reused between sends.
let transporter: Transporter | null = null;
function getTransporter(): Transporter {
  transporter ??= nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    // A hung SMTP connection must not stall the scheduled run.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 10_000,
    auth: { user: gmailUser(), pass: gmailPassword() },
  });
  return transporter;
}

/** Test hook: drops the cached transporter. */
export function resetMailer(): void {
  transporter = null;
}

// A test seam rather than an env var: a dynamic path from the environment makes the build trace the whole project.
let outboxOverride: string | null = null;
/** Test hook: where the file stand-in writes (never used in production). */
export function setOutboxDir(dir: string | null): void {
  outboxOverride = dir;
}

/**
 * Sends through Gmail SMTP. Outside production with no Gmail env it writes the message as JSON to
 * `.data/outbox/` instead (`setOutboxDir` moves it, for tests). In production
 * without Gmail env it throws ConfigError, never a silent drop.
 */
export async function sendMail(msg: MailMessage): Promise<void> {
  if (gmailConfigured()) {
    await getTransporter().sendMail({
      from: `"Bisaat Club" <${gmailUser()}>`,
      to: msg.to,
      subject: msg.subject,
      text: msg.text,
      html: msg.html,
      attachments: msg.attachments,
    });
    return;
  }
  if (production()) throw new ConfigError("GMAIL_USER and GMAIL_APP_PASSWORD are not set");
  const dir = !production() && outboxOverride ? outboxOverride : path.join(process.cwd(), OUTBOX);
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `${Date.now()}-${randomBytes(4).toString("hex")}.json`);
  const attachments = msg.attachments?.map((a) => ({
    filename: a.filename,
    contentType: a.contentType,
    base64: a.content.toString("base64"),
  }));
  await writeFile(file, JSON.stringify({ ...msg, attachments }, null, 2));
}
