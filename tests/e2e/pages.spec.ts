import { expect, test, type Locator, type Page, type Request } from "@playwright/test";
import { PAGE_SLUGS, pageTitle } from "../../src/content/pages";
import { SEED } from "../../src/content/seed";

const ADDRESS = "5th Floor, Gold Mani Business Center, 39/1, Coles Road, Frazer Town, Bangalore, Karnataka 560005";

test("menu button opens the page menu; Escape closes it and returns focus", async ({ page }) => {
  await page.goto("/");
  const button = page.locator("#menubtn");
  const menu = page.locator("dialog#menu");
  await expect(menu).toBeHidden();
  await button.tap();
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("navigation").getByRole("link")).toHaveCount(PAGE_SLUGS.length);
  // Contact under the pages: full address, call, Book and directions
  const contact = menu.getByRole("region", { name: "Contact" });
  await expect(contact).toContainText(ADDRESS);
  await expect(contact.getByRole("link", { name: "+91 99452 05694" })).toHaveAttribute("href", "tel:+919945205694");
  // Book goes to the website when booking is open, else WhatsApp; both are valid here.
  await expect(contact.getByRole("link", { name: /^Book/ })).toHaveAttribute("href", /^(\/book|https:\/\/wa\.me\/919945205694)$/);
  await expect(contact.getByRole("link", { name: "Get directions" })).toHaveAttribute("href", "https://maps.app.goo.gl/CsqWQugs4k1pboaD9");
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();
});

test("the close button closes the menu and returns focus", async ({ page }) => {
  await page.goto("/");
  await page.locator("#menubtn").tap();
  await page.getByRole("button", { name: "Close menu" }).tap();
  await expect(page.locator("dialog#menu")).toBeHidden();
  await expect(page.locator("#menubtn")).toBeFocused();
});

test("the fifth menu link goes to the prices page", async ({ page }) => {
  await page.goto("/");
  await page.locator("#menubtn").tap();
  await page.locator("dialog#menu a").nth(4).tap();
  await expect(page).toHaveURL(/\/prices$/);
  await expect(page.locator("h1")).toHaveText(SEED.pages.find((p) => p.slug === "prices")!.heading);
});

test("the zone card links to the zone's page after Next room", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#more")).toBeHidden();
  await page.locator("#next").tap();
  await expect(page.locator("#title")).toHaveText("PS5 corner");
  const more = page.locator("#more");
  await expect(more).toBeVisible();
  await expect(more).toHaveAttribute("href", "/ps5");
  await expect(more).toHaveText("More about PS5 corner →");
});

for (const width of [320, 375, 390]) {
  test(`the homepage header fits a ${width}px wide phone`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 });
    await page.goto("/");
    const overflow = await page.evaluate(() => {
      const right = document.getElementById("menubtn")!.getBoundingClientRect().right;
      return { scroll: document.documentElement.scrollWidth, right, inner: window.innerWidth };
    });
    expect(overflow.scroll).toBeLessThanOrEqual(width);
    expect(overflow.right).toBeLessThanOrEqual(width);
    // Header text must not run under the logo or the buttons
    const [brand, open, mode] = await Promise.all(["#brand", "#open", "#mode"].map((s) => page.locator(s).boundingBox()));
    expect(brand!.x + brand!.width).toBeLessThanOrEqual(open!.x + 0.5);
    expect(open!.x + open!.width).toBeLessThanOrEqual(mode!.x + 0.5);
  });
}

test("a day/night choice made on the homepage is remembered, and a deep link still wins", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-mode", "day");
  await page.locator("#mode").tap();
  await expect(page.locator("html")).toHaveAttribute("data-mode", "night");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-mode", "night");
  await page.goto("/#lib-day");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-mode", "day");
  await expect(page.locator("#title")).toHaveText("Reading room");
});

