import { expect, test } from "@playwright/test";
import {
  CUSTOMER_SECRETS, chooseAndFill, dayName, expectNoOverflow, freeSlot, hourName, newTestIp, PLAIN_RECEIPT, randomRef,
  receipt, STATION_NAME, stationFor, unitsFor,
} from "./book-helpers";

// Runs against the local MongoDB (MONGODB_URI_WRITE stands in for the bookings user) and the .data/ outbox and
// screenshot stand-ins. Each test books from its own TEST-NET address; setup and teardown delete those bookings.
test.skip(!process.env.MONGODB_URI_BOOKINGS, "needs the local MongoDB (MONGODB_URI_WRITE in .env)");
test.describe.configure({ timeout: 90_000 });

// On the context, not the page: page.request (used for API calls in some tests) only gets context headers, and a
// request without a test address would be keyed to "unknown" and never cleaned up by teardown.
test.beforeEach(async ({ context }) => {
  await context.setExtraHTTPHeaders({ "x-forwarded-for": newTestIp() });
});

test("books a slot end to end: QR, screenshot, the ID read by OCR, the confirmation page", async ({ page, browser, request }, info) => {
  const slot = await freeSlot(request, stationFor(info.project.name));
  await chooseAndFill(page, slot);
  await page.getByRole("button", { name: "Hold this slot" }).click();

  // Pay
  await expect(page.getByRole("heading", { name: "Pay with UPI" })).toBeVisible();
  const qr = page.getByRole("img", { name: /UPI QR/ });
  await expect(qr).toBeVisible();
  expect((await qr.boundingBox())!.width).toBeCloseTo(240, 0);
  await expect(page.getByRole("link", { name: "Download QR" })).toHaveAttribute("download", /.+/);
  await expect(page.getByRole("timer")).toHaveText(/^\d{1,2}:\d{2}$/);
  const amount = Number((await page.getByTestId("amount").textContent())!.replace(/[^\d]/g, ""));
  expect(amount).toBeGreaterThan(0);
  await page.getByRole("button", { name: "I've paid: upload screenshot" }).click();

  // Upload, then the ID read back
  const ref = randomRef();
  await page.getByLabel("Payment screenshot").setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: await receipt(page, ref, amount) });
  await expect(page.getByText("We found this transaction ID")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByLabel("UPI transaction ID")).toHaveValue(ref);
  await page.getByRole("button", { name: "Confirm booking" }).click();

  // Confirmed
  await expect(page).toHaveURL(/\/book\/done\/[A-Za-z0-9_-]{22}$/);
  await expect(page.locator("h1")).toHaveText("You're booked, Esha.");
  await expect(page.locator("main")).toContainText(STATION_NAME[slot.station]);
  await expect(page.locator("main")).toContainText("15 minutes");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  // Nothing personal in the confirmation page or the availability data
  const html = await (await page.request.get(page.url())).text();
  const availability = await (await request.get(`/api/book/availability?date=${slot.date}`)).text();
  for (const body of [html, availability]) {
    for (const secret of [...CUSTOMER_SECRETS, ref]) expect(body).not.toContain(secret);
  }
  const takenNow = JSON.parse(availability).taken[slot.station];
  if (unitsFor(slot.station) > 1) {
    // One of the couch stations is still free that hour
    expect(takenNow).not.toContain(slot.start);
    return;
  }
  expect(takenNow).toContain(slot.start);

  // A fresh visitor sees the hour as booked
  const other = await browser.newContext();
  const fresh = await other.newPage();
  await fresh.goto("/book");
  await fresh.getByRole("radio", { name: new RegExp(STATION_NAME[slot.station]) }).check();
  await fresh.getByRole("radio", { name: dayName(slot.date), exact: true }).check();
  const hour = fresh.getByRole("radio", { name: `${hourName(slot.start)}, booked` });
  await expect(hour).toBeDisabled();
  await expect(fresh.locator("label", { has: hour })).toContainText("Booked");
  await other.close();
});

test("a screenshot without a readable ID asks for it to be typed", async ({ page, request }, info) => {
  const slot = await freeSlot(request, stationFor(info.project.name), 2);
  await chooseAndFill(page, slot, 2);
  await page.getByRole("button", { name: "Hold this slot" }).click();
  await page.getByRole("button", { name: "I've paid: upload screenshot" }).click();
  await page.getByLabel("Payment screenshot").setInputFiles({ name: "plain.png", mimeType: "image/png", buffer: PLAIN_RECEIPT });
  await expect(page.getByText("We couldn't read the transaction ID.")).toBeVisible({ timeout: 30_000 });
  const field = page.getByLabel("UPI transaction ID");
  await expect(field).toHaveValue("");
  await field.fill("12345");
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByText("A UPI transaction ID is 12 digits")).toBeVisible();
  await field.fill(randomRef());
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page).toHaveURL(/\/book\/done\//);
  await expect(page.locator("h1")).toHaveText("You're booked, Esha.");
});

