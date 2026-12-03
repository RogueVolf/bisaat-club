# Load Speed Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Menu and footer taps show the new page at once, the homepage shows a picture of the room immediately, and the logo and icons get lighter, all without touching the CSP.

**Architecture:** A client `PrefetchPages` component on every page prefetches all routes when the browser is idle, and `[slug]/loading.tsx` covers early taps. Pre-rendered WebP posters of each zone, mode and shape sit behind the WebGL canvas. The pre-paint script picks the right poster through `html` data attributes, and the canvas fades in after its first frame. A committed load-measurement script provides before and after numbers.

**Tech Stack:** Next.js 16.4.6 App Router, React 19, sharp, Playwright, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-03-load-speed-design.md`

## Global Constraints

- **CSP:** `src/server/http/security-headers.ts` and `src/proxy.ts` are unchanged. Every inline script keeps the nonce.
- **Freshness:** no content stays stale on the client for more than 60 s.
- **Save-Data:** no prefetching when `navigator.connection?.saveData` is true or `effectiveType` is `"slow-2g"` or `"2g"`.
- **Look:** the loaded homepage looks the same as today.
- **Room code:** the `RoomRenderer` interface in `src/scene/types.ts` is unchanged.
- **Targets:**
  - simulated phone first content under 1.0 s on `/` and `/visit`;
  - logo file 8 KB or less;
  - each poster 40 KB or less.
- **Commits:** end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never commit `.env*` or `test-results/`.

## Review Focus

1. **Deep link with mode** (`/#lib-night`). The poster must be the lib night picture, never door day followed by a swap. Covered in Task 3's e2e.
2. **WebGL unavailable.** The poster stays and the "needs WebGL" note stays readable over it. Covered in Task 3's e2e (the existing no-WebGL test is extended).
3. **Tap before the prefetch has finished** (a slow phone). The loading state shows straight away, then the page. Covered in Task 2's e2e, which taps with prefetch disabled.
4. **Save-Data on.** Zero prefetch requests. Covered in Task 2's unit test of the gating function.
5. **The room sign still shows the logo.** It uses `SIGN_LOGO_URL` `/brand/logo.png` in `src/walkthrough/controller.ts:11`. Covered in Task 1: whatever file the header uses, the sign keeps a working texture, checked in e2e by no 404 for it.

---

### Task 1: Measurement script, lighter logo and icons

**Files:**
- Create: `scripts/measure-load.ts`
- Modify: `package.json` (`"measure:load": "tsx scripts/measure-load.ts"`), `scripts/make-icons.ts`, `src/components/Header.tsx`, `src/app/not-found.tsx` (logo src), `src/app/layout.tsx` (preload, if set there), `README.md` (scripts table)
- Replace: `public/brand/logo.png` with the new logo file; `src/app/icon.png` with the recompressed icon

**Interfaces:**
- `npm run measure:load [baseUrl]` (default `http://localhost:3200`) prints, per profile and page, the median of 3 runs of `ttfb`, `fcp`, `lcp`, `dcl` and `load` in ms. Pages: `/` and `/visit`.
  - phone: Pixel 5 viewport, latency 150 ms, 1.6 Mbps down, 750 kbps up, CPU ×4;
  - laptop: 1366×800, latency 40 ms, 10 Mbps down, 5 Mbps up, CPU ×1.
  - Base the script on the controller's prototype at `/private/tmp/claude-502/-Users-abrar-ahmed-Personal-bisaat-club/58914a70-cf8a-47c0-9421-7bf27e1e5373/scratchpad/perf.mjs`. It must refuse to run against `SITE_URL`, following `compare`'s old rule (explicit argument or `E2E_BASE_URL` only).
- Logo:
  - `make-icons.ts` gains `makeHeaderLogo()`. It writes the header logo at 2× display size (336×84) as WebP to `public/brand/logo.webp`, about 8 KB or less.
  - The header, the 404 page and the sign texture (`SIGN_LOGO_URL`) use it.
  - If WebP looks visibly worse at header size than the PNG, write an optimised PNG instead (palette, effort max) and keep the same ≤8 KB target.
  - Delete the old `logo.png` only once nothing references it.
