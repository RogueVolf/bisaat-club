import { randomBytes } from "node:crypto";

/**
 * Throwaway admin secrets for one e2e run, made once in the runner and kept on process.env so every worker
 * (which re-evaluates this module) sees the same values. Never written anywhere; never real secrets.
 */
export const ADMIN_PASSKEY = (process.env.E2E_ADMIN_PASSKEY ||= randomBytes(24).toString("base64url"));
export const ADMIN_SESSION_SECRET = (process.env.E2E_ADMIN_SESSION_SECRET ||= randomBytes(32).toString("base64url"));
