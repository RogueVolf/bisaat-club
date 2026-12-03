import type { NextConfig } from "next";
import { SECURITY_HEADERS } from "./src/server/http/security-headers";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // How long the browser may reuse a page it prefetched (src/components/PrefetchPages.tsx prefetches in
    // full, which Next caches for `static`). Next's default is 5 minutes; 60 s keeps owner edits from
    // showing stale for longer than a minute. `dynamic` stays at Next's default of 0.
    staleTimes: { static: 60 },
  },
  async headers() {
    return [
      // The proxy (src/proxy.ts) skips static assets, so the static headers are also set here for every
      // path. The proxy still adds the per-request CSP, which does not belong in this static config.
      { source: "/:path*", headers: Object.entries(SECURITY_HEADERS).map(([key, value]) => ({ key, value })) },
      // /brand/* files are not content-hashed, so one day rather than immutable
      { source: "/brand/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
    ];
  },
};

export default nextConfig;
