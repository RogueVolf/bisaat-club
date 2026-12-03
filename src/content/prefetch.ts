// No `server-only` import: the client prefetcher and its tests share this module.

/** The parts of `navigator.connection` (Network Information API) the prefetch decision reads. */
export type ConnectionHint = { saveData?: boolean; effectiveType?: string };

/**
 * Whether to prefetch the other pages in the background. Not when the visitor asked to save data or the
 * connection is 2G or slower; yes otherwise, including browsers that do not report a connection (Safari).
 */
export function shouldPrefetch(conn: ConnectionHint | undefined): boolean {
  if (!conn) return true;
  if (conn.saveData) return false;
  return conn.effectiveType !== "slow-2g" && conn.effectiveType !== "2g";
}
