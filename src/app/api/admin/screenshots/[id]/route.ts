import { adminGate, PRIVATE } from "@/server/admin/http";
import { OBJECT_ID } from "@/server/bookings/http";
import { getById } from "@/server/bookings/repository";
import { getScreenshot } from "@/server/bookings/screenshots";
import { getBookingsDb } from "@/server/db/client";

export const dynamic = "force-dynamic";

const notFound = () => new Response("Not Found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", ...PRIVATE } });

/** Streams a booking's payment screenshot from private storage to the signed-in owner. */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const denied = await adminGate(request, { write: false });
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!OBJECT_ID.test(id)) return notFound();
  try {
    const booking = await getById(await getBookingsDb(), id);
    if (!booking?.screenshotPath) return notFound();
    const shot = await getScreenshot(booking.screenshotPath);
    if (!shot) return notFound();
    const body = Buffer.isBuffer(shot.body) ? new Uint8Array(shot.body) : shot.body;
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": shot.contentType,
        "Content-Disposition": "inline",
        "Cross-Origin-Resource-Policy": "same-origin",
        ...PRIVATE,
      },
    });
  } catch {
    console.error("admin/screenshot: failed");
    return new Response("Unavailable", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", ...PRIVATE } });
  }
}
