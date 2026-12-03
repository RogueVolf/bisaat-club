import { expect, test } from "@playwright/test";
import { SEED } from "../../src/content/seed";

const { bookingUrl, bookingLabel } = SEED.settings;

test("home renders the canvas, title and booking link", async ({ page }) => {
  await page.goto("/");
  const gl = page.locator("canvas#gl");
  await expect(gl).toBeVisible();
  const box = await gl.boundingBox();
  expect(box!.width).toBeGreaterThan(0);
  expect(box!.height).toBeGreaterThan(0);
  await expect(page.locator("#title")).toHaveText("Play. Read. Stay.");
  await expect(page.locator("#book")).toHaveAttribute("href", bookingUrl);
  await expect(page.locator("#book")).toHaveText(bookingLabel);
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
});

test("GET /admin is refused with 403", async ({ request }) => {
  expect((await request.get("/admin")).status()).toBe(403);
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
