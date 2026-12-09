import type { PriceItem, Settings } from "@/content/schema";
import { formatHour } from "@/booking/rules";
import { stationName } from "@/content/format";
import type { BookingFlag, BookingView } from "./repository";

// Templates only: no I/O. Each returns { subject, text, html }; every piece of user text is escaped in the HTML.
// `prices` is the last parameter so the station's label (the price item's `item` text) can be shown.

export type EmailContent = { subject: string; text: string; html: string };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** `Sat 13 Dec` from an IST `YYYY-MM-DD`. */
export function formatDate(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** `4–6 PM`, or `11 AM–1 PM` when the range crosses noon. */
export function formatRange(hours: number[]): string {
  const sorted = [...hours].sort((a, b) => a - b);
  const start = sorted[0];
  const end = sorted[sorted.length - 1] + 1;
  const [from, to] = [formatHour(start), formatHour(end)];
  const [fromHour, fromSuffix] = from.split(" ");
  return fromSuffix === to.split(" ")[1] ? `${fromHour}–${to}` : `${from}–${to}`;
}

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

function stationLabel(b: BookingView, prices: PriceItem[]): string {
  return stationName(prices, b.station);
}

function addressLines(s: Settings): string {
  const a = s.address;
  return [a.line1, a.street, a.locality, `${a.city}${a.postalCode ? ` ${a.postalCode}` : ""}`].filter(Boolean).join(", ");
}

const whatsappLink = (s: Settings) => `https://wa.me/${s.whatsapp.replace(/\D/g, "")}`;

type Row = [label: string, value: string];

function render(intro: string, rows: Row[], extra: string[], links: { text: string; url: string }[] = []): { text: string; html: string } {
  const text = [intro, "", ...rows.map(([k, v]) => `${k}: ${v}`), "", ...extra, ...links.map((l) => `${l.text}: ${l.url}`)].join("\n");
  const html =
    `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1a1a1a">` +
    `<p>${esc(intro)}</p>` +
    `<table style="border-collapse:collapse">${rows
      .map(([k, v]) => `<tr><td style="padding:2px 12px 2px 0;color:#666">${esc(k)}</td><td>${esc(v)}</td></tr>`)
      .join("")}</table>` +
    extra.map((e) => `<p>${esc(e)}</p>`).join("") +
    links.map((l) => `<p><a href="${esc(l.url)}">${esc(l.text)}</a></p>`).join("") +
    `</div>`;
  return { text, html };
}

function slotRows(b: BookingView, prices: PriceItem[]): Row[] {
  return [
    ["Booking", b.ref],
    ["Station", stationLabel(b, prices)],
    ["Day", formatDate(b.date)],
    ["Time", formatRange(b.hours)],
    ["Amount", rupees(b.amount)],
  ];
}

export function confirmationEmail(b: BookingView, settings: Settings, doneUrl: string, prices: PriceItem[]): EmailContent {
  const label = stationLabel(b, prices);
  const name = b.customer.name.trim().split(/\s+/)[0] || "there";
  const rows = slotRows(b, prices);
  if (b.upiRef) rows.push(["Transaction ID", b.upiRef]);
  rows.push(["Address", addressLines(settings)]);
  const { text, html } = render(
    `Hi ${name}, you're booked.`,
    rows,
    ["Please arrive 15 minutes early.", `Need to change it? WhatsApp us on ${settings.whatsapp}.`],
    [
      { text: "Your booking", url: doneUrl },
      { text: "Map", url: settings.mapsUrl },
      { text: "WhatsApp", url: whatsappLink(settings) },
    ],
  );
  return { subject: `Booked: ${label}, ${formatDate(b.date)}, ${formatRange(b.hours)} (${b.ref})`, text, html };
}

export function reminderEmail(b: BookingView, settings: Settings, prices: PriceItem[]): EmailContent {
  const label = stationLabel(b, prices);
  const start = formatHour(Math.min(...b.hours));
  const { text, html } = render(
    `Your ${label} slot starts at ${start}.`,
    [
      ["Booking", b.ref],
      ["Time", `${formatDate(b.date)}, ${formatRange(b.hours)}`],
      ["Address", addressLines(settings)],
    ],
    [],
    [{ text: "Map", url: settings.mapsUrl }],
  );
  return { subject: `Starts in 15 minutes: ${label} at ${start}`, text, html };
}

const FLAG_TEXT: Record<BookingFlag, string> = {
  "typed-ref": "Transaction ID was typed by hand, not read from the screenshot",
  "amount-not-seen": "The amount did not appear in the screenshot",
  "late-payment": "Confirmed after the hold lapsed",
  "no-screenshot": "No screenshot is stored",
};

function ownerRows(b: BookingView, prices: PriceItem[]): Row[] {
  const rows = slotRows(b, prices);
  rows.push(
    ["Name", b.customer.name],
    ["Phone", b.customer.phone ?? "-"],
    ["Email", b.customer.email ?? "-"],
    ["Transaction ID", b.upiRef ?? "-"],
  );
  if (b.flags.length) rows.push(["Check", b.flags.map((f) => FLAG_TEXT[f]).join("; ")]);
  return rows;
}

/** The caller attaches the screenshot. */
export function ownerEmail(b: BookingView, settings: Settings, adminUrl: string, prices: PriceItem[]): EmailContent {
  void settings;
  const { text, html } = render(
    `New booking ${b.ref}.`,
    ownerRows(b, prices),
    ["The payment screenshot is attached."],
    [{ text: "Open admin", url: adminUrl }],
  );
  return {
    subject: `New booking ${b.ref} · ${stationLabel(b, prices)} · ${formatDate(b.date)} ${formatRange(b.hours)} · ${rupees(b.amount)}`,
    text,
    html,
  };
}

/** The customer paid after their hold lapsed and the hours were gone: the owner refunds. */
export function latePaymentOwnerEmail(b: BookingView, settings: Settings, prices: PriceItem[]): EmailContent {
  void settings;
  const { text, html } = render(
    `A late payment needs a refund: the hours for ${b.ref} were taken before the customer paid.`,
    ownerRows(b, prices),
    ["The customer was told to WhatsApp the club. The payment screenshot is attached."],
  );
  return { subject: `Refund needed: late payment for ${b.ref} · ${rupees(b.amount)}`, text, html };
}
