import { adminGate, adminReply } from "@/server/admin/http";
import { getBookingsDb } from "@/server/db/client";
import { removeMenuItem } from "@/server/menu/repository";

export const dynamic = "force-dynamic";

/** The owner removes one item from the Food & Drinks list. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const denied = await adminGate(request, { write: true });
  if (denied) return denied;
  try {
    const { id } = await params;
    const ok = await removeMenuItem(await getBookingsDb(), id);
    return ok ? adminReply(200, { ok: true }) : adminReply(404, { reason: "not-found" });
  } catch {
    console.error("admin/menu: delete failed");
    return adminReply(503, { reason: "down" });
  }
}
