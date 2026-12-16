import { z } from "zod";
import { adminGate, adminReply } from "@/server/admin/http";
import { jsonBody } from "@/server/bookings/http";
import { getBookingsDb } from "@/server/db/client";
import { addMenuItem } from "@/server/menu/repository";

export const dynamic = "force-dynamic";

const Body = z
  .object({
    name: z.string().trim().min(1).max(80),
    category: z.string().trim().max(40).optional().transform((v) => v ?? ""),
    price: z.string().trim().max(40).optional().transform((v) => v ?? ""),
    available: z.boolean().optional().transform((v) => v ?? true),
  })
  .strict();

/** The owner adds a Food & Drinks item; it is available by default and sits at the end of the list. */
export async function POST(request: Request): Promise<Response> {
  const denied = await adminGate(request, { write: true });
  if (denied) return denied;
  const parsed = Body.safeParse(await jsonBody(request));
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((i) => String(i.path[0] ?? "body")))];
    return adminReply(400, { reason: "invalid", fields });
  }
  try {
    const id = await addMenuItem(await getBookingsDb(), parsed.data, Date.now());
    return adminReply(201, { id });
  } catch {
    console.error("admin/menu: add failed");
    return adminReply(503, { reason: "down" });
  }
}
