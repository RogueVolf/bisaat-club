import { z } from "zod";
import { adminGate, adminReply, passkeyAttempt } from "@/server/admin/http";
import { jsonBody, OBJECT_ID } from "@/server/bookings/http";
import { reverseBooking } from "@/server/bookings/repository";
import { getBookingsDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

const Body = z
  .object({
    passkey: z.string().min(1).max(512),
    reason: z.string().max(200).optional(),
  })
  .strict();

/**
 * Reverses a held or confirmed booking: kept as `reversed`, its hours freed, no email to the customer. The owner
 * re-enters the passkey, which counts towards the sign-in limit.
 */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const denied = await adminGate(request, { write: true });
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!OBJECT_ID.test(id)) return adminReply(404, { reason: "not-found" });
  const parsed = Body.safeParse(await jsonBody(request));
  if (!parsed.success) return adminReply(400, { reason: "invalid" });

  try {
    const db = await getBookingsDb();
    const now = Date.now();
    const check = await passkeyAttempt(db, request, parsed.data.passkey, now);
    if (!check.ok) {
      return check.reason === "limited"
        ? adminReply(429, { reason: "rate-limit" }, { "Retry-After": String(check.retryAfterS) })
        : adminReply(403, { reason: "passkey" });
    }
    const r = await reverseBooking(db, id, parsed.data.reason, now);
    return r.ok ? adminReply(200, { ok: true }) : adminReply(409, { reason: "not-reversible" });
  } catch {
    console.error("admin/reverse: failed");
    return adminReply(503, { reason: "down" });
  }
}
