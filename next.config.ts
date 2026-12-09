import type { NextConfig } from "next";
import { SECURITY_HEADERS } from "./src/server/http/security-headers";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // No React preloads in an HTTP Link header: the homepage's room-poster preloads carry media queries, which a
  // phone evaluates against a 980 px layout when they come in a header (before <meta name="viewport">) and so
  // fetched the wrong shape. As <link> tags in <head> they are read after the viewport. The font preload moves
  // into <head> with them, in the same first chunk of HTML.
  reactMaxHeadersLength: 0,
  // tesseract.js runs its OCR in a worker thread that it starts from a file path inside its own package, and that
  // worker loads the Tesseract WebAssembly from tesseract.js-core at run time. Bundling would break both, so it
  // stays a plain Node require. (sharp is on Next's built-in list already.)
  serverExternalPackages: ["tesseract.js"],
  // Files read at run time that the tracer cannot see: the bundled English model (src/server/bookings/ocr.ts),
  // the worker script and its dependencies, and the core WebAssembly. Only the screenshot route OCRs (the other
  // booking routes carry the files too; the glob is per route group).
  outputFileTracingIncludes: {
    // The off switch (src/server/bookings/open.ts) looks for the owner's QR on disk. On Vercel public/ is served
    // from the CDN and is not in the functions' files, so it is traced into every route.
    // The site's Book buttons (src/server/bookings/cta.ts) run the same check on every page.
    "/**": ["public/pay/upi-qr.png"],
    "/api/book/**": [
      "public/pay/upi-qr.png",
      "src/server/bookings/tessdata/eng.traineddata",
      "node_modules/tesseract.js/package.json",
      "node_modules/tesseract.js/src/**/*.js",
      "node_modules/tesseract.js-core/package.json",
      // tesseract.js 7.0.0 in Node passes a boolean where getCore expects an OEM, so it loads the full core (not
      // the -lstm one) in whichever of plain, SIMD or relaxed-SIMD the CPU supports: ship all six, not .wasm.js
      "node_modules/tesseract.js-core/tesseract-core{,-simd,-relaxedsimd}{,-lstm}.{js,wasm}",
      "node_modules/{bmp-js,is-url,regenerator-runtime,wasm-feature-detect,zlibjs}/**/*",
    ],
  },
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
      // Room posters (npm run posters): the same, so a return visit does not revalidate them before the first paint
      { source: "/posters/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
    ];
  },
};

export default nextConfig;
