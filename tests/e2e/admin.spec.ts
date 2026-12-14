import { expect, test, type Page } from "@playwright/test";
import { istHourNow, istToday } from "../../src/booking/rules";
import { ADMIN_PASSKEY } from "./admin-env";
import { E2E_ADMIN_NOTE, TEST_NET } from "./book-data";
import {
  bookThroughSite, dayName, expectNoOverflow, freeSlot, hourName, newTestIp, STATION_NAME, stationFor, unitsFor, type Slot,
} from "./book-helpers";

// The owner's /admin, against the local MongoDB like book.spec.ts. The server runs with throwaway admin secrets
// (tests/e2e/admin-env.ts). Bookings here search from the last bookable day, so they never contend with
// book.spec.ts for an hour on the same station; admin-added ones carry E2E_ADMIN_NOTE for teardown.
test.skip(!process.env.MONGODB_URI_BOOKINGS, "needs the local MongoDB (MONGODB_URI_WRITE in .env)");
test.describe.configure({ timeout: 90_000 });

const PROJECT_IP: Record<string, number> = { "iphone-13": 200, "iphone-se": 201, "chromium-390": 202 };

// On the context, not the page: page.request (used for API calls in some tests) only gets context headers, and a
// request without a test address would be keyed to "unknown" and never cleaned up by teardown.
test.beforeEach(async ({ context }) => {
  await context.setExtraHTTPHeaders({ "x-forwarded-for": newTestIp() });
});

async function signIn(page: Page) {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.getByLabel("Passkey").fill(ADMIN_PASSKEY);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.locator("h1")).toHaveText("Bookings");
}

/** `4–5 PM`, or `11 AM–1 PM` across noon (as the admin and the emails write it). */
function range(start: number, hours: number): string {
  const [from, to] = [hourName(start), hourName(start + hours)];
  return from.split(" ")[1] === to.split(" ")[1] ? `${from.split(" ")[0]}–${to}` : `${from}–${to}`;
}

/** The hour as /book offers it to a fresh visitor (its availability API, without the admin's cookie). */
async function hourOnBook(page: Page, slot: Slot, hour: number): Promise<"free" | "booked"> {
  const res = await page.context().browser()!.newContext().then(async (ctx) => {
    try {
      const r = await ctx.request.get(new URL(`/api/book/availability?date=${slot.date}`, page.url()).toString(), {
        headers: { "x-forwarded-for": newTestIp() },
      });
      expect(r.status()).toBe(200);
      return (await r.json()) as { taken: Record<string, number[]> };
    } finally {
      await ctx.close();
    }
  });
  return res.taken[slot.station].includes(hour) ? "booked" : "free";
}

test("five wrong passkeys in a minute, then the sixth try gets 429, even with the right passkey", async ({ request, baseURL }, info) => {
  const headers = { origin: new URL(baseURL!).origin, "x-forwarded-for": `${TEST_NET}${PROJECT_IP[info.project.name] ?? 203}` };
  // The limit counts in fixed one-minute windows: start just after a window opens, so all six land in one
  const intoWindow = Date.now() % 60_000;
  if (intoWindow > 40_000) await new Promise((r) => setTimeout(r, 60_000 - intoWindow + 500));
  for (let i = 0; i < 5; i++) {
    const res = await request.post("/api/admin/login", { form: { passkey: `wrong-passkey-${i}` }, headers, maxRedirects: 0 });
    expect(res.status()).toBe(303);
    expect(res.headers()["location"]).toBe("/admin/login?e=1");
    expect(res.headers()["set-cookie"]).toBeUndefined();
  }
  const sixth = await request.post("/api/admin/login", { form: { passkey: "wrong-passkey-6" }, headers, maxRedirects: 0 });
  expect(sixth.status()).toBe(429);
  const right = await request.post("/api/admin/login", { form: { passkey: ADMIN_PASSKEY }, headers, maxRedirects: 0 });
  expect(right.status()).toBe(429);
  expect(right.headers()["set-cookie"]).toBeUndefined();
});

