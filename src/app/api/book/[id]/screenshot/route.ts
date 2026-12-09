import { amountSeen, findUpiRef } from "@/booking/upi-ref";
import { checkHoldProof, checkOrigin, clientKey, limit, OBJECT_ID, reply } from "@/server/bookings/http";
import { readPaymentText } from "@/server/bookings/ocr";
import { bookingOpen } from "@/server/bookings/open";
import { attachScreenshot, getById } from "@/server/bookings/repository";
import { InvalidImageError, MAX_SCREENSHOT_BYTES, normalizeScreenshot, putScreenshot } from "@/server/bookings/screenshots";
import { getBookingsDb } from "@/server/db/client";

export const dynamic = "force-dynamic";
// OCR can take several seconds on a cold function
export const maxDuration = 60;

/** Multipart overhead allowance on top of the image itself. */
const MAX_BODY = MAX_SCREENSHOT_BYTES + 64 * 1024;

const invalidImage = () => reply(400, { reason: "invalid-image" });

/** OCR is best effort: any failure (a timeout, a worker stopped by another request) reads as no text. */
async function ocrText(image: Buffer): Promise<string> {
  try {
    return await readPaymentText(image);
  } catch {
    return "";
  }
}

/**
 * Takes the payment screenshot: checks and re-encodes it, stores it privately, reads the transaction ID with
 * OCR, and records it on the booking. Returns only the ID found (or null), never the text read.
 */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  if (!bookingOpen()) return reply(503, { reason: "off" });
  const denied = await checkOrigin(request);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!OBJECT_ID.test(id)) return reply(404, { reason: "not-found" });
  const noProof = checkHoldProof(request, id);
  if (noProof) return noProof;
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return invalidImage();

  let db;
  try {
    db = await getBookingsDb();
    const limited = await limit(db, "screenshot", clientKey(request), 10);
    if (limited) return limited;
  } catch {
    console.error("book/screenshot: database unavailable");
    return reply(503, { reason: "down" });
  }

  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return invalidImage();
  }
  if (!(file instanceof Blob) || file.size > MAX_SCREENSHOT_BYTES) return invalidImage();

  let webp: Buffer;
  try {
    webp = await normalizeScreenshot(Buffer.from(await file.arrayBuffer()));
  } catch (e) {
    if (e instanceof InvalidImageError) return invalidImage();
    throw e;
  }

  try {
    const booking = await getById(db, id);
    if (!booking) return reply(404, { reason: "not-found" });
    if (booking.status === "confirmed" || booking.status === "reversed") return reply(409, { reason: "already" });
    if (booking.flags.includes("late-payment")) return reply(409, { reason: "taken-late" });

    let path: string | null = null;
    try {
      path = await putScreenshot(id, webp);
    } catch {
      console.error(`bookings: screenshot for ${booking.ref} could not be stored`);
    }
    const text = await ocrText(webp);
    const ref = findUpiRef(text);
    await attachScreenshot(db, id, path, { ref, amountSeen: amountSeen(text, booking.amount) });
    return reply(200, { ref });
  } catch {
    console.error("book/screenshot: failed");
    return reply(503, { reason: "down" });
  }
}