test("header buttons and the zone link are at least 44px tall", async ({ page }) => {
  await page.goto("/");
  await page.locator("#next").tap();
  await expect(page.locator("#more")).toBeVisible();
  for (const id of ["#mode", "#menubtn", "#more"]) expect((await page.locator(id).boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

for (const slug of PAGE_SLUGS) {
  test(`/${slug} renders its heading`, async ({ page }) => {
    const res = await page.goto(`/${slug}`);
    expect(res!.status()).toBe(200);
    await expect(page.locator("h1")).toHaveText(SEED.pages.find((p) => p.slug === slug)!.heading);
    await expect(page).toHaveTitle(pageTitle(SEED.pages.find((p) => p.slug === slug)!.title));
  });
}

test("/visit shows the directions, payment and the stairs", async ({ page }) => {
  await page.goto("/visit");
  const main = page.locator("#page");
  await expect(main).toContainText("Take the lift to the 4th floor, then one flight of stairs up.");
  await expect(main).toContainText("UPI");
  await expect(main).toContainText("stairs");
  const summaries = page.locator("#page summary");
  await expect(summaries).toHaveCount(SEED.pages.find((p) => p.slug === "visit")!.faq!.length);
  for (const s of await summaries.all()) expect((await s.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

test("/prices shows the rates", async ({ page }) => {
  await page.goto("/prices");
  await expect(page.locator("#page table")).toContainText("₹300");
});

test("/events lists the first Bisaat Baithak", async ({ page }) => {
  test.skip(Date.now() > Date.parse("2026-12-17T22:00:00+05:30"), "the first Baithak is over");
  await page.goto("/events");
  await expect(page.locator("#page")).toContainText("Bisaat Baithak: weekly game night");
});

test("/baithak books on WhatsApp and shows the evening's details", async ({ page }) => {
  await page.goto("/baithak");
  const main = page.locator("#page");
  await expect(main).toContainText("Every Thursday, 7 PM to 10 PM");
  await expect(main).toContainText("Thursday 17 December 2026");
  await expect(main).toContainText("₹250 per person");
  await expect(main).toContainText("Come alone or bring friends. We'll find you a table and teach you the game.");
  await expect(main.locator("a.cta")).toHaveText("Book on WhatsApp");
  await expect(main.locator("a.cta")).toHaveAttribute("href", "https://wa.me/919945205694");
  const types = await page.locator('script[type="application/ld+json"]').evaluateAll((els) => els.map((e) => JSON.parse(e.textContent!)["@type"]));
  expect(types).toContain("Event");
});

test("/race-week books on WhatsApp and shows the leaderboard details", async ({ page }) => {
  await page.goto("/race-week");
  const main = page.locator("#page");
  await expect(main).toContainText("Every week, ends Sunday 10 PM");
  await expect(main).toContainText("One free hour on a sim rig, valid for two weeks");
  await expect(main).toContainText("₹500 per hour on weekdays, ₹650 on weekends");
  await expect(main.locator("a.cta")).toHaveText("Book on WhatsApp");
  await expect(main.locator("a.cta")).toHaveAttribute("href", "https://wa.me/919945205694");
  const types = await page.locator('script[type="application/ld+json"]').evaluateAll((els) => els.map((e) => JSON.parse(e.textContent!)["@type"]));
  expect(types).toContain("Event");
});

for (const path of ["/prices", "/baithak", "/book"]) {
  test(`${path} footer has the contact details and working buttons`, async ({ page }) => {
    await page.goto(path);
    const foot = page.locator("#foot");
    await expect(foot).toContainText("Bisaat Club");
    await expect(foot).toContainText(ADDRESS);
    await expect(foot).toContainText("Open 11 AM to 11 PM, every day");
    await expect(foot.getByRole("link", { name: "+91 99452 05694" })).toHaveAttribute("href", "tel:+919945205694");
    await expect(foot.getByRole("link", { name: "Instagram" })).toHaveAttribute("href", "https://instagram.com/bisaatclub");
    // Book goes to the website when booking is open (internal, no new tab), else WhatsApp.
    await expect(foot.getByRole("link", { name: /^Book/ })).toHaveAttribute("href", /^(\/book|https:\/\/wa\.me\/919945205694)$/);
    for (const [name, href] of [["Get directions", "https://maps.app.goo.gl/CsqWQugs4k1pboaD9"]]) {
      const link = foot.getByRole("link", { name });
      await expect(link).toHaveAttribute("href", href);
      await expect(link).toHaveAttribute("target", "_blank");
      const box = (await link.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      // Tapping opens the link in a new tab (answered locally: no outside network in tests)
      await page.context().route(href, (r) => r.fulfill({ status: 200, contentType: "text/plain", body: "ok" }));
      const [popup] = await Promise.all([page.context().waitForEvent("page"), link.tap()]);
      await popup.waitForURL(href);
      await popup.close();
    }
  });
}

for (const path of ["/nope", "/Prices", "/prices/x"]) {
  test(`${path} is a 404`, async ({ request }) => {
    expect((await request.get(path)).status()).toBe(404);
  });
}

test("/admin shows no bookings without a session", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
  await expect(page.locator("h1")).toHaveText("Owner sign-in");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("an inner page scrolls", async ({ page }) => {
  await page.goto("/visit");
  const tall = await page.evaluate(() => document.scrollingElement!.scrollHeight > window.innerHeight);
  expect(tall).toBe(true);
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});

test("the inner-page logo link is at least 44px tall", async ({ page }) => {
  await page.goto("/sim-racing");
  expect((await page.locator("#home").boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

for (const width of [320, 375]) {
  test(`/prices has no sideways scroll at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 });
    await page.goto("/prices");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const table = (await page.locator("#page table").boundingBox())!;
    expect(table.x + table.width).toBeLessThanOrEqual(width);
  });
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("/third-space has footer links to every page", async ({ page }) => {
    await page.goto("/third-space");
    await expect(page.locator("h1")).toHaveText(SEED.pages.find((p) => p.slug === "third-space")!.heading);
    // With JS off, a large page streams its content after loading.tsx's shell, so the no-JS HTML can hold
    // both the fallback footer and the real one; the content footer is always last. (With JS the fallback
    // is swapped out, leaving one.) Assert against that real footer so the check is about nav completeness.
    const foot = page.locator("#foot").last();
    for (const slug of PAGE_SLUGS) await expect(foot.locator(`a[href="/${slug}"]`)).toHaveCount(1);
  });
});

test("a trailing slash redirects to the page, never a server error", async ({ page }) => {
  const statuses: number[] = [];
  page.on("response", (r) => statuses.push(r.status()));
  const res = await page.goto("/whats-here/");
  expect(res!.status()).toBe(200);
  expect(new URL(page.url()).pathname).toBe("/whats-here");
  expect(statuses.filter((s) => s >= 500)).toEqual([]);
});

/**
 * Taps `link` and returns how long, in the page's own clock, the h1 took to read `heading` after the tap,
 * plus every request to `path` the browser made after the tap.
 */
async function tapAndTime(page: Page, link: Locator, path: string, heading: string) {
  await page.evaluate((heading) => {
    const w = window as unknown as { __tap?: number; __shown?: number };
    document.addEventListener("click", () => (w.__tap ??= performance.now()), { capture: true, once: true });
    const check = () => {
      if (w.__shown === undefined && document.querySelector("h1")?.textContent === heading) w.__shown = performance.now();
    };
    new MutationObserver(check).observe(document, { subtree: true, childList: true, characterData: true });
  }, heading);
  const after: string[] = [];
  const onRequest = (r: Request) => {
    if (new URL(r.url()).pathname === path) after.push(`${r.resourceType()} ${r.url()}`);
  };
  page.on("request", onRequest);
  await link.tap();
  await expect(page.locator("h1")).toHaveText(heading);
  page.off("request", onRequest);
  const ms = await page.evaluate(() => {
    const w = window as unknown as { __tap: number; __shown: number };
    return w.__shown - w.__tap;
  });
  return { ms, after };
}

/**
 * Opens `url` and waits until the background prefetch of `target` has been answered (a full RSC fetch of
 * that path: Next marks shell and route-tree prefetches with Next-Router-Prefetch, a full one not), then for the network to go quiet.
 */
async function openAndSettle(page: Page, url: string, target: string) {
  const prefetched = page.waitForResponse((r) => {
    const u = new URL(r.url());
    return u.pathname === target && u.searchParams.has("_rsc") && !r.request().headers()["next-router-prefetch"];
  });
  await page.goto(url);
  await prefetched;
  await page.waitForLoadState("networkidle");
}

const headingOf = (slug: string) => SEED.pages.find((p) => p.slug === slug)!.heading;

test("after the homepage settles, a menu tap shows Prices at once, with no request to the server", async ({ page }) => {
  await openAndSettle(page, "/", "/prices");
  await page.locator("#menubtn").tap();
  const { ms, after } = await tapAndTime(page, page.locator("dialog#menu").getByRole("link", { name: "Prices" }), "/prices", headingOf("prices"));
  console.log(`tap → Prices heading: ${ms.toFixed(0)} ms`);
  expect(after).toEqual([]);
  expect(ms).toBeLessThan(300);
});

test("after /visit settles, the footer Library link shows the page at once, with no request to the server", async ({ page }) => {
  await openAndSettle(page, "/visit", "/library");
  const { ms, after } = await tapAndTime(page, page.locator("#foot").getByRole("link", { name: "Library" }), "/library", headingOf("library"));
  console.log(`tap → Library heading: ${ms.toFixed(0)} ms`);
  expect(after).toEqual([]);
  expect(ms).toBeLessThan(300);
});

test("an inner page prefetches the other inner pages in full, but not the homepage", async ({ page }) => {
  const full: string[] = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.searchParams.has("_rsc") && !r.headers()["next-router-prefetch"]) full.push(u.pathname);
  });
  await openAndSettle(page, "/visit", "/library");
  // Every other inner page is prefetched in full; the burst can still be in flight at the settle, so poll.
  const others = PAGE_SLUGS.filter((s) => s !== "visit").map((s) => `/${s}`);
  await expect.poll(() => others.filter((p) => !full.includes(p))).toEqual([]);
  // A full homepage prefetch would pull its poster preloads and room script onto this page
  expect(full).not.toContain("/");
});

test("an early tap shows the loading state before the page arrives", async ({ page }) => {
  await page.route("**/prices*", async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await page.goto("/");
  await page.locator("#menubtn").tap();
  await page.locator("dialog#menu").getByRole("link", { name: "Prices" }).tap();
  const busy = page.locator('[aria-busy="true"]');
  await expect(busy).toBeVisible({ timeout: 1000 });
  await expect(busy).toContainText("Loading");
  await expect(page.locator("h1")).not.toHaveText(headingOf("prices"));
  const bar = (await busy.locator(".h1bar").boundingBox())!;
  await expect(page.locator("h1")).toHaveText(headingOf("prices"));
  await expect(busy).toHaveCount(0);
  // The heading lands where its placeholder bar was
  const h1 = (await page.locator("h1").boundingBox())!;
  expect(Math.abs(h1.y - bar.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(h1.x - bar.x)).toBeLessThanOrEqual(1);
});
