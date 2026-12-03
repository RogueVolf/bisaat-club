"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import type { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";
import { PAGE_SLUGS } from "@/content/pages";
import { shouldPrefetch, type ConnectionHint } from "@/content/prefetch";

const PATHS = ["/", ...PAGE_SLUGS.map((slug) => `/${slug}`)];

/**
 * Every page is dynamic (the CSP nonce reads the request headers), and the menu's links sit in a closed
 * dialog, so Next never prefetches them by itself and a tap waits a full server round trip. Once the page
 * has loaded and the browser is idle, this prefetches every other page in full, so a tap renders from the
 * client cache. A full prefetch (not Next's default "auto", which for a dynamic page with a loading.tsx
 * stops at the loading state) is what lets the tap skip the server. The cache keeps it for
 * experimental.staleTimes.static, capped at 60 s in next.config.ts; after that a tap fetches again.
 */
export function PrefetchPages() {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: ConnectionHint }).connection;
    if (!shouldPrefetch(conn)) return;
    let cancelIdle = () => {};
    const run = () => {
      // "full" is PrefetchKind.FULL; the enum lives in a Next internal module, so only its type is imported.
      for (const path of PATHS) if (path !== pathname) router.prefetch(path, { kind: "full" as PrefetchKind });
    };
    const whenIdle = () => {
      if ("requestIdleCallback" in window) {
        const id = requestIdleCallback(run);
        cancelIdle = () => cancelIdleCallback(id);
      } else {
        const id = setTimeout(run, 1500);
        cancelIdle = () => clearTimeout(id);
      }
    };
    if (document.readyState === "complete") whenIdle();
    else window.addEventListener("load", whenIdle, { once: true });
    return () => {
      window.removeEventListener("load", whenIdle);
      cancelIdle();
    };
  }, [router, pathname]);
  return null;
}
