import { z } from "zod";
import { adminGate, adminReply } from "@/server/admin/http";
import { jsonBody } from "@/server/bookings/http";
import { getBookingsDb } from "@/server/db/client";
import { updateMenuItem } from "@/server/menu/repository";

export const dynamic = "force-dynamic";

const Body = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    category: z.string().trim().max(40).optional(),
    price: z.string().trim().max(40).optional(),
    available: z.boolean().optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).length > 0, { message: "empty" });

/** The owner edits one item: its name, category, price or whether it is available. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const denied = await adminGate(request, { write: true });
  if (denied) return denied;
  const parsed = Body.safeParse(await jsonBody(request));
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? "body")))];
    return adminReply(400, { reason: "invalid", fields });
  }
  try {
    const { id } = await params;
    const ok = await updateMenuItem(await getBookingsDb(), id, parsed.data, Date.now());
    return ok ? adminReply(200, { ok: true }) : adminReply(404, { reason: "not-found" });
  } catch {
    console.error("admin/menu: update failed");
    return adminReply(503, { reason: "down" });
  }
}
