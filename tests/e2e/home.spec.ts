import { expect, test } from "@playwright/test";
import { SEED } from "../../src/content/seed";

// The server reads the local database, which may still hold the phase 2 WhatsApp button; both are valid.
const BUTTONS = [
  { href: SEED.settings.bookingUrl, label: SEED.settings.bookingLabel },
  { href: "https://wa.me/919945205694", label: "Book on WhatsApp" },
];

test("home renders the canvas, title and booking link", async ({ page }) => {
  await page.goto("/");
  const gl = page.locator("canvas#gl");
  await expect(gl).toBeVisible();
  const box = await gl.boundingBox();
  expect(box!.width).toBeGreaterThan(0);
  expect(box!.height).toBeGreaterThan(0);
  await expect(page.locator("#title")).toHaveText("Play. Read. Stay.");
  const href = await page.locator("#book").getAttribute("href");
  const button = BUTTONS.find((b) => b.href === href);
  expect(button, `unexpected Book href ${href}`).toBeTruthy();
  await expect(page.locator("#book")).toHaveText(button!.label);
});

test("deep link #lib shows the reading room", async ({ page }) => {
  await page.goto("/#lib");
  await expect(page.locator("#title")).toHaveText("Reading room");
});

test("deep link #lib-night sets night mode", async ({ page }) => {
  await page.goto("/#lib-night");
  await expect(page.locator("html")).toHaveAttribute("data-mode", "night");
});

test("tapping Next room walks to the PS5 corner", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#title")).toHaveText("Play. Read. Stay.");
  await page.locator("#next").tap();
  await expect(page.locator("#title")).toHaveText("PS5 corner");
});

test("without WebGL the fallback shows and the sheet still has text", async ({ page }) => {
  await page.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      if (/webgl/i.test(type)) return null;
      return (orig as (...a: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof orig;
  });
  await page.goto("/");
  await expect(page.locator("#nogl")).toBeVisible();
  await expect(page.locator("#title")).toHaveText("Play. Read. Stay.");
  await expect(page.locator("#body")).toContainText("free library on one floor");
  await expect(page.locator("#hint")).toBeHidden();
  // The picture of the room stays behind the message
  expect(await page.locator("#view").evaluate((e) => getComputedStyle(e, "::before").backgroundImage)).toContain("/posters/door-");
  expect(await page.locator("#gl").getAttribute("data-ready")).toBeNull();
});

