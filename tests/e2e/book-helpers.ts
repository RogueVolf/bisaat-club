import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { bookableDates, unitsOf } from "../../src/booking/rules";
import { SEED } from "../../src/content/seed";
import { TEST_NET } from "./book-data";

export type Station = "ps5-couch" | "ps5-sim" | "xbox-sim";
export type Slot = { station: Station; date: string; start: number };

/** Each phone project books its own station, so the projects running side by side never contend for an hour. */
const STATION_BY_PROJECT: Record<string, Station> = {
  "iphone-13": "ps5-couch",
  "iphone-se": "ps5-sim",
  "chromium-390": "xbox-sim",
};
export const stationFor = (project: string): Station => STATION_BY_PROJECT[project] ?? "ps5-couch";

/** How many bookings one hour of the station takes (the PS5 couch station has two). */
export const unitsFor = (station: Station): number => unitsOf(station);

export const STATION_NAME: Record<Station, string> = {
  "ps5-couch": "PS5 couch station",
  "ps5-sim": "PS5 sim rig",
  "xbox-sim": "Xbox sim rig",
};

/**
 * A fresh test address (see book-data.ts), so each test has its own rate limits and hold count. 200 and up are
 * kept for tests that must not share an address at all (adminRateLimitIp).
 */
export const newTestIp = () => `${TEST_NET}${1 + Math.floor(Math.random() * 199)}`;

/** A random 12-digit UPI transaction ID. */
export const randomRef = () => String(400_000_000_000 + Math.floor(Math.random() * 99_999_999_999));

export const PLAIN_RECEIPT = readFileSync(path.resolve("tests/fixtures/payments/plain.png"));

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** The day button's accessible name, `Sat 13 Dec`. */
export function dayName(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
export const hourName = (h: number) => `${h % 12 === 0 ? 12 : h % 12} ${h >= 12 ? "PM" : "AM"}`;

type Availability = { date: string; taken: Record<Station, number[]>; startHours: number[] };

/**
 * The first start hour free for `hours` hours on the station, on any bookable day. `from: "last"` searches from
 * the last bookable day back, so a suite running beside the booking suite on the same station never picks the
 * same hour.
 */
export async function freeSlot(request: APIRequestContext, station: Station, hours = 1, from: "first" | "last" = "first"): Promise<Slot> {
  const dates = bookableDates(SEED.settings, Date.now());
  for (const date of from === "last" ? dates.reverse() : dates) {
    const res = await request.get(`/api/book/availability?date=${date}`);
    expect(res.status()).toBe(200);
    const a = (await res.json()) as Availability;
    const taken = new Set(a.taken[station]);
    const start = a.startHours.find((h) => h + hours <= 23 && Array.from({ length: hours }, (_, i) => h + i).every((x) => !taken.has(x)));
    if (start !== undefined) return { station, date, start };
  }
  throw new Error(`no free slot for ${station}`);
}

/** A phone-sized payment receipt in the style of the OCR fixtures, with this ID and amount. */
export async function receipt(page: Page, ref: string, amount: number): Promise<Buffer> {
  const shot = await page.context().newPage();
  try {
    await shot.setViewportSize({ width: 412, height: 860 });
    await shot.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
      * { box-sizing: border-box; margin: 0; }
      body { width: 412px; min-height: 860px; background: #fff; color: #202124; padding: 16px 24px;
        font-family: system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif; }
      .to { margin-top: 48px; text-align: center; font-size: 18px; }
      .amt { margin-top: 12px; text-align: center; font-size: 52px; }
      .ok { margin-top: 16px; text-align: center; font-size: 16px; color: #188038; }
      .card { margin-top: 40px; border: 1px solid #dadce0; border-radius: 12px; padding: 16px; }
      .k { font-size: 14px; color: #5f6368; margin-top: 14px; } .k:first-child { margin-top: 0; }
      .v { font-size: 16px; margin-top: 4px; }
    </style></head><body>
      <div class="to">To Bisaat Club</div>
      <div class="amt">&#8377;${amount.toLocaleString("en-IN")}</div>
      <div class="ok">&#10003; Completed</div>
      <div class="card">
        <div class="k">UPI transaction ID</div><div class="v">${ref}</div>
        <div class="k">To: BISAAT CLUB</div><div class="v">club.counter@exampleupi</div>
      </div>
    </body></html>`);
    return await shot.screenshot({ fullPage: true, scale: "css" });
  } finally {
    await shot.close();
  }
}

/** Steps 1 and 2: picks the slot and fills in the details, stopping before "Hold this slot". */
export async function chooseAndFill(page: Page, slot: Slot, hours = 1) {
  await page.goto("/book");
  await page.getByRole("radio", { name: new RegExp(STATION_NAME[slot.station]) }).check();
  await page.getByRole("radio", { name: dayName(slot.date), exact: true }).check();
  await page.getByRole("radio", { name: hourName(slot.start), exact: true }).check();
  for (let i = 1; i < hours; i++) await page.getByRole("button", { name: "Add an hour" }).click();
  await page.getByRole("button", { name: "Continue to your details" }).click();
  await page.getByLabel("Name").fill("Esha Tester");
  await page.getByLabel("Mobile number").fill("98765 43210");
  await page.getByLabel("Email").fill("esha.tester@example.com");
}

export const CUSTOMER_SECRETS = ["98765", "9876543210", "esha.tester@example.com", "Tester"];

/** No horizontal scrolling on the page. */
export async function expectNoOverflow(page: Page) {
  const { scroll, width } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: window.innerWidth }));
  expect(scroll).toBeLessThanOrEqual(width);
}

/**
 * Books the slot through /book with a screenshot whose ID cannot be read, so the ID is typed (flagged for the
 * owner). Returns the booking reference and the transaction ID.
 */
export async function bookThroughSite(page: Page, slot: Slot): Promise<{ bookingRef: string; upiRef: string }> {
  await chooseAndFill(page, slot);
  await page.getByRole("button", { name: "Hold this slot" }).click();
  const refEl = page.locator(".bk-summary b", { hasText: /^BC-[0-9A-Z]{4}$/ });
  await expect(refEl).toBeVisible();
  const bookingRef = (await refEl.textContent())!.trim();
  await page.getByRole("button", { name: "I've paid: upload screenshot" }).click();
  await page.getByLabel("Payment screenshot").setInputFiles({ name: "plain.png", mimeType: "image/png", buffer: PLAIN_RECEIPT });
  await expect(page.getByText("We couldn't read the transaction ID.")).toBeVisible({ timeout: 30_000 });
  const upiRef = randomRef();
  await page.getByLabel("UPI transaction ID").fill(upiRef);
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page).toHaveURL(/\/book\/done\//);
  return { bookingRef, upiRef };
}