- Icon: `icon.png` (512) is re-encoded with a palette at max compression, about 10 KB or less.

- [ ] **Step 1:** Write `scripts/measure-load.ts`. Run it against the production URL (`npm run measure:load https://bisaat-club.vercel.app`) and record the output as the BEFORE table in your report.
- [ ] **Step 2:** Write a failing test, `tests/unit/assets.test.ts`:
  - the header logo file is ≤ 8192 bytes;
  - `src/app/icon.png` is ≤ 10240 bytes;
  - every `/brand/...` path referenced in `src/` exists in `public/`.
- [ ] **Step 3:** Run `npx vitest run tests/unit/assets.test.ts`. Expected: FAIL.
- [ ] **Step 4:** Implement, regenerate the assets, and update the references.
- [ ] **Step 5:** Run `npm test && npm run typecheck && npm run lint && npm run build && npx playwright test tests/e2e/home.spec.ts`. Expected: PASS. Check the header at 390 and 1366 widths with a screenshot: the logo must be sharp.
- [ ] **Step 6:** Commit `perf: lighter header logo and icon; load measurement script`.

### Task 2: Background prefetch and instant loading state

**Files:**
- Create: `src/components/PrefetchPages.tsx` (client), `src/content/prefetch.ts` (pure gating), `src/app/[slug]/loading.tsx`
- Modify: `src/components/Stage.tsx` and `src/components/PageShell.tsx` (render `<PrefetchPages />`), `src/app/globals.css` (skeleton styles), `next.config.*` only if the router's client cache needs `staleTimes` to keep prefetched dynamic pages (cap at 60 s)
- Test: `tests/unit/content/prefetch.test.ts`, `tests/e2e/pages.spec.ts`

**Interfaces:**
- `shouldPrefetch(conn: { saveData?: boolean; effectiveType?: string } | undefined): boolean`. False for `saveData`, `"slow-2g"` and `"2g"`; true otherwise, including when undefined.
- `PrefetchPages` does the following:
  - after `load`, it calls `requestIdleCallback`, falling back to a 1500 ms timeout;
  - if `shouldPrefetch(navigator.connection)` allows it, it prefetches `/` and every `PAGE_SLUGS` path except the current one, using `useRouter().prefetch`;
  - for dynamic routes, it uses whatever option Next 16.4 needs so that a tap renders from the prefetch without another server round trip (read `node_modules/next/dist/docs/` on prefetching and `staleTimes`);
  - it renders nothing.
- `loading.tsx` renders the PageShell look:
  - the header and footer;
  - an `h1`-sized placeholder bar with `aria-busy="true"` and the visually hidden text "Loading";
  - night mode through the existing variables;
  - no layout jump when the real page arrives.

