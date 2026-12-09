/**
 * CSRF check for writes: the request's Origin header must be exactly the site's origin. A missing Origin is
 * rejected (every browser sends it on a cross-origin or same-origin POST from fetch).
 */
export function isSameOrigin(req: Request, siteOrigin: string): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  let site: string;
  try {
    site = new URL(siteOrigin).origin;
  } catch {
    return false;
  }
  return site !== "null" && origin === site;
}
