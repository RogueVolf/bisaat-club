import { NextResponse, type NextRequest } from "next/server";
import { clientIp } from "@/server/http/client-ip";
import { createRateLimiter, type RateLimiter } from "@/server/http/rate-limit";
import { buildCsp, SECURITY_HEADERS } from "@/server/http/security-headers";

interface ProxyDeps {
  limiter: RateLimiter;
  isDev: boolean;
}

function withSecurityHeaders<T extends Response>(res: T): T {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.headers.set(k, v);
  return res;
}

/** Canonical form of a request path for deny/route checks. Returns null if undecodable. */
export function normalizePath(pathname: string): string | null {
  let p = pathname;
  try {
    for (let i = 0; i < 3; i++) {
      const d = decodeURIComponent(p);
      if (d === p) break;
      p = d;
    }
  } catch {
    return null;
  }
  const out: string[] = [];
  for (const raw of p.split("/")) {
    const seg = raw.replace(/;.*$/, "").replace(/[.\s]+$/, "");
    if (raw === ".") continue;
    if (raw === "..") {
      out.pop();
      continue;
    }
    if (seg !== "") out.push(seg);
  }
  return ("/" + out.join("/")).toLowerCase();
}

/** Over HTTPS, either directly or behind a TLS-terminating proxy. A spoofed header can only add a stricter directive. */
function arrivedOverHttps(request: NextRequest): boolean {
  if (request.nextUrl.protocol === "https:") return true;
  const proto = request.headers.get("x-forwarded-proto") ?? "";
  return proto.split(",").some((p) => p.trim().toLowerCase() === "https");
}

function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

const OBJECT_ID = "[0-9a-f]{24}";

/** The only non-GET API routes, as normalized (lowercase) paths. Everything else answers 405. */
const WRITE_ROUTES: RegExp[] = [
  /^\/api\/book\/hold$/,
  new RegExp(`^/api/book/${OBJECT_ID}/(?:screenshot|confirm)$`),
  /^\/api\/admin\/(?:login|logout|bookings|menu)$/,
  new RegExp(`^/api/admin/bookings/${OBJECT_ID}/reverse$`),
  new RegExp(`^/api/admin/menu/${OBJECT_ID}$`),
  new RegExp(`^/api/admin/menu/${OBJECT_ID}/delete$`),
  /^\/api\/jobs\/tick$/,
];

function writeAllowed(method: string, path: string): boolean {
  return method === "POST" && WRITE_ROUTES.some((r) => r.test(path));
}

/** The owner page exists only when both of its secrets are configured: passkey 8+ characters, secret 16+ (as session.ts). */
function adminEnabled(): boolean {
  const len = (v: string | undefined) => v?.trim().length ?? 0;
  return len(process.env.ADMIN_PASSKEY) >= 8 && len(process.env.ADMIN_SESSION_SECRET) >= 16;
}

export function createProxy({ limiter, isDev }: ProxyDeps) {
  return function handle(request: NextRequest): NextResponse {
    const lower = normalizePath(request.nextUrl.pathname);
    if (lower === null) {
      return withSecurityHeaders(new NextResponse("Bad Request", { status: 400 }));
    }
    const method = request.method.toUpperCase();

    if ((lower === "/admin" || lower.startsWith("/admin/")) && !adminEnabled()) {
      return withSecurityHeaders(
        new NextResponse("Forbidden", {
          status: 403,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        }),
      );
    }

    const isApi = lower === "/api" || lower.startsWith("/api/");
    if (isApi) {
      if (method !== "GET" && method !== "HEAD" && !writeAllowed(method, lower)) {
        return withSecurityHeaders(
          new NextResponse("Method Not Allowed", {
            status: 405,
            headers: { Allow: "GET, HEAD" },
          }),
        );
      }
      const result = limiter.hit(clientIp(request.headers));
      if (!result.ok) {
        return withSecurityHeaders(
          new NextResponse("Too Many Requests", {
            status: 429,
            headers: { "Retry-After": String(result.retryAfterS) },
          }),
        );
      }
    }

    const nonce = newNonce();
    const csp = buildCsp(nonce, { isDev, https: arrivedOverHttps(request) });
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-nonce", nonce);
    requestHeaders.set("Content-Security-Policy", csp);
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    res.headers.set("Content-Security-Policy", csp);
    return withSecurityHeaders(res);
  };
}

const parsedLimit = Number.parseInt(process.env.RATE_LIMIT_PER_MINUTE ?? "", 10);
const limiter = createRateLimiter({
  limit: Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 60,
  windowMs: 60_000,
});

export const proxy = createProxy({
  limiter,
  isDev: process.env.NODE_ENV !== "production",
});

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|brand/|posters/|games/).*)",
  ],
};
