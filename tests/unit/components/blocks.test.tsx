import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EventList } from "@/components/blocks/EventList";
import { Faq } from "@/components/blocks/Faq";
import { HoursAndAddress } from "@/components/blocks/HoursAndAddress";
import { HouseRules } from "@/components/blocks/HouseRules";
import { PriceTable, formatRate } from "@/components/blocks/PriceTable";
import { ZoneList } from "@/components/blocks/ZoneList";
import { SEED } from "@/content/seed";

const { settings, prices } = SEED;
const price = (id: string) => prices.find((p) => p.id === id)!;

describe("PriceTable", () => {
  it("renders weekday and weekend hourly rates for the chosen ids only", () => {
    const h = renderToStaticMarkup(<PriceTable prices={prices} ids={["sim-rig", "ps5-sim", "xbox-sim"]} />);
    expect(h).toContain("₹500 an hour");
    expect(h).toContain("₹650 an hour");
    expect(h).toContain("Sim racing rig");
    expect(h).toContain("Thrustmaster T248R");
    expect(h).not.toContain("PS5 couch");
    expect(h.match(/<tr>/g)).toHaveLength(2);
    expect(h).toContain("<table");
    expect(h).toMatch(/<th[^>]*scope="col"[^>]*>Weekday<\/th>/);
  });
  it("keeps the requested id order", () => {
    const h = renderToStaticMarkup(<PriceTable prices={prices} ids={["library", "chill-pass"]} />);
    expect(h.indexOf("Safar-e-Siyahi library")).toBeLessThan(h.indexOf("Chill-zone pass"));
  });
  it("renders every price and the payment methods when no ids are given", () => {
    const h = renderToStaticMarkup(<PriceTable prices={prices} paymentMethods={["Cash", "UPI"]} />);
    for (const p of prices) expect(h).toContain(p.item.replace(/&/g, "&amp;"));
    expect(h).toContain("₹300 an hour");
    expect(h).toContain("Cash, UPI");
  });
  it("formats each unit", () => {
    expect(formatRate(price("ps5-couch"), "weekday")).toBe("₹300 an hour");
    expect(formatRate(price("ps5-couch"), "weekend")).toBe("₹500 an hour");
    expect(formatRate(price("chill-pass"), "weekday")).toBe("₹500 for 30 days");
    expect(formatRate(price("student-hour"), "weekday")).toBe(price("student-hour").note);
    expect(formatRate(price("library"), "weekend")).toBe(price("library").note);
    expect(formatRate(price("play-longer"), "weekday")).toBe("5% off every hour after the first, when you keep playing without a break");
    expect(formatRate(price("drinks"), "weekend")).toBe("Available at the club");
  });
});

describe("Faq", () => {
  it("renders one details/summary per item, answers split into paragraphs", () => {
    const faq = [
      { question: "Q1?", answer: "A1" },
      { question: "Q2?", answer: "A2 first\n\nA2 second" },
    ];
    const h = renderToStaticMarkup(<Faq items={faq} />);
    expect(h.match(/<details/g)).toHaveLength(2);
    expect(h.match(/<summary/g)).toHaveLength(2);
    expect(h).toContain("<p>A2 first</p><p>A2 second</p>");
  });
  it("escapes markup in answers", () => {
    const h = renderToStaticMarkup(<Faq items={[{ question: "Q", answer: "<b>x</b>" }]} />);
    expect(h).toContain("&lt;b&gt;x&lt;/b&gt;");
  });
});

describe("visit blocks", () => {
  it("HoursAndAddress shows the address, directions, hours, phone and the directions and WhatsApp buttons", () => {
    const h = renderToStaticMarkup(<HoursAndAddress settings={settings} />);
    expect(h).toContain("5th Floor, Gold Mani Business Center, 39/1, Coles Road, Frazer Town, Bangalore, Karnataka 560005");
    expect(h).toContain("<dt>Directions</dt><dd>Take the lift to the 4th floor, then one flight of stairs up.</dd>");
    expect(h).toContain("Open 11 AM to 11 PM, every day");
    expect(h).toMatch(/<a[^>]*href="https:\/\/maps\.app\.goo\.gl\/CsqWQugs4k1pboaD9"[^>]*>Get directions<\/a>/);
    expect(h).toMatch(/<a[^>]*href="https:\/\/wa\.me\/919945205694"[^>]*>Book on WhatsApp<\/a>/);
    expect(h).toContain('href="tel:+919945205694"');
    expect(h).toContain("+91 99452 05694");
  });
  it("HouseRules lists each rule", () => {
    const h = renderToStaticMarkup(<HouseRules rules={settings.houseRules} />);
    expect(h.match(/<li>/g)).toHaveLength(settings.houseRules.length);
  });
});

describe("ZoneList", () => {
  it("lists zones with a spot label and links those with a page", () => {
    const h = renderToStaticMarkup(<ZoneList zones={SEED.zones} />);
    expect(h).not.toContain("Play. Read. Stay.");
    expect(h).toContain("PS5 corner");
    expect(h).toContain('href="/sim-racing"');
  });
});

describe("EventList", () => {
  it("shows the Instagram line when empty", () => {
    const h = renderToStaticMarkup(<EventList events={[]} settings={settings} />);
    expect(h).toContain("Nothing on the calendar yet. Follow");
    expect(h).toContain("@bisaatclub");
    expect(h).toContain('href="https://instagram.com/bisaatclub"');
  });
  it("lists events with title, date and price", () => {
    const e = { id: "e1", title: "Chess night", startsAt: "2026-12-19T19:00:00+05:30", endsAt: "2026-12-19T22:00:00+05:30", description: "Bring a friend", price: "Free", published: true };
    const h = renderToStaticMarkup(<EventList events={[e]} settings={settings} />);
    expect(h).toContain("Chess night");
    expect(h).toContain("Sat 19 Dec");
    expect(h).toContain("Free");
    expect(h).not.toContain("Nothing on the calendar");
  });
});
