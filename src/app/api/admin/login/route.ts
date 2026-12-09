import { z } from "zod";
import { adminConfigured, issueSession, sessionCookie } from "@/server/admin/session";
import { passkeyAttempt, PRIVATE } from "@/server/admin/http";
import { getBookingsDb } from "@/server/db/client";
import { isSameOrigin } from "@/server/http/same-origin";
import { siteUrl } from "@/server/site-url";

export const dynamic = "force-dynamic";

const Body = z.object({ passkey: z.string().min(1).max(512) });

const redirect = (location: string, headers: Record<string, string> = {}) =>
  new Response(null, { status: 303, headers: { Location: location, ...PRIVATE, ...headers } });

const text = (status: number, body: string, headers: Record<string, string> = {}) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", ...PRIVATE, ...headers } });

const TOO_MANY = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Too many tries · Bisaat Club</title></head><body style="font:16px/1.5 system-ui,sans-serif;max-width:32rem;margin:3rem auto;padding:0 20px;color:#2B1D15;background:#F3EBDD"><h1 style="color:#1F2A44">Too many tries</h1><p>That's 5 passkeys that didn't match in a minute. Wait a minute, then try again.</p><p><a href="/admin/login" style="color:#1F2A44;font-weight:700">Back to sign-in</a></p></body></html>`;

/** A form post (the sign-in page works without JavaScript) or JSON. */
async function readBody(request: Request): Promise<unknown> {
  const type = request.headers.get("content-type") ?? "";
  try {
    if (type.includes("application/json")) return await request.json();
    const form = await request.formData();
    return { passkey: form.get("passkey") };
  } catch {
    return null;
  }
}

/** Checks the passkey (5 failures a minute per IP), then sets the 12-hour session cookie and goes to /admin. */
export async function POST(request: Request): Promise<Response> {
  if (!adminConfigured()) return text(403, "Forbidden");
  if (!isSameOrigin(request, (await siteUrl()).origin)) return text(403, "Forbidden");
  const parsed = Body.safeParse(await readBody(request));
  if (!parsed.success) return redirect("/admin/login?e=1");

  const now = Date.now();
  let result: Awaited<ReturnType<typeof passkeyAttempt>>;
  try {
    result = await passkeyAttempt(await getBookingsDb(), request, parsed.data.passkey, now);
  } catch {
    // Without the database the limit cannot be counted, so nobody signs in
    console.error("admin/login: failed");
    return redirect("/admin/login?e=2");
  }
  if (!result.ok && result.reason === "limited") {
    return new Response(TOO_MANY, {
      status: 429,
      headers: { "Content-Type": "text/html; charset=utf-8", "Retry-After": String(result.retryAfterS), ...PRIVATE },
    });
  }
  if (!result.ok) return redirect("/admin/login?e=1");
  return redirect("/admin", { "Set-Cookie": sessionCookie(request, issueSession(now)) });
}
