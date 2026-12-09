import "server-only";
import { existsSync } from "node:fs";
import path from "node:path";
import { encryptionKeyConfigured } from "@/server/crypto/field-encryption";
import { bookingsConfigured } from "@/server/db/client";
import { screenshotsConfigured } from "./screenshots";

/** Where the owner puts the club's UPI QR. Served at /pay/upi-qr.png. */
export const QR_PUBLIC_PATH = "/pay/upi-qr.png";

/**
 * The off switch, checked per request: online booking is on only with its database user, the encryption key for
 * customer data, somewhere to keep screenshots, and the owner's QR in public/pay/. Email is optional: without
 * Gmail set up, bookings still work and every email is marked skipped (the owner sees bookings at /admin). A
 * production deployment missing any of them reports booking unavailable rather than failing part way.
 * next.config.ts traces the QR into the booking functions, so the file check also holds on Vercel, where
 * public/ is otherwise served from the CDN only.
 */
export function bookingOpen(): boolean {
  return (
    bookingsConfigured() &&
    encryptionKeyConfigured() &&
    screenshotsConfigured() &&
    existsSync(path.join(process.cwd(), "public", QR_PUBLIC_PATH))
  );
}
