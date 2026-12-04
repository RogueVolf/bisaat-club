import { expect, test } from "@playwright/test";
import { SEED } from "../../src/content/seed";
import { E2E_BOOKING_CONFIRMED_SLUG } from "./hidden-slug";

// Runs only in the "fallback" project, whose server cannot reach MongoDB.
const { bookingUrl, bookingLabel } = SEED.settings;

test("with the database unreachable the homepage serves the bundled content", async ({ page }) => {
  const res = await page.goto("/");
  expect(res!.status()).toBe(200);
  await expect(page.locator("#title")).toHaveText("Play. Read. Stay.");
  await expect(page.locator("#book")).toHaveAttribute("href", bookingUrl);
  await expect(page.locator("#book")).toHaveText(bookingLabel);
});

test("/api/content reports the fallback source", async ({ request }) => {
  const res = await request.get("/api/content");
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain('"source":"fallback"');
});

test("with the database unreachable the inner pages render from the bundled seed", async ({ page }) => {
  for (const p of SEED.pages) {
    const res = await page.goto(`/${p.slug}`);
    expect(res!.status()).toBe(200);
    await expect(page.locator("h1")).toHaveText(p.heading);
  }
  await page.goto("/prices");
  await expect(page.locator("#page table")).toContainText("₹300");
});

test("the hidden booking page is off when BOOKING_CONFIRMED_SLUG is unset", async ({ request }) => {
  // This server runs with the variable empty (playwright.fallback.config.ts).
  for (const p of [`/${E2E_BOOKING_CONFIRMED_SLUG}`, `/${E2E_BOOKING_CONFIRMED_SLUG}/opengraph-image`]) {
    expect((await request.get(p)).status()).toBe(404);
  }
});
