import { createHash, timingSafeEqual } from "node:crypto";
import { runTick } from "@/server/bookings/tick";
import { ConfigError } from "@/server/errors";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;
const reply = (status: number, body: object) => Response.json(body, { status, headers: NO_STORE });

/** Constant-time: both sides are hashed to equal length first. */
function tokenMatches(given: string, secret: string): boolean {
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(secret).digest();
  return timingSafeEqual(a, b);
}

async function handle(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret) return reply(503, { error: "unavailable" });
  const header = request.headers.get("authorization") ?? "";
  const given = /^Bearer (.+)$/.exec(header)?.[1] ?? "";
  if (!tokenMatches(given, secret)) return reply(401, { error: "unauthorized" });
  try {
    return reply(200, await runTick(Date.now()));
  } catch (e) {
    console.error("jobs/tick: run failed");
    return reply(e instanceof ConfigError ? 503 : 500, { error: "failed" });
  }
}

export const GET = handle;
export const POST = handle;
