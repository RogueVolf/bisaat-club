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
  await expect(page.locator("#page").getByRole("link", { name: "Book on WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\d+/);
  await expect(page.getByRole("radio")).toHaveCount(0);
});

test("without the admin env, /admin and its sign-in answer 403", async ({ request, baseURL }) => {
  // This server has no ADMIN_PASSKEY or ADMIN_SESSION_SECRET (playwright.fallback.config.ts)
  for (const p of ["/admin", "/admin/login"]) {
    expect((await request.get(p, { maxRedirects: 0 })).status()).toBe(403);
  }
  // Next drops the trailing slash first (308); where that lands is refused too
  expect((await request.get("/Admin/")).status()).toBe(403);
  const login = await request.post("/api/admin/login", { form: { passkey: "anything-at-all" }, headers: { origin: new URL(baseURL!).origin }, maxRedirects: 0 });
  expect(login.status()).toBe(403);
});
