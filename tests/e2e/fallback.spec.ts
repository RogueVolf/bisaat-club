import { expect, test } from "@playwright/test";
import { SEED } from "../../src/content/seed";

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

test("with the bookings database unreachable /book offers WhatsApp instead", async ({ page }) => {
  // The QR is in place (book-setup.ts), so booking is on, but the database cannot be reached.
  const res = await page.goto("/book");
  expect(res!.status()).toBe(200);
  await expect(page.locator("h1")).toHaveText("Book a slot");
  await expect(page.getByText("Online booking is unavailable right now")).toBeVisible();
  await expect(page.getByRole("link", { name: "Book on WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\d+/);
  await expect(page.getByRole("radio")).toHaveCount(0);
});