test("signing in shows today; the page is private and noindex; logging out ends the session", async ({ page }) => {
  await page.goto("/admin/login?e=1");
  await expect(page.getByText("That passkey didn't match.")).toBeVisible();
  await signIn(page);
  const today = istToday(Date.now());
  await expect(page.locator("#adm-day")).toHaveText(`${dayName(today)} · Today`);
  await expect(page.locator("#adm-date")).toHaveValue(today);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  const res = await page.request.get("/admin");
  expect(res.headers()["cache-control"]).toMatch(/no-store/);
  expect(res.headers()["cache-control"]).toMatch(/private/);
  await expectNoOverflow(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await expectNoOverflow(page);

  // A day either side
  await page.getByRole("link", { name: "Next day" }).click();
  await expect(page).toHaveURL(/\/admin\?date=\d{4}-\d{2}-\d{2}$/);
  await expect(page.getByRole("link", { name: "Go to today" })).toBeVisible();

  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("a booking made through /book appears with phone, email, ID, screenshot and flags", async ({ page, request }, info) => {
  const slot = await freeSlot(request, stationFor(info.project.name), 1, "last");
  const { bookingRef, upiRef } = await bookThroughSite(page, slot);

  await signIn(page);
  await page.goto(`/admin?date=${slot.date}`);
  const card = page.locator("article", { has: page.locator(".adm-ref", { hasText: bookingRef }) });
  await expect(card).toHaveCount(1);
  await expect(card.getByRole("heading")).toHaveText(`${STATION_NAME[slot.station]} · ${range(slot.start, 1)}`);
  await expect(card).toContainText("Confirmed");
  await expect(card).toContainText("Esha Tester");
  await expect(card.getByRole("link", { name: "+91 98765 43210" })).toHaveAttribute("href", "tel:+919876543210");
  await expect(card.getByRole("link", { name: "esha.tester@example.com" })).toHaveAttribute("href", "mailto:esha.tester@example.com");
  await expect(card).toContainText(upiRef);
  await expect(card).toContainText("typed by the customer");
  await expect(card.getByRole("list", { name: "Check" })).toContainText("ID typed by hand");
  await expect(card).toContainText(/Confirmation: (pending|sending|sent)/);
  await expect(card).toContainText("Owner:");
  const shot = card.getByRole("img", { name: `Payment screenshot for ${bookingRef}` });
  await shot.scrollIntoViewIfNeeded();
  await expect(shot).toBeVisible();
  await expect.poll(() => shot.evaluate((img: HTMLImageElement) => `${img.complete} ${img.naturalWidth}`)).toMatch(/^true [1-9]/);
  await expect(card.getByRole("link", { name: /Open screenshot/ })).toHaveAttribute("href", /^\/api\/admin\/screenshots\/[0-9a-f]{24}$/);
  // The day grid shows the hour booked
  const grid = page.getByRole("list", { name: `${STATION_NAME[slot.station]} on ${dayName(slot.date)}` });
  await expect(grid.getByRole("listitem").filter({ hasText: new RegExp(`^${hourName(slot.start)}`) })).toContainText(
    unitsFor(slot.station) > 1 ? `1 booked of ${unitsFor(slot.station)}` : "Booked",
  );
  await expectNoOverflow(page);
});

test("Add booking confirms at once and blocks the hours on /book", async ({ page, request }, info) => {
  const found = await freeSlot(request, stationFor(info.project.name), 2, "last");
  const name = `Blocked: e2e maintenance ${info.project.name} ${Date.now()}`;
  await signIn(page);
  await page.goto(`/admin?date=${found.date}`);
  // /book shows an hour taken only when every unit is used, so on the PS5 couch station an hour another test
  // half-booked still looks free there: pick two hours that are empty on the admin grid.
  const cells = await page
    .getByRole("list", { name: `${STATION_NAME[found.station]} on ${dayName(found.date)}` })
    .getByRole("listitem")
    .allTextContents();
  const empty = (h: number) => cells.some((t) => t === `${hourName(h)}Free`);
  const start = [21, 20, 19, 18, 17, 16, 15, 14, 13, 12, 11].find((h) => empty(h) && empty(h + 1));
  if (start === undefined) throw new Error("no two empty hours");
  const slot: Slot = { ...found, start };
  const opener = page.getByRole("button", { name: "Add booking" });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: "Add booking" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Station")).toBeFocused();
  // Escape closes it and puts focus back
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();

  // Today, only the hour under way onwards is offered
  await opener.click();
  await dialog.getByLabel("Day").fill(istToday(Date.now()));
  const first = Math.max(11, istHourNow(Date.now()));
  const offered = await dialog.getByLabel("Start").locator("option").allTextContents();
  expect(offered[0] ?? "none").toBe(first <= 22 ? hourName(first) : "none");
  await dialog.getByLabel("Day").fill(slot.date);
  await expect(dialog.getByLabel("Start").locator("option").first()).toHaveText("11 AM");

  await dialog.getByLabel("Station").selectOption(slot.station);
  await expect(dialog.getByLabel("Day")).toHaveValue(slot.date);
  await dialog.getByLabel("Start").selectOption(String(slot.start));
  await dialog.getByLabel("Hours").selectOption("2");
  await dialog.getByLabel("Note (optional)").fill(E2E_ADMIN_NOTE);
  // The name is required
  await dialog.getByRole("button", { name: "Save booking" }).click();
  await expect(dialog.getByText("Enter a name")).toBeVisible();
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByRole("button", { name: "Save booking" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status").filter({ hasText: "Booking added" })).toBeVisible();

  const card = page.locator("article", { hasText: name });
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Confirmed");
  await expect(card).toContainText("added by you");
  await expect(card).toContainText("Confirmation: not sent");

  const full = unitsFor(slot.station) === 1 ? "booked" : "free";
  expect(await hourOnBook(page, slot, slot.start)).toBe(full);
  expect(await hourOnBook(page, slot, slot.start + 1)).toBe(full);

  // Fill the station's other units for those hours (the PS5 couch station has two)
  for (let u = 2; u <= unitsFor(slot.station); u++) {
    await opener.click();
    await dialog.getByLabel("Station").selectOption(slot.station);
    await dialog.getByLabel("Start").selectOption(String(slot.start));
    await dialog.getByLabel("Hours").selectOption("2");
    await dialog.getByLabel("Name").fill(`Blocked: e2e unit ${u}`);
    await dialog.getByLabel("Note (optional)").fill(E2E_ADMIN_NOTE);
    await dialog.getByRole("button", { name: "Save booking" }).click();
    await expect(dialog).toBeHidden();
  }
  expect(await hourOnBook(page, slot, slot.start)).toBe("booked");

  // The same hours again are refused
  await opener.click();
  await dialog.getByLabel("Station").selectOption(slot.station);
  await dialog.getByLabel("Start").selectOption(String(slot.start + 1));
  await dialog.getByLabel("Name").fill("Blocked: e2e twice");
  await dialog.getByLabel("Note (optional)").fill(E2E_ADMIN_NOTE);
  await dialog.getByRole("button", { name: "Save booking" }).click();
  await expect(dialog.getByRole("alert")).toContainText(`${hourName(slot.start + 1)} is already booked`);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
});

test("Reverse needs the passkey, then frees the hours on /book", async ({ page, request }, info) => {
  const slot = await freeSlot(request, stationFor(info.project.name), 1, "last");
  await signIn(page);
  const name = `E2E reverse ${info.project.name} ${Date.now()}`;
  const added = await page.request.post("/api/admin/bookings", {
    headers: { origin: new URL(page.url()).origin },
    data: { station: slot.station, date: slot.date, start: slot.start, hours: 1, name, note: E2E_ADMIN_NOTE },
  });
  expect(added.status()).toBe(201);
  expect(await hourOnBook(page, slot, slot.start)).toBe("booked");

  await page.goto(`/admin?date=${slot.date}`);
  const card = page.locator("article", { hasText: name });
  const ref = (await card.locator(".adm-ref").textContent())!.trim();
  const opener = card.getByRole("button", { name: `Reverse ${ref}` });
  await opener.click();
  const dialog = page.getByRole("dialog", { name: `Reverse booking ${ref}?` });
  await expect(dialog).toContainText(
    `Frees ${STATION_NAME[slot.station]} ${range(slot.start, 1)} on ${dayName(slot.date)}. The customer is not emailed.`,
  );
  await expect(dialog.getByLabel("Passkey")).toBeFocused();
  const confirm = dialog.getByRole("button", { name: `Reverse booking ${ref}` });

  await dialog.getByLabel("Passkey").fill("not-the-passkey-at-all");
  await confirm.click();
  await expect(dialog.getByText("That passkey didn't match.")).toBeVisible();
  await expect(dialog).toBeVisible();
  expect(await hourOnBook(page, slot, slot.start)).toBe("booked");

  await dialog.getByLabel("Passkey").fill(ADMIN_PASSKEY);
  await dialog.getByLabel("Reason (optional)").fill("e2e: customer cancelled");
  await confirm.click();
  await expect(dialog).toBeHidden();
  await expect(card).toContainText("Reversed");
  await expect(card).toContainText("e2e: customer cancelled");
  await expect(card.getByRole("button", { name: `Reverse ${ref}` })).toHaveCount(0);
  expect(await hourOnBook(page, slot, slot.start)).toBe("free");
});

test("the admin APIs need a session", async ({ request, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const headers = { origin, "x-forwarded-for": newTestIp() };
  const shot = await request.get("/api/admin/screenshots/65a1b2c3d4e5f60718293a4b", { headers });
  expect(shot.status()).toBe(401);
  expect(shot.headers()["cache-control"]).toBe("private, no-store");
  expect((await request.post("/api/admin/bookings", { headers, data: {} })).status()).toBe(401);
  expect((await request.post("/api/admin/bookings/65a1b2c3d4e5f60718293a4b/reverse", { headers, data: {} })).status()).toBe(401);
  // A forged cookie is no session either
  const forged = { ...headers, cookie: `bc_admin=v1.${Date.now() + 3_600_000}.${"A".repeat(43)}` };
  expect((await request.get("/api/admin/screenshots/65a1b2c3d4e5f60718293a4b", { headers: forged })).status()).toBe(401);
  const page = await request.get("/admin", { headers: forged, maxRedirects: 0 });
  expect(page.status()).toBe(307);
  expect(page.headers()["location"]).toMatch(/\/admin\/login$/);
});