- [ ] **Step 1: Write failing tests.**
  - unit: `shouldPrefetch` with `{saveData:true}` gives false; `{effectiveType:"2g"}` false; `{effectiveType:"slow-2g"}` false; `{effectiveType:"4g"}` true; `undefined` true.
  - e2e on a production build:
    - (a) open `/`, wait until the network is idle plus 2 s. Record requests, open the menu and tap "Prices". The `h1` reads the prices heading within 300 ms of the tap, and no request to `/prices` (RSC or document) is made after the tap.
    - (b) with prefetch blocked (route `**/prices*` requests delayed 1.5 s and tap immediately after load), the `[aria-busy="true"]` loading element is visible before the heading.
    - (c) `/visit` → footer "Library" link behaves like (a).
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test && npm run typecheck && npm run lint && npm run build && npm run test:e2e`. Expected: PASS.
- [ ] **Step 5:** Commit `perf: prefetch pages in the background and show an instant loading state`.

### Task 3: Room posters behind the canvas

**Files:**
- Create: `scripts/make-posters.ts`, `public/posters/<zone>-<mode>-<shape>.webp` (6 zones × day/night × portrait/landscape = 24 files)
- Modify:
  - `package.json` (`"posters": "tsx scripts/make-posters.ts"`)
  - `src/walkthrough/deep-link.ts` (`MODE_BOOT_SCRIPT` also sets `html.dataset.zone`)
  - `src/walkthrough/controller.ts` (marks the canvas ready after the first rendered frame; keeps `data-zone` in step on walks only if needed for the no-WebGL case, otherwise leaves it)
  - `src/app/globals.css`
  - `README.md`
- Test: `tests/unit/walkthrough/deep-link.test.ts`, `tests/unit/posters.test.ts`, `tests/e2e/home.spec.ts`

**Interfaces:**
- **Boot script.**
  - It sets `document.documentElement.dataset.zone` to the hash's first part when it matches `^[a-z][a-z0-9]*$`, and to `"door"` otherwise.
  - CSS only has rules for known zone ids, and any other value shows the door poster, which matches `parseDeepLink`'s "unknown → door".
  - The parity test in `deep-link.test.ts` gains the zone: for every hash case, the boot script's zone equals `parseDeepLink(...).zone ?? "door"` for known ids.
- **Posters.**
  - `make-posters.ts` serves a production build on port 3200, or takes a URL. For each zone and mode it opens `/#<zone>-<mode>` in Chromium with WebGL (swiftshader or GPU) and waits for the canvas-ready marker.
  - It screenshots only `#view`, with hotspots and the hint hidden, at portrait 390×520 at 2× and landscape 1280×720 at 1×.
  - It encodes with sharp WebP at a quality that keeps each file ≤ 40 KB.
- **CSS.**
  - `#view` gets the poster as `background-image` with `background-size: cover`, chosen by `html[data-zone][data-mode]`.
  - Portrait versus landscape follows `@media (orientation: landscape)`, plus the desktop rule.
  - `#gl` starts with `opacity: 0` and gets `opacity: 1` with a 200 ms transition when the controller sets `data-ready` on it. Reduced motion means no transition.
  - With WebGL unavailable, the poster stays and `#nogl` stays readable over it, so its background needs to be translucent ink.
- **Preload.** The homepage `<head>` preloads the door poster for the visitor's shape with `fetchpriority="high"` and `media` queries. Other zones rely on CSS. Ruling: a deep link to another zone loads its poster through CSS a moment later, which is acceptable.

- [ ] **Step 1: Write failing tests.**
  - unit `posters.test.ts`: all 24 files exist, and each is ≤ 40960 bytes.
  - deep-link parity with zone.
  - e2e:
    - (a) `/#lib-night` before WebGL is ready (block the renderer by delaying the main chunk): the computed `background-image` of `#view` contains `lib-night`;
    - (b) after load, `#gl` has `data-ready` and opacity 1;
    - (c) the no-WebGL test also asserts that the `#view` background contains `door-` and that `#nogl` is visible.
- [ ] **Step 2:** Run the tests. Expected: FAIL.
- [ ] **Step 3:** Implement and run `npm run posters`. Read at least door-day-portrait, lib-night-portrait and race-day-landscape, and check they match the live room.
- [ ] **Step 4:** Run `npm test && npm run typecheck && npm run lint && npm run build && npm run test:e2e && npm run measure:iphone`. Expected: PASS, with budgets met. Then run `npm run measure:load` against the local production build and record the AFTER table. Phone first content on `/` and `/visit` should be under 1000 ms.
- [ ] **Step 5:** README: add the `posters` and `measure:load` scripts to the table, plus a line under "Swapping the scene" and seeding: rerun `npm run posters` after changing the room or the seed poses.
- [ ] **Step 6:** Commit `perf: show a picture of the room before the live view is ready`.

## Release

After the final review: merge `load-speed` into `main` and push (the owner approved). Then run `npm run measure:load https://bisaat-club.vercel.app` and compare with the BEFORE table.
