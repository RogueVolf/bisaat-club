import "server-only";

/**
 * Whether the local .data/ stand-ins for Blob storage and Gmail may be used: always outside production, and in
 * a local production build only when it opts in with BOOKINGS_LOCAL_STANDINS=1 (the e2e server does). Never on
 * any Vercel deployment (VERCEL or VERCEL_ENV set), whatever the variable says.
 */
export function localStandInsAllowed(): boolean {
  if (process.env.NODE_ENV !== "production") return true;
  return !process.env.VERCEL && !process.env.VERCEL_ENV && process.env.BOOKINGS_LOCAL_STANDINS === "1";
}
