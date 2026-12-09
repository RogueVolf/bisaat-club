import { describe, expect, it } from "vitest";
import { SEED } from "@/content/seed";
import {
  confirmationEmail, formatDate, formatRange, latePaymentOwnerEmail, ownerEmail, reminderEmail,
} from "@/server/bookings/emails";
import type { BookingView } from "@/server/bookings/repository";

const booking = (over: Partial<BookingView> = {}): BookingView => ({
  id: "a".repeat(24), ref: "BC-7K2Q", station: "ps5-sim", date: "2026-12-13", hours: [16, 17], amount: 1300,
  status: "confirmed", source: "online",
  customer: { name: "Ayesha Khan", phone: "+919945205694", email: "ayesha.k@example.com" },
  upiRef: "412345678901", upiRefSource: "ocr", screenshotPath: null, flags: [], note: null,
  emails: {
    confirmation: { state: "pending", attempts: 0 }, owner: { state: "pending", attempts: 0 },
    reminder: { state: "pending", attempts: 0 },
  },
  createdAt: new Date(), holdExpiresAt: null, confirmedAt: new Date(), reversedAt: null, reverseReason: null,
  ...over,
});
const { settings, prices } = SEED;
const LABEL = "PS5 sim rig";

describe("date and hour formats (IST)", () => {
  it("formats the day", () => expect(formatDate("2026-12-13")).toBe("Sun 13 Dec"));
  it("formats ranges", () => {
    expect(formatRange([16, 17])).toBe("4–6 PM");
    expect(formatRange([16])).toBe("4–5 PM");
    expect(formatRange([11, 12])).toBe("11 AM–1 PM");
    expect(formatRange([22])).toBe("10–11 PM");
  });
});

describe("customer emails", () => {
  it("confirmation has ref, station, day, hours, amount and links", () => {
    const e = confirmationEmail(booking({ date: "2026-12-12" }), settings, "https://x.test/book/done/tok", prices);
    expect(e.subject).toBe(`Booked: ${LABEL}, Sat 12 Dec, 4–6 PM (BC-7K2Q)`);
    for (const part of ["BC-7K2Q", LABEL, "Sat 12 Dec", "4–6 PM", "₹1,300", "412345678901", "https://x.test/book/done/tok", "15 minutes"]) {
      expect(e.text).toContain(part);
      expect(e.html).toContain(part);
    }
    expect(e.text).toContain(settings.whatsapp);
  });

  it("confirmation carries none of the owner-only flags", () => {
    const e = confirmationEmail(booking({ flags: ["typed-ref", "amount-not-seen", "late-payment"] }), settings, "https://x.test/d", prices);
    expect(e.text + e.html).not.toMatch(/typed by hand|did not appear|hold lapsed|typed-ref|late-payment/);
  });

  it("reminder subject and body", () => {
    const e = reminderEmail(booking(), settings, prices);
    expect(e.subject).toBe(`Starts in 15 minutes: ${LABEL} at 4 PM`);
    expect(e.text).toContain("starts at 4 PM");
    expect(e.text).toContain(settings.mapsUrl);
  });

  it("escapes user text in the HTML", () => {
    const e = confirmationEmail(booking({ customer: { name: "<b>x</b>", phone: null, email: null } }), settings, "https://x.test/d", prices);
    expect(e.html).not.toContain("<b>x</b>");
  });
});

describe("owner emails", () => {
  it("has every detail, flags, and escapes the name", () => {
    const b = booking({ flags: ["typed-ref"], customer: { name: "<b>x</b>", phone: "+919945205694", email: "a@example.com" } });
    const e = ownerEmail(b, settings, "https://x.test/admin", prices);
    expect(e.subject).toBe(`New booking BC-7K2Q · ${LABEL} · Sun 13 Dec 4–6 PM · ₹1,300`);
    for (const part of ["+919945205694", "a@example.com", "412345678901", "typed by hand", "https://x.test/admin"]) {
      expect(e.text).toContain(part);
    }
    expect(e.html).not.toContain("<b>x</b>");
    expect(e.html).toContain("&lt;b&gt;x&lt;/b&gt;");
  });

  it("late-payment notice asks for a refund", () => {
    const e = latePaymentOwnerEmail(booking({ status: "expired", flags: ["late-payment"] }), settings, prices);
    expect(e.subject).toMatch(/^Refund needed/);
    expect(e.text).toContain("BC-7K2Q");
    expect(e.text).toContain("₹1,300");
  });
});
