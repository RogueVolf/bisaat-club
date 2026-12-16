import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { formatHour, istHourNow, istToday, unitsOf } from "@/booking/rules";
import { formatPhone, stationName } from "@/content/format";
import type { StationId } from "@/content/schema";
import { requireAdmin } from "@/server/admin/session";
import { formatDate, formatRange } from "@/server/bookings/emails";
import { listDay, type BookingFlag, type BookingView, type EmailKind, type EmailState } from "@/server/bookings/repository";
import { getSiteContent } from "@/server/content/repository";
import { getBookingsDb } from "@/server/db/client";
import { listMenu, type MenuItem } from "@/server/menu/repository";
import { AdminShell } from "./AdminShell";
import { AddBooking, ReverseBooking } from "./AdminDay";
import { MenuAdmin } from "./MenuAdmin";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Bookings · Bisaat Club",
  robots: { index: false, follow: false, nocache: true },
};

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function validDate(d: unknown): d is string {
  if (typeof d !== "string" || !DATE.test(d)) return false;
  const t = Date.parse(`${d}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === d;
}
const shift = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

const IST = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const when = (d: Date) => IST.format(d).replace(/\b(am|pm)\b/, (s) => s.toUpperCase());

/** "PS5 sim rig" from the price item "PS5 sim rig, up to 2 players". */
function stationNames(ids: StationId[]): Record<string, string> {
  return Object.fromEntries(ids.map((id) => [id, stationName(id)]));
}

const STATUS: Record<BookingView["status"], string> = {
  held: "Held",
  confirmed: "Confirmed",
  reversed: "Reversed",
  expired: "Expired",
};

const FLAG: Record<BookingFlag, string> = {
  "typed-ref": "ID typed by hand",
  "amount-not-seen": "Amount not on screenshot",
  "late-payment": "Paid after the hold lapsed",
  "no-screenshot": "No screenshot stored",
};

const EMAIL_KIND: Record<EmailKind, string> = { confirmation: "Confirmation", owner: "Owner", reminder: "Reminder" };
function emailText(state: EmailState, attempts: number): string {
  switch (state) {
    case "sent":
      return "sent";
    case "failed":
      return attempts === 1 ? "failed (1 try)" : `failed (${attempts} tries)`;
    case "skipped":
      return "not sent";
    default:
      return state;
  }
}

type Cell = { booked: number; held: number };

function dayGrid(bookings: BookingView[], stations: StationId[], hours: number[], now: number): Record<string, Cell[]> {
  const grid = Object.fromEntries(stations.map((s) => [s, hours.map((): Cell => ({ booked: 0, held: 0 }))]));
  for (const b of bookings) {
    const kind =
      b.status === "confirmed" ? "booked" : b.status === "held" && b.holdExpiresAt && b.holdExpiresAt.getTime() > now ? "held" : null;
    if (!kind || !grid[b.station]) continue;
    for (const h of b.hours) {
      const i = hours.indexOf(h);
      if (i >= 0) grid[b.station][i][kind]++;
    }
  }
  return grid;
}

/** The cell's look and words. With more than one unit (the PS5 couch station) a part-used hour says "1 of 2 booked". */
function cellView(c: Cell, units: number): { cls: "free" | "held" | "booked"; text: string } {
  const used = c.booked + c.held;
  if (used === 0) return { cls: "free", text: "Free" };
  const cls = used >= units ? (c.booked > 0 ? "booked" : "held") : "held";
  if (units === 1) return { cls, text: c.booked ? "Booked" : "Held" };
  if (used >= units && c.held === 0) return { cls, text: "Booked" };
  const parts = [c.booked && `${c.booked} booked`, c.held && `${c.held} held`].filter(Boolean).join(", ");
  return { cls, text: `${parts} of ${units}` };
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ date?: string | string[] }> }) {
  if (!(await requireAdmin())) redirect("/admin/login");
  const sp = await searchParams;
  // Rendered per request: the current time is the point, not a purity bug.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const today = istToday(now);
  const date = validDate(sp.date) ? sp.date : today;
  const { settings } = (await getSiteContent()).content;
  const { firstHour, lastHour, stations } = settings.booking;
  const names = stationNames(stations);
  const hours = Array.from({ length: lastHour - firstHour + 1 }, (_, i) => firstHour + i);

  let bookings: BookingView[] | null;
  let menu: MenuItem[] | null;
  try {
    const db = await getBookingsDb();
    [bookings, menu] = await Promise.all([
      listDay(db, date).catch(() => {
        console.error("admin: listing the day failed");
        return null;
      }),
      listMenu(db).catch(() => {
        console.error("admin: listing the menu failed");
        return null;
      }),
    ]);
  } catch {
    console.error("admin: the bookings database is unavailable");
    bookings = null;
    menu = null;
  }
  const grid = bookings ? dayGrid(bookings, stations, hours, now) : null;
  const order = new Map(stations.map((s, i) => [s, i]));
  const sorted = bookings
    ? [...bookings].sort(
        (a, b) => (order.get(a.station) ?? 9) - (order.get(b.station) ?? 9) || a.hours[0] - b.hours[0] || +a.createdAt - +b.createdAt,
      )
    : [];

  return (
    <AdminShell settings={settings}>
      <div className="adm-top">
        <h1>Bookings</h1>
        <form method="post" action="/api/admin/logout">
          <button type="submit" className="bk-link adm-logout">
            Log out
          </button>
        </form>
      </div>

      <nav className="adm-days" aria-label="Choose a day">
        <Link className="bk-secondary" href={`/admin?date=${shift(date, -1)}`} prefetch={false}>
          <span aria-hidden="true">←</span> Previous day
        </Link>
        <form method="get" action="/admin" className="adm-pick">
          <div className="bk-field">
            <label htmlFor="adm-date">Day</label>
            <input id="adm-date" name="date" type="date" defaultValue={date} required />
          </div>
          <button type="submit" className="bk-secondary">
            Show
          </button>
        </form>
        <Link className="bk-secondary" href={`/admin?date=${shift(date, 1)}`} prefetch={false}>
          Next day <span aria-hidden="true">→</span>
        </Link>
      </nav>

      <div className="adm-dayhead">
        <h2 id="adm-day">
          {formatDate(date)}
          {date === today ? <span className="adm-today"> · Today</span> : null}
        </h2>
        {date !== today ? (
          <Link className="adm-totoday" href="/admin" prefetch={false}>
            Go to today
          </Link>
        ) : null}
        <AddBooking
          key={date}
          stations={stations.map((id) => ({ id, name: names[id] }))}
          date={date < today ? today : date}
          today={today}
          currentHour={istHourNow(now)}
          firstHour={firstHour}
          lastHour={lastHour}
        />
      </div>

      {grid === null ? (
        <p className="bk-notice" role="alert">
          The bookings can&apos;t be loaded right now. Refresh this page in a minute.
        </p>
      ) : (
        <>
          <section className="adm-grid" aria-labelledby="adm-grid-h">
            <h3 id="adm-grid-h" className="bk-legend">
              Hours
            </h3>
            {stations.map((s) => (
              <div key={s} className="adm-station">
                <h4>
                  {names[s]}
                  {unitsOf(s) > 1 ? ` (${unitsOf(s)} stations)` : ""}
                </h4>
                <ol className="adm-hours" aria-label={`${names[s]} on ${formatDate(date)}`}>
                  {hours.map((h, i) => {
                    const v = cellView(grid[s][i], unitsOf(s));
                    return (
                      <li key={h} className={`adm-h adm-${v.cls}`}>
                        <span className="adm-h-t">{formatHour(h)}</span>
                        <span className="adm-h-s">{v.text}</span>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </section>

          <section className="adm-list" aria-labelledby="adm-list-h">
            <h3 id="adm-list-h" className="bk-legend">
              {sorted.length === 0 ? "No bookings" : sorted.length === 1 ? "1 booking" : `${sorted.length} bookings`}
            </h3>
            {sorted.length === 0 ? (
              <p className="adm-empty">
                Nothing is booked on {formatDate(date)} yet. Use <b>Add booking</b> for a walk-in or a phone booking, or to
                close hours.
              </p>
            ) : (
              sorted.map((b) => <BookingCard key={b.id} b={b} station={names[b.station] ?? b.station} />)
            )}
          </section>
        </>
      )}

      <MenuAdmin items={menu} />
    </AdminShell>
  );
}

function BookingCard({ b, station }: { b: BookingView; station: string }) {
  const range = formatRange(b.hours);
  const live = b.status === "held" || b.status === "confirmed";
  return (
    <article className={`adm-b adm-s-${b.status}`} aria-labelledby={`adm-b-${b.id}`} data-ref={b.ref}>
      <div className="adm-b-head">
        <h4 id={`adm-b-${b.id}`}>
          {station} · {range}
        </h4>
        <span className="adm-status">{STATUS[b.status]}</span>
      </div>
      {b.flags.length > 0 ? (
        <ul className="adm-flags" aria-label="Check">
          {b.flags.map((f) => (
            <li key={f}>{FLAG[f]}</li>
          ))}
        </ul>
      ) : null}
      <div className="adm-b-body">
        <dl>
          <dt>Booking</dt>
          <dd className="adm-ref">{b.ref}</dd>
          <dt>Name</dt>
          <dd>{b.customer.name}</dd>
          <dt>Phone</dt>
          <dd>{b.customer.phone ? <a href={`tel:${b.customer.phone}`}>{formatPhone(b.customer.phone)}</a> : "—"}</dd>
          <dt>Email</dt>
          <dd>{b.customer.email ? <a href={`mailto:${b.customer.email}`}>{b.customer.email}</a> : "—"}</dd>
          <dt>Amount</dt>
          <dd>{rupees(b.amount)}</dd>
          <dt>UPI ID</dt>
          <dd>
            {b.upiRef ? (
              <>
                <span className="adm-upi">{b.upiRef}</span>{" "}
                <small>{b.upiRefSource === "ocr" ? "read from the screenshot" : "typed by the customer"}</small>
              </>
            ) : (
              "—"
            )}
          </dd>
          <dt>Booked</dt>
          <dd>
            {when(b.createdAt)}
            {b.source === "admin" ? <small> · added by you</small> : <small> · online</small>}
          </dd>
          {b.confirmedAt && b.source === "online" ? (
            <>
              <dt>Confirmed</dt>
              <dd>{when(b.confirmedAt)}</dd>
            </>
          ) : null}
          {b.status === "held" && b.holdExpiresAt ? (
            <>
              <dt>Held until</dt>
              <dd>{when(b.holdExpiresAt)}</dd>
            </>
          ) : null}
          {b.reversedAt ? (
            <>
              <dt>Reversed</dt>
              <dd>
                {when(b.reversedAt)}
                {b.reverseReason ? ` · ${b.reverseReason}` : ""}
              </dd>
            </>
          ) : null}
          {b.note ? (
            <>
              <dt>Note</dt>
              <dd>{b.note}</dd>
            </>
          ) : null}
          <dt>Emails</dt>
          <dd>
            <ul className="adm-emails">
              {(Object.keys(EMAIL_KIND) as EmailKind[]).map((k) => (
                <li key={k} className={`adm-e-${b.emails[k].state}`}>
                  {EMAIL_KIND[k]}: {emailText(b.emails[k].state, b.emails[k].attempts)}
                </li>
              ))}
            </ul>
          </dd>
        </dl>
        {b.screenshotPath ? (
          <a className="adm-shot" href={`/api/admin/screenshots/${b.id}`} target="_blank" rel="noopener">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/admin/screenshots/${b.id}`} alt={`Payment screenshot for ${b.ref}`} width={96} height={192} loading="lazy" />
            <span>Open screenshot</span>
          </a>
        ) : null}
      </div>
      {live ? (
        <ReverseBooking
          id={b.id}
          bookingRef={b.ref}
          consequence={`Frees ${station} ${range} on ${formatDate(b.date)}. The customer is not emailed.`}
        />
      ) : null}
    </article>
  );
}