test.describe("room poster", () => {
  test("before the live view is ready, #view shows the poster of the linked zone and mode", async ({ page }) => {
    // Hold every script so the walk-through never starts; the stylesheet and the poster still load
    await page.route(/\/_next\/static\/.*\.js(\?|$)/, () => {});
    const poster = page.waitForResponse(/\/posters\/lib-night-/);
    await page.goto("/#lib-night", { waitUntil: "commit" });
    await expect(page.locator("html")).toHaveAttribute("data-zone", "lib");
    const view = page.locator("#view");
    // The shape follows #view: landscape when it is at least as wide as tall (the camera's angle changes there)
    await expect.poll(() => view.evaluate((e) => {
      const shape = e.clientWidth >= e.clientHeight ? "landscape" : "portrait";
      return getComputedStyle(e, "::before").backgroundImage.includes(`/posters/lib-night-${shape}.webp`);
    })).toBe(true);
    expect((await poster).ok()).toBe(true);
    const gl = page.locator("#gl");
    expect(await gl.getAttribute("data-ready")).toBeNull();
    expect(await gl.evaluate((e) => getComputedStyle(e).opacity)).toBe("0");
  });

  test("coming to / by client navigation from a page opened with a zone hash shows the door's poster", async ({ page }) => {
    // The <head> script reads the hash once per document: an inner page opened as /visit#lib leaves data-zone="lib"
    await page.goto("/visit#lib");
    await expect(page.locator("html")).toHaveAttribute("data-zone", "lib");
    await page.evaluate(() => { (window as unknown as { __spa: number }).__spa = 1; });
    await page.locator("#home").click();
    await expect(page.locator("#title")).toHaveText("Play. Read. Stay.");
    // Same document (a client navigation), so the <head> script did not run again ...
    expect(await page.evaluate(() => (window as unknown as { __spa?: number }).__spa)).toBe(1);
    // ... and the controller's start is what puts the zone back to the one it shows
    await expect(page.locator("html")).toHaveAttribute("data-zone", "door");
  });

  test("a WebGL context lost before the first frame keeps the poster and never marks the canvas ready", async ({ page }) => {
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        const ctx = (orig as (...a: unknown[]) => unknown).call(this, type, ...rest) as WebGLRenderingContext | null;
        // After the renderer and controller have attached their listeners, before any animation frame
        if (ctx && /webgl/i.test(type)) queueMicrotask(() => ctx.getExtension("WEBGL_lose_context")?.loseContext());
        return ctx;
      } as typeof orig;
    });
    await page.goto("/");
    await expect(page.locator("#title")).toHaveText("Play. Read. Stay.");
    await page.waitForTimeout(1500);
    const gl = page.locator("#gl");
    expect(await gl.getAttribute("data-ready")).toBeNull();
    expect(await gl.evaluate((e) => getComputedStyle(e).opacity)).toBe("0");
    expect(await page.locator("#view").getAttribute("data-live")).toBeNull();
    expect(await page.locator("#view").evaluate((e) => getComputedStyle(e, "::before").backgroundImage)).toContain("/posters/door-");
  });

  test("once the room is drawn the canvas is marked ready and fully shown", async ({ page }) => {
    await page.goto("/");
    const gl = page.locator("#gl");
    await expect(gl).toHaveAttribute("data-ready", "");
    await expect.poll(() => gl.evaluate((e) => getComputedStyle(e).opacity)).toBe("1");
    // After the fade the poster is dropped, so a day/night switch does not download another one
    await expect.poll(() => page.locator("#view").evaluate((e) => getComputedStyle(e, "::before").backgroundImage)).toBe("none");
  });

  test("the homepage preloads only the door poster, by shape and colour scheme; inner pages preload none", async ({ request }) => {
    // In the HTML <head> after <meta name="viewport">, not an HTTP Link header (a phone would evaluate its media at 980 px)
    const res = await request.get("/");
    expect(res.headers()["link"] ?? "").not.toContain("/posters/");
    const html = await res.text();
    const head = html.slice(0, html.indexOf("</head>"));
    const links = [...head.matchAll(/<link[^>]*\/posters\/[^>]*>/g)].map((m) => m[0]);
    // Each once: four distinct files, no duplicate preload of the same file
    expect(links).toHaveLength(4);
    expect(new Set(links.map((l) => l.match(/href="([^"]+)"/)![1])).size).toBe(4);
    // Nor twice in the whole document (body or RSC payload as a second <link>)
    expect(html.match(/<link[^>]*\/posters\//g)).toHaveLength(4);
    expect(head.indexOf('name="viewport"')).toBeLessThan(head.indexOf(links[0]));
    for (const l of links) {
      expect(l).toMatch(/href="\/posters\/door-(day|night)-(portrait|landscape)\.webp"/);
      expect(l).toMatch(/rel="preload"/);
      expect(l).toMatch(/as="image"/);
      expect(l).toMatch(/fetchpriority="high"/i);
      expect(l).toMatch(/media="\(prefers-color-scheme: (light|dark)\) and /);
    }
    const visit = await request.get("/visit");
    expect(visit.headers()["link"] ?? "").not.toContain("/posters/");
    expect(await visit.text()).not.toContain("/posters/");
  });

  test("a visit to the homepage downloads one poster: the door by day (light scheme) in the shape of #view", async ({ page }, testInfo) => {
    // That project is the Desktop Chrome descriptor with isMobile bolted on: its preload scanner reads the media at a
    // 980 px layout and also fetches the landscape poster. Real phone descriptors (iPhones here, Pixel 5 checked by
    // hand) fetch one.
    test.skip(testInfo.project.name === "chromium-390", "preload scanner without the meta viewport");
    const posters: string[] = [];
    page.on("request", (r) => { if (r.url().includes("/posters/")) posters.push(r.url().replace(/.*\/posters\//, "")); });
    await page.goto("/", { waitUntil: "networkidle" });
    // One file: the preload's shape guess and the CSS's shape agree here, and no default rule fetches the other shape
    expect(posters).toHaveLength(1);
    expect(posters[0]).toMatch(/^door-day-(portrait|landscape)\.webp$/);
  });
});

// This server has the admin env (playwright.config.ts); without it /admin is 403 (fallback.spec.ts).
test("GET /admin without a session goes to the owner sign-in", async ({ request }) => {
  const res = await request.get("/admin", { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers()["location"]).toMatch(/\/admin\/login$/);
});

test("POST /api/content is refused with 405", async ({ request }) => {
  expect((await request.post("/api/content", { data: {} })).status()).toBe(405);
});

test("header switches from the countdown to the open label at the opening time", async ({ page }) => {
  const { openingAt, openLabel, hoursText } = SEED.settings;
  // Only the browser clock can be faked; the server uses real time. Once the real opening time has passed
  // the server already renders the open header, which the next test covers.
  test.skip(Date.now() >= Date.parse(openingAt), "real time is past opening");
  // The browser clock starts 90 s before opening, so the countdown reads 1m even if a few seconds pass
  // during load, then crosses the opening minute.
  await page.clock.install({ time: Date.parse(openingAt) - 90_000 });
  await page.goto("/");
  await expect(page.locator("#open b")).toHaveText("Opens Sat 12 Dec");
  await expect(page.locator("#count")).toHaveText("0d 0h 1m to go");
  await page.clock.runFor(120_000);
  await expect(page.locator("#open b")).toHaveText(openLabel);
  await expect(page.locator("#open span")).toHaveText(hoursText);
  await expect(page.locator("#count")).toHaveCount(0);
});

test("header shows the open label and hours, with no countdown, once open", async ({ page }) => {
  const { openingAt, openLabel, hoursText } = SEED.settings;
  test.skip(Date.now() < Date.parse(openingAt), "real time is before opening; the previous test covers the switch");
  await page.goto("/");
  await expect(page.locator("#open b")).toHaveText(openLabel);
  await expect(page.locator("#open span")).toHaveText(hoursText);
  await expect(page.locator("#count")).toHaveCount(0);
});

/*
 * Largest #sheet height over the zones door, ps5 and lib at Chromium 390x844 on the phase 1 build (HEAD 5a0d10d,
 * before the card CSS was shortened, current seed copy). Measured with getBoundingClientRect().height after load:
 * door 284, ps5 299.48, lib 299.48. The card must now be about 15% smaller.
 */
const PHASE1_SHEET_PX = 299.5;

test.describe("card size", () => {
  test("the card is at least 14% shorter than in phase 1 at 390x844", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "chromium-390", "heights are pinned for Chromium 390x844");
    const titles = { door: "Play. Read. Stay.", ps5: "PS5 corner", lib: "Reading room" };
    for (const [zone, title] of Object.entries(titles)) {
      // A fresh load per zone: a hash change on the same page would start a walk and measure the old card
      await page.goto("about:blank");
      await page.goto(`/#${zone}`);
      await expect(page.locator("#title")).toHaveText(title);
      const h = await page.locator("#sheet").evaluate((el) => el.getBoundingClientRect().height);
      expect(h, `${zone} sheet height`).toBeLessThanOrEqual(0.86 * PHASE1_SHEET_PX);
    }
  });

  test("every tap target on the card and every hotspot is at least 44px tall", async ({ page }) => {
    for (const zone of ["door", "ps5", "lib"]) {
      await page.goto("about:blank");
      await page.goto(`/#${zone}`);
      await expect(page.locator("#title")).not.toBeEmpty();
      for (const sel of ["#next", "#book", "#find", "#more"]) {
        const el = page.locator(sel);
        if (!(await el.isVisible())) continue;
        const h = await el.evaluate((e) => e.getBoundingClientRect().height);
        expect(h, `${zone} ${sel}`).toBeGreaterThanOrEqual(44);
      }
      for (const spot of await page.locator(".spot:visible").all()) {
        const h = await spot.evaluate((e) => e.getBoundingClientRect().height);
        expect(h, `${zone} hotspot`).toBeGreaterThanOrEqual(44);
      }
    }
  });

  test("every hotspot of the current zone is inside the room view or pinned to its edge", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#title")).toHaveText("Play. Read. Stay.");
    await expect.poll(async () => page.locator(".spot:visible").count()).toBeGreaterThan(0);
    const view = (await page.locator("#view").boundingBox())!;
    for (const spot of await page.locator(".spot:visible").all()) {
      const b = (await spot.boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(view.x - 2);
      expect(b.x + b.width).toBeLessThanOrEqual(view.x + view.width + 2);
      // A pinned stack on a short view (iPhone SE) can run a few px past the bottom edge, as in phase 1, so the
      // check is that the hotspot's centre line is inside the view, not its whole box.
      const cy = b.y + b.height / 2;
      expect(cy).toBeGreaterThanOrEqual(view.y);
      expect(cy).toBeLessThanOrEqual(view.y + view.height);
    }
  });
});

test("the homepage payload carries no inner-page prose", async ({ request }) => {
  const html = await (await request.get("/")).text();
  for (const p of SEED.pages) expect(html, p.slug).not.toContain(p.intro.slice(0, 60));
});
