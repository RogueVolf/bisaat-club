import { clearSessionCookie } from "@/server/admin/session";
import { PRIVATE } from "@/server/admin/http";
import { isSameOrigin } from "@/server/http/same-origin";
import { siteUrl } from "@/server/site-url";

export const dynamic = "force-dynamic";

/** Clears the session cookie and goes back to the sign-in page. */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request, (await siteUrl()).origin)) {
    return new Response("Forbidden", { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8", ...PRIVATE } });
  }
  return new Response(null, {
    status: 303,
    headers: { Location: "/admin/login", "Set-Cookie": clearSessionCookie(request), ...PRIVATE },
  });
}