test("a transaction ID already on another booking is refused", async ({ page, request, baseURL }, info) => {
  const station = stationFor(info.project.name);
  const ref = randomRef();
  // The first booking, straight through the API (page.request shares the page's cookies and test address)
  const first = await freeSlot(request, station);
  const headers = { origin: new URL(baseURL!).origin };
  const hold = await page.request.post("/api/book/hold", {
    headers,
    data: { ...first, hours: 1, name: "First Tester", phone: "9876543210", email: "first@example.com" },
  });
  expect(hold.status()).toBe(201);
  const { id } = await hold.json();
  const shot = await page.request.post(`/api/book/${id}/screenshot`, {
    headers,
    multipart: { file: { name: "plain.png", mimeType: "image/png", buffer: PLAIN_RECEIPT } },
  });
  expect(shot.status()).toBe(200);
  expect((await page.request.post(`/api/book/${id}/confirm`, { headers, data: { upiRef: ref, source: "typed" } })).status()).toBe(200);

  // The second booking tries the same ID
  const slot = await freeSlot(request, station);
  await chooseAndFill(page, slot);
  await page.getByRole("button", { name: "Hold this slot" }).click();
  await page.getByRole("button", { name: "I've paid: upload screenshot" }).click();
  await page.getByLabel("Payment screenshot").setInputFiles({ name: "plain.png", mimeType: "image/png", buffer: PLAIN_RECEIPT });
  await page.getByLabel("UPI transaction ID").fill(ref);
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByText("This transaction ID is already on another booking.")).toBeVisible();
  await expect(page.getByRole("link", { name: "WhatsApp us" })).toBeVisible();
  await expect(page).toHaveURL(/\/book$/);
});

test("an hour taken while filling in the details sends the customer back to pick again", async ({ page, playwright, request, baseURL }, info) => {
  const slot = await freeSlot(request, stationFor(info.project.name));
  await chooseAndFill(page, slot);
  // Someone else holds the same hour first
  const rival = await playwright.request.newContext({
    baseURL,
    extraHTTPHeaders: { origin: new URL(baseURL!).origin, "x-forwarded-for": newTestIp() },
  });
  const held = await rival.post("/api/book/hold", {
    data: { ...slot, hours: 1, name: "Rival Tester", phone: "9123456780", email: "rival@example.com" },
  });
  expect(held.status()).toBe(201);
  await rival.dispose();

  await page.getByRole("button", { name: "Hold this slot" }).click();
  await expect(page.getByText(`${hourName(slot.start)} was just taken`)).toBeVisible();
  await expect(page.getByRole("radio", { name: `${hourName(slot.start)}, booked` })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Continue to your details" })).toBeVisible();
});

test("every step fits a 320 px wide phone", async ({ page, request }, info) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const slot = await freeSlot(request, stationFor(info.project.name));
  await page.goto("/book");
  await expectNoOverflow(page);
  await chooseAndFill(page, slot);
  await expectNoOverflow(page);
  await page.getByRole("button", { name: "Hold this slot" }).click();
  await expect(page.getByRole("heading", { name: "Pay with UPI" })).toBeVisible();
  await expectNoOverflow(page);
  await page.getByRole("button", { name: "I've paid: upload screenshot" }).click();
  await expect(page.getByLabel("Payment screenshot")).toBeAttached();
  await expectNoOverflow(page);
  await page.getByLabel("Payment screenshot").setInputFiles({ name: "plain.png", mimeType: "image/png", buffer: PLAIN_RECEIPT });
  await expect(page.getByLabel("UPI transaction ID")).toBeVisible({ timeout: 30_000 });
  await expectNoOverflow(page);
});

test("the details step checks each field when it is left", async ({ page }) => {
  await page.goto("/book");
  await page.getByRole("radio", { name: /PS5 couch station/ }).check();
  await page.locator('input[name="hour"]:not([disabled])').first().check();
  await page.getByRole("button", { name: "Continue to your details" }).click();
  await expect(page.getByText("We use these only for this booking and its emails.")).toBeVisible();
  const phone = page.getByLabel("Mobile number");
  await phone.fill("12345");
  await phone.blur();
  await expect(page.getByText("Enter a 10-digit Indian mobile number")).toBeVisible();
  await phone.fill("98765 43210");
  await expect(page.getByText("Enter a 10-digit Indian mobile number")).toHaveCount(0);
});

test("/book is in the sitemap; the confirmation pages are not", async ({ request }) => {
  const body = await (await request.get("/sitemap.xml")).text();
  expect(body).toMatch(/\/book<\/loc>/);
  expect(body).not.toContain("/book/done");
  expect((await request.get("/book/done/AAAAAAAAAAAAAAAAAAAAAA")).status()).toBe(404);
});

test("writes need the site's own origin and the hold's cookie", async ({ request, playwright, baseURL }) => {
  const noOrigin = await request.post("/api/book/hold", { data: {} });
  expect(noOrigin.status()).toBe(403);
  const foreign = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { origin: "https://evil.example" } });
  expect((await foreign.post("/api/book/hold", { data: {} })).status()).toBe(403);
  await foreign.dispose();
  // Without the browser's hold cookie a booking id alone does nothing
  const sameOrigin = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { origin: new URL(baseURL!).origin } });
  const r = await sameOrigin.post("/api/book/65a1b2c3d4e5f60718293a4b/confirm", { data: { upiRef: randomRef(), source: "typed" } });
  expect(r.status()).toBe(404);
  await sameOrigin.dispose();
});
