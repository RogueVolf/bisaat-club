/**
 * Page-load measurement: median of 3 runs of ttfb, fcp, lcp, dcl and load per profile and page.
 *
 *   npm run measure:load [baseUrl]      (default http://localhost:3200, or E2E_BASE_URL)
 *
 * The URL comes only from the explicit argument or E2E_BASE_URL, never SITE_URL, so a stray production
 * SITE_URL cannot send the script at the wrong host. Chromium runs with software WebGL (swiftshader).
 */
import { chromium, devices, type BrowserContextOptions } from "@playwright/test";

type Profile = {
  ctx: BrowserContextOptions;
  net: { latency: number; downloadThroughput: number; uploadThroughput: number };
  cpu: number;
};

const BASE = (process.argv[2] ?? process.env.E2E_BASE_URL ?? "http://localhost:3200").replace(/\/$/, "");
const PAGES = ["/", "/visit"];
const KEYS = ["ttfb", "fcp", "lcp", "dcl", "load"] as const;

const profiles: Record<string, Profile> = {
  phone: {
    ctx: { ...devices["Pixel 5"] },
    net: { latency: 150, downloadThroughput: (1.6e6) / 8, uploadThroughput: 750e3 / 8 },
    cpu: 4,
  },
  laptop: {
    ctx: { viewport: { width: 1366, height: 800 } },
    net: { latency: 40, downloadThroughput: 10e6 / 8, uploadThroughput: 5e6 / 8 },
    cpu: 1,
  },
};

declare global {
  interface Window { __lcp: number }
}

async function main() {
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  console.log(`Base: ${BASE}`);
  for (const [name, p] of Object.entries(profiles)) {
    for (const path of PAGES) {
      const runs: Record<(typeof KEYS)[number], number>[] = [];
      for (let i = 0; i < 3; i++) {
        const ctx = await browser.newContext(p.ctx);
        const page = await ctx.newPage();
        const cdp = await ctx.newCDPSession(page);
        await cdp.send("Network.enable");
        await cdp.send("Network.emulateNetworkConditions", { offline: false, ...p.net });
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: p.cpu });
        await page.addInitScript(() => {
          window.__lcp = 0;
          new PerformanceObserver((l) => {
            for (const e of l.getEntries()) window.__lcp = e.startTime;
          }).observe({ type: "largest-contentful-paint", buffered: true });
        });
        const t0 = Date.now();
        await page.goto(BASE + path, { waitUntil: "load" });
        const load = Date.now() - t0;
        await page.waitForTimeout(1500);
        const m = await page.evaluate(() => {
          const n = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
          const fcp = performance.getEntriesByName("first-contentful-paint")[0];
          return {
            ttfb: Math.round(n.responseStart),
            fcp: Math.round(fcp?.startTime ?? -1),
            lcp: Math.round(window.__lcp),
            dcl: Math.round(n.domContentLoadedEventEnd),
          };
        });
        runs.push({ ...m, load });
        await ctx.close();
      }
      const med = (k: (typeof KEYS)[number]) => runs.map((r) => r[k]).sort((a, b) => a - b)[1];
      console.log(name.padEnd(7), path.padEnd(7), KEYS.map((k) => `${k}=${med(k)}ms`).join(" "));
    }
  }
  await browser.close();
}

void main();
