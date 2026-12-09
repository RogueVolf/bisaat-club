// The app must run behind exactly one trusted reverse proxy or platform edge that overwrites or
// appends x-forwarded-for with the real client IP (and sets x-forwarded-proto). Only the rightmost
// entry is trusted; everything to its left is client-controlled. Do not expose the app directly:
// Next only fills x-forwarded-for with `??=`, so a directly connected client could set the
// rightmost entry itself and bypass the limit.
export function clientIp(headers: Headers): string {
  const parts = headers.get("x-forwarded-for")?.split(",") ?? [];
  const fwd = parts[parts.length - 1]?.trim();
  return fwd || headers.get("x-real-ip")?.trim() || "unknown";
}
