import { existsSync, renameSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { QR_FILE } from "./book-setup";

// Runs after the other projects (see playwright.config.ts): it takes the QR away for a moment.
test("without the UPI QR, /book says online booking isn't open and offers WhatsApp", async ({ page, request }) => {
  const aside = `${QR_FILE}.e2e-off`;
  const had = existsSync(QR_FILE);
  if (had) renameSync(QR_FILE, aside);
  try {
    const res = await page.goto("/book");
    expect(res!.status()).toBe(200);
    await expect(page.locator("h1")).toHaveText("Book a slot");
    await expect(page.getByText("Online booking isn't open yet")).toBeVisible();
    await expect(page.locator("#page").getByRole("link", { name: "Book on WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\d+/);
    await expect(page.getByRole("radio")).toHaveCount(0);
    // The site's own Book buttons keep pointing at WhatsApp while booking is off
    const wa = /^https:\/\/wa\.me\/\d+/;
    await page.goto("/");
    await expect(page.locator("#book")).toHaveAttribute("href", wa);
    await page.goto("/whats-here");
    await expect(page.locator("a.cta")).toHaveAttribute("href", wa);
    // Nothing writes either
    const origin = new URL(page.url()).origin;
    expect((await request.post("/api/book/hold", { headers: { origin }, data: {} })).status()).toBe(503);
    expect((await request.get("/api/book/availability?date=2026-12-20")).status()).toBe(503);
  } finally {
    if (had) renameSync(aside, QR_FILE);
  }
});
