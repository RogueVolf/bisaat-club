"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DecorMargins, type OrnamentName } from "@/components/Decor";
import { customerProblems, normalizeUpiRef, type CustomerInput, type CustomerProblems } from "@/booking/input";
import { formatHour, isWeekend, type StationId } from "@/booking/rules";

export type StationOption = { id: StationId; name: string; detail: string; weekdayRate: number; weekendRate: number };
type Availability = { taken: Record<StationId, number[]>; startHours: number[] };

type Props = {
  stations: StationOption[];
  dates: string[];
  initial: Availability & { date: string };
  /** The club's WhatsApp number, E.164. */
  whatsapp: string;
  holdMinutes: number;
  /** Whether confirmation emails go out (Gmail is set up). */
  emailOn: boolean;
};

type Step = "choose" | "details" | "pay" | "upload" | "confirm";
type Hold = { id: string; ref: string; amount: number; deadline: number; qr: string; link: string | null };
/** A message for the current step. `whatsapp` adds the WhatsApp link as the way out. */
type Notice = { text: string; whatsapp?: boolean; restart?: boolean };

const STEPS: { step: Step; title: string; orn: [OrnamentName, OrnamentName] }[] = [
  { step: "choose", title: "Pick a time", orn: ["controller", "wheel"] },
  { step: "details", title: "Your details", orn: ["book", "knight"] },
  { step: "pay", title: "Pay with UPI", orn: ["die", "knight"] },
  { step: "upload", title: "Upload the payment screenshot", orn: ["book", "controller"] },
  { step: "confirm", title: "Check the transaction ID", orn: ["knight", "die"] },
];

const MAX_HOURS = 4;
const LAST_END = 23;
const MAX_SIDE = 2000;

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (date: string) => new Date(`${date}T00:00:00Z`);
const dayLabel = (date: string) => `${DAYS[day(date).getUTCDay()]} ${day(date).getUTCDate()} ${MONTHS[day(date).getUTCMonth()]}`;
const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const hoursText = (n: number) => (n === 1 ? "1 hour" : `${n} hours`);
const list = (items: string[]) =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

function mmss(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** Free back-to-back hours from `start`, at most 4 and ending by 11 PM. */
function maxHoursFrom(start: number, a: Availability, station: StationId): number {
  const taken = new Set(a.taken[station]);
  const open = new Set(a.startHours);
  let n = 0;
  while (n < MAX_HOURS && start + n < LAST_END && open.has(start + n) && !taken.has(start + n)) n++;
  return n;
}

/** Scales the screenshot to at most 2000 px on its long side and re-encodes it as JPEG (quality 0.85). */
async function downscale(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/jpeg", 0.85),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function post(url: string, body: BodyInit, json = true): Promise<{ status: number; data: Record<string, unknown>; date: string | null }> {
  const res = await fetch(url, {
    method: "POST",
    body,
    headers: json ? { "Content-Type": "application/json" } : undefined,
    credentials: "same-origin",
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, data, date: res.headers.get("date") };
}

const OFFLINE: Notice = { text: "We couldn't reach the club's booking system. Check your connection and try again." };
const DOWN: Notice = {
  text: "Online booking is unavailable right now. Try again in a few minutes, or WhatsApp us and we'll book you in.",
  whatsapp: true,
};
const BUSY: Notice = { text: "That's a lot of tries in a minute. Wait a moment, then try again." };

export function BookingFlow({ stations, dates, initial, whatsapp, holdMinutes, emailOn }: Props) {
  const already = emailOn
    ? "This booking is already confirmed. The confirmation is in your email."
    : "This booking is already confirmed. WhatsApp us if you need the details again.";
  const router = useRouter();
  const [step, setStep] = useState<Step>("choose");
  const [station, setStation] = useState<StationId>(stations[0].id);
  const [date, setDate] = useState(initial.date);
  const [avail, setAvail] = useState<Record<string, Availability>>({ [initial.date]: initial });
  const [loadingDate, setLoadingDate] = useState<string | null>(null);
  const [start, setStart] = useState<number | null>(null);
  const [hours, setHours] = useState(1);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);

  const [customer, setCustomer] = useState<CustomerInput>({ name: "", phone: "", email: "" });
  const [problems, setProblems] = useState<CustomerProblems>({});
  const [busy, setBusy] = useState(false);

  const [hold, setHold] = useState<Hold | null>(null);
  const [clock, setClock] = useState(0);
  const [reading, setReading] = useState(false);
  const [found, setFound] = useState<string | null>(null);
  const [refInput, setRefInput] = useState("");
  const [refError, setRefError] = useState<string | null>(null);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  const a = avail[date];
  const station0 = stations.find((s) => s.id === station) ?? stations[0];
  const rate = isWeekend(date) ? station0.weekendRate : station0.weekdayRate;
  const taken = new Set(a?.taken[station] ?? []);
  const maxHours = start === null || !a ? 1 : Math.max(1, maxHoursFrom(start, a, station));
  const total = rate * hours;
  const index = STEPS.findIndex((s) => s.step === step);
  const current = STEPS[index];
  const waLink = `https://wa.me/${whatsapp.replace(/^\+/, "")}${hold ? `?text=${encodeURIComponent(`Hi, about my booking ${hold.ref}`)}` : ""}`;

  // Move focus to the new step's heading, so screen readers and keyboards start there
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const h = headingRef.current;
    if (!h) return;
    h.focus({ preventScroll: true });
    // Clear of the sticky header (the heading's scroll-margin-top leaves room for the header and the step count)
    if (h.getBoundingClientRect().top < 110) h.scrollIntoView({ block: "start" });
  }, [step]);

  // The hold countdown ticks while paying and uploading
  useEffect(() => {
    if (!hold || (step !== "pay" && step !== "upload")) return;
    const tick = () => setClock(Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [hold, step]);

  async function loadDay(d: string, force = false) {
    if (avail[d] && !force) return;
    setLoadingDate(d);
    try {
      const res = await fetch(`/api/book/availability?date=${d}`, { cache: "no-store" });
      if (res.status === 200) {
        const body = (await res.json()) as Availability;
        setAvail((prev) => ({ ...prev, [d]: { taken: body.taken, startHours: body.startHours } }));
      } else {
        setNotice(res.status === 503 ? DOWN : { text: "We couldn't load the free times for that day. Pick it again to retry." });
      }
    } catch {
      setNotice(OFFLINE);
    } finally {
      setLoadingDate((cur) => (cur === d ? null : cur));
    }
  }

  function pickStation(id: StationId) {
    setStation(id);
    setStart(null);
    setHours(1);
  }

  function pickDate(d: string) {
    setDate(d);
    setStart(null);
    setHours(1);
    setNotice(null);
    void loadDay(d);
  }

  function pickHour(h: number) {
    setStart(h);
    setPickError(null);
    if (a) setHours((n) => Math.min(n, Math.max(1, maxHoursFrom(h, a, station))));
  }

  function toDetails() {
    if (start === null) {
      setPickError("Pick a start time to continue.");
      return;
    }
    setNotice(null);
    setStep("details");
  }

  function setField(field: keyof CustomerInput, value: string) {
    setCustomer((c) => ({ ...c, [field]: value }));
    // An error clears as soon as the field is right; it is only added again on leaving the field
    if (problems[field] && !customerProblems({ ...customer, [field]: value })[field]) {
      setProblems((p) => ({ ...p, [field]: undefined }));
    }
  }

  function checkField(field: keyof CustomerInput) {
    if (!customer[field].trim()) return;
    setProblems((p) => ({ ...p, [field]: customerProblems(customer)[field] }));
  }

  async function holdSlot() {
    const bad = customerProblems(customer);
    setProblems(bad);
    if (Object.keys(bad).length > 0 || start === null || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const sent = Date.now();
      const r = await post(
        "/api/book/hold",
        JSON.stringify({ station, date, start, hours, name: customer.name, phone: customer.phone, email: customer.email }),
      );
      if (r.status === 201) {
        const d = r.data as { id: string; ref: string; amount: number; holdExpiresAt: string; upi: { qr: string; link: string | null } };
        // Count down from the server's clock: the time left as the server sees it, from when the reply arrived
        const serverNow = r.date ? Date.parse(r.date) : NaN;
        const left = Date.parse(d.holdExpiresAt) - (Number.isFinite(serverNow) ? serverNow : sent);
        setHold({ id: d.id, ref: d.ref, amount: d.amount, deadline: Date.now() + left, qr: d.upi.qr, link: d.upi.link });
        setStep("pay");
      } else if (r.status === 409) {
        const lost = (r.data.hours as number[] | undefined) ?? [start];
        setAvail((prev) => ({
          ...prev,
          [date]: { ...prev[date], taken: { ...prev[date].taken, [station]: [...new Set([...prev[date].taken[station], ...lost])] } },
        }));
        setStart(null);
        setHours(1);
        setStep("choose");
        setNotice({ text: `${list(lost.map(formatHour))} ${lost.length === 1 ? "was" : "were"} just taken. Pick another time.` });
        void loadDay(date, true);
      } else if (r.status === 400 && r.data.reason === "invalid") {
        setProblems(customerProblems(customer));
        setNotice({ text: "Something in your details didn't go through. Check them and try again." });
      } else if (r.status === 400) {
        setStart(null);
        setStep("choose");
        setNotice({ text: "That time can't be booked any more. Pick another time." });
        void loadDay(date, true);
      } else if (r.status === 429 && r.data.reason === "too-many-holds") {
        setNotice({
          text: `This connection already has several slots on hold. Finish paying for one, or wait ${holdMinutes} minutes and try again.`,
          whatsapp: true,
        });
      } else if (r.status === 429) {
        setNotice(BUSY);
      } else {
        setNotice(DOWN);
      }
    } catch {
      setNotice(OFFLINE);
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File | undefined) {
    if (!file || !hold || reading) return;
    setNotice(null);
    setReading(true);
    try {
      let image: Blob;
      try {
        image = await downscale(file);
      } catch {
        setNotice({ text: "We couldn't open that image. Try another screenshot: a PNG or JPEG works best." });
        return;
      }
      const form = new FormData();
      form.append("file", image, "screenshot.jpg");
      const r = await post(`/api/book/${hold.id}/screenshot`, form, false);
      if (r.status === 200) {
        const ref = typeof r.data.ref === "string" ? r.data.ref : null;
        setFound(ref);
        setRefInput(ref ?? "");
        setRefError(null);
        setStep("confirm");
      } else if (r.status === 400) {
        setNotice({ text: "We couldn't read that image. Try another screenshot." });
      } else if (r.status === 409 && r.data.reason === "taken-late") {
        setNotice({ text: "Your hold ran out and someone else has booked these hours. WhatsApp us and we'll refund your payment.", whatsapp: true });
      } else if (r.status === 409) {
        setNotice({ text: already, whatsapp: !emailOn });
      } else if (r.status === 404) {
        setNotice({ text: "We couldn't find this booking any more. Start again, or WhatsApp us.", whatsapp: true, restart: true });
      } else if (r.status === 429) {
        setNotice(BUSY);
      } else {
        setNotice(DOWN);
      }
    } catch {
      setNotice(OFFLINE);
    } finally {
      setReading(false);
    }
  }

  async function confirm() {
    if (!hold || busy) return;
    const ref = normalizeUpiRef(refInput);
    if (!ref) {
      setRefError("A UPI transaction ID is 12 digits. Find it on the payment screenshot or in your UPI app's history.");
      return;
    }
    setRefError(null);
    setNotice(null);
    setBusy(true);
    try {
      const r = await post(`/api/book/${hold.id}/confirm`, JSON.stringify({ upiRef: ref, source: ref === found ? "ocr" : "typed" }));
      if (r.status === 200 && typeof r.data.doneUrl === "string") {
        router.push(r.data.doneUrl);
        return;
      }
      const reason = r.data.reason;
      if (reason === "duplicate-ref") {
        setNotice({ text: "This transaction ID is already on another booking. Check it, or WhatsApp us.", whatsapp: true });
      } else if (reason === "taken-late") {
        setNotice({ text: "Your hold ran out and someone else has booked these hours. WhatsApp us and we'll refund your payment.", whatsapp: true });
      } else if (reason === "no-screenshot") {
        setStep("upload");
        setNotice({ text: "Upload the payment screenshot first, then confirm." });
      } else if (reason === "already") {
        setNotice({ text: already, whatsapp: !emailOn });
      } else if (r.status === 400) {
        setRefError("A UPI transaction ID is 12 digits. Find it on the payment screenshot or in your UPI app's history.");
      } else if (r.status === 404) {
        setNotice({ text: "We couldn't find this booking any more. Start again, or WhatsApp us.", whatsapp: true, restart: true });
      } else if (r.status === 429) {
        setNotice(BUSY);
      } else {
        setNotice(DOWN);
      }
    } catch {
      setNotice(OFFLINE);
    } finally {
      setBusy(false);
    }
  }

  function restart() {
    setHold(null);
    setFound(null);
    setRefInput("");
    setStart(null);
    setHours(1);
    setNotice(null);
    setStep("choose");
    void loadDay(date, true);
  }

  // Until the first tick, the full hold is shown
  const full = holdMinutes * 60_000;
  const left = hold ? Math.min(full, clock ? hold.deadline - clock : full) : 0;
  const expired = hold !== null && clock > 0 && left <= 0;
  const slotLine =
    start === null ? null : `${station0.name} · ${dayLabel(date)} · ${formatHour(start)} to ${formatHour(start + hours)}`;

  return (
    <section className="bk">
      <div className="bk-card">
        <DecorMargins left={current.orn[0]} right={current.orn[1]} />
        <p className="bk-count">
          Step {index + 1} of {STEPS.length}
        </p>
        <h2 id="bk-step" ref={headingRef} tabIndex={-1}>
          {current.title}
        </h2>

        <div className="bk-status" role="status" aria-live="polite">
          {notice ? (
            <p className="bk-notice">
              {notice.text}{" "}
              {notice.whatsapp ? (
                <a href={waLink} target="_blank" rel="noopener">
                  WhatsApp us
                </a>
              ) : null}
              {notice.restart ? (
                <button type="button" className="bk-link" onClick={restart}>
                  Start again
                </button>
              ) : null}
            </p>
          ) : null}
        </div>

        {step === "choose" ? (
          <>
            <fieldset className="bk-set">
              <legend>Station</legend>
              <div className="bk-stations">
                {stations.map((s) => (
                  <label key={s.id} className="bk-station">
                    <input type="radio" name="station" value={s.id} checked={station === s.id} onChange={() => pickStation(s.id)} />
                    <span className="bk-station-name">{s.name}</span>
                    {s.detail ? <span className="bk-station-detail">{s.detail}</span> : null}
                    <span className="bk-rates">
                      <span>{rupees(s.weekdayRate)} an hour on weekdays</span>
                      <span>{rupees(s.weekendRate)} on weekends</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="bk-set">
              <legend>Day</legend>
              <div className="bk-days">
                {dates.map((d) => (
                  <label key={d} className="bk-day">
                    <input type="radio" name="day" value={d} checked={date === d} onChange={() => pickDate(d)} aria-label={dayLabel(d)} />
                    <span className="bk-day-wd">{DAYS[day(d).getUTCDay()]}</span>
                    <span className="bk-day-n">{day(d).getUTCDate()}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="bk-set" aria-busy={loadingDate === date}>
              <legend>Start time</legend>
              {a ? (
                a.startHours.length > 0 ? (
                  <div className={loadingDate === date ? "bk-hours bk-loading" : "bk-hours"}>
                    {a.startHours.map((h) => {
                      const isTaken = taken.has(h);
                      const inRange = start !== null && h > start && h < start + hours;
                      return (
                        <label key={h} className={inRange ? "bk-hour bk-in" : "bk-hour"}>
                          <input
                            type="radio"
                            name="hour"
                            value={h}
                            disabled={isTaken}
                            checked={start === h}
                            onChange={() => pickHour(h)}
                            aria-label={isTaken ? `${formatHour(h)}, booked` : formatHour(h)}
                          />
                          <span className="bk-hour-t">{formatHour(h)}</span>
                          {isTaken ? <span className="bk-hour-b">Booked</span> : null}
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <p className="bk-empty">No start times are left on this day. Pick another day.</p>
                )
              ) : (
                <div className="bk-hours bk-loading" aria-hidden="true">
                  {initial.startHours.map((h) => (
                    <span key={h} className="bk-hour bk-ghost" />
                  ))}
                </div>
              )}
              <p className="bk-error bk-pick-error" id="bk-pick-error">
                {pickError}
              </p>
            </fieldset>

            <div className="bk-set bk-length">
              <span className="bk-legend" id="bk-len">
                How long
              </span>
              <div className="bk-stepper" role="group" aria-labelledby="bk-len">
                <button type="button" aria-label="Remove an hour" disabled={hours <= 1} onClick={() => setHours((n) => Math.max(1, n - 1))}>
                  −
                </button>
                <output aria-live="polite">{hoursText(hours)}</output>
                <button
                  type="button"
                  aria-label="Add an hour"
                  disabled={start === null || hours >= maxHours}
                  onClick={() => setHours((n) => Math.min(maxHours, n + 1))}
                >
                  +
                </button>
              </div>
              <p className="bk-hint">
                {start !== null && maxHours < MAX_HOURS
                  ? `Up to ${hoursText(maxHours)} from ${formatHour(start)}: the next hour is booked or past closing.`
                  : "1 to 4 hours, back to back."}
              </p>
            </div>

            <p className="bk-total" aria-live="polite">
              <b>{rupees(total)}</b>{" "}
              <span>{start === null ? `for ${hoursText(hours)}` : `${hoursText(hours)}, ${formatHour(start)} to ${formatHour(start + hours)}`}</span>
            </p>
            <div className="bk-actions">
              <button type="button" className="bk-primary" onClick={toDetails} aria-describedby="bk-pick-error">
                Continue to your details
              </button>
            </div>
          </>
        ) : null}

        {step === "details" ? (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void holdSlot();
            }}
          >
            <p className="bk-summary">
              {slotLine} · <b>{rupees(total)}</b>
            </p>
            <p className="bk-hint">We use these only for this booking and its emails.</p>
            <div className="bk-field">
              <label htmlFor="bk-name">Name</label>
              <input
                id="bk-name"
                name="name"
                autoComplete="name"
                maxLength={80}
                value={customer.name}
                onChange={(e) => setField("name", e.target.value)}
                onBlur={() => checkField("name")}
                aria-invalid={Boolean(problems.name)}
                aria-describedby="bk-name-error"
              />
              <p className="bk-error" id="bk-name-error">{problems.name}</p>
            </div>
            <div className="bk-field">
              <label htmlFor="bk-phone">Mobile number</label>
              <input
                id="bk-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="98765 43210"
                maxLength={20}
                value={customer.phone}
                onChange={(e) => setField("phone", e.target.value)}
                onBlur={() => checkField("phone")}
                aria-invalid={Boolean(problems.phone)}
                aria-describedby="bk-phone-error"
              />
              <p className="bk-error" id="bk-phone-error">{problems.phone}</p>
            </div>
            <div className="bk-field">
              <label htmlFor="bk-email">Email</label>
              <input
                id="bk-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                maxLength={254}
                value={customer.email}
                onChange={(e) => setField("email", e.target.value)}
                onBlur={() => checkField("email")}
                aria-invalid={Boolean(problems.email)}
                aria-describedby="bk-email-error"
              />
              <p className="bk-error" id="bk-email-error">{problems.email}</p>
            </div>
            <p className="bk-hint">Holding keeps these hours for you for {holdMinutes} minutes while you pay.</p>
            <div className="bk-actions">
              <button type="submit" className="bk-primary" aria-busy={busy}>
                {busy ? "Holding…" : "Hold this slot"}
              </button>
              <button type="button" className="bk-secondary" onClick={() => setStep("choose")}>
                Change the time
              </button>
            </div>
          </form>
        ) : null}

        {step === "pay" && hold ? (
          <>
            <p className="bk-amount">
              <span>Pay</span> <b data-testid="amount">{rupees(hold.amount)}</b>
            </p>
            <p className="bk-summary">
              {slotLine} · Reference <b>{hold.ref}</b>
            </p>
            <div className="bk-qr">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={hold.qr} width={240} height={240} alt="UPI QR code for paying Bisaat Club" />
            </div>
            <div className="bk-qr-actions">
              <a className="bk-secondary" href={hold.qr} download="bisaat-club-upi-qr.png">
                Download QR
              </a>
              {hold.link ? (
                <a className="bk-secondary" href={hold.link}>
                  Open UPI app
                </a>
              ) : null}
            </div>
            <p className="bk-hint">
              On this phone? Download the QR, then open it from your UPI app&apos;s scanner (choose the image from your gallery).
            </p>
            <Countdown left={left} expired={expired} holdMinutes={holdMinutes} />
            <div className="bk-actions">
              <button type="button" className="bk-primary" onClick={() => { setNotice(null); setStep("upload"); }}>
                I&apos;ve paid: upload screenshot
              </button>
            </div>
          </>
        ) : null}

        {step === "upload" && hold ? (
          <>
            <p className="bk-summary">
              {rupees(hold.amount)} · Reference <b>{hold.ref}</b>
            </p>
            <Countdown left={left} expired={expired} holdMinutes={holdMinutes} />
            <div className="bk-field">
              <label htmlFor="bk-file" className="bk-drop">
                <span className="bk-drop-title">Payment screenshot</span>
                <span className="bk-drop-hint">
                  {reading ? "Reading your screenshot…" : "Choose the screenshot of the finished payment from your gallery."}
                </span>
              </label>
              <input
                id="bk-file"
                className="bk-file"
                type="file"
                accept="image/*"
                disabled={reading}
                onChange={(e) => {
                  void upload(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </div>
            <div className="bk-actions">
              <button type="button" className="bk-secondary" onClick={() => setStep("pay")} disabled={reading}>
                Back to the QR
              </button>
            </div>
          </>
        ) : null}

        {step === "confirm" && hold ? (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void confirm();
            }}
          >
            <p className="bk-summary">
              {slotLine} · {rupees(hold.amount)}
            </p>
            {found ? (
              <p>We found this transaction ID. Check it matches your payment, or correct it.</p>
            ) : (
              <p>
                We couldn&apos;t read the transaction ID. Type the 12-digit UPI transaction ID (UTR / UPI Ref No.) from your
                payment screenshot.
              </p>
            )}
            <div className="bk-field">
              <label htmlFor="bk-ref">UPI transaction ID</label>
              <input
                id="bk-ref"
                name="upiRef"
                inputMode="numeric"
                autoComplete="off"
                maxLength={16}
                className="bk-ref"
                value={refInput}
                onChange={(e) => {
                  setRefInput(e.target.value);
                  if (refError && normalizeUpiRef(e.target.value)) setRefError(null);
                }}
                onBlur={() => {
                  if (refInput.trim() && !normalizeUpiRef(refInput)) {
                    setRefError("A UPI transaction ID is 12 digits. Find it on the payment screenshot or in your UPI app's history.");
                  }
                }}
                aria-invalid={Boolean(refError)}
                aria-describedby="bk-ref-error"
              />
              <p className="bk-error" id="bk-ref-error">{refError}</p>
            </div>
            <div className="bk-actions">
              <button type="submit" className="bk-primary" aria-busy={busy}>
                {busy ? "Confirming…" : "Confirm booking"}
              </button>
              <button type="button" className="bk-secondary" onClick={() => { setNotice(null); setStep("upload"); }}>
                Upload a different screenshot
              </button>
            </div>
          </form>
        ) : null}
      </div>
    </section>
  );
}

function Countdown({ left, expired, holdMinutes }: { left: number; expired: boolean; holdMinutes: number }) {
  if (expired) {
    return (
      <p className="bk-timer bk-timer-out">
        Your {holdMinutes}-minute hold has ended. Paid already? Upload the screenshot anyway: we&apos;ll confirm it if the hours are
        still free.
      </p>
    );
  }
  return (
    <p className="bk-timer">
      Held for you for{" "}
      <b role="timer" aria-live="off">
        {mmss(left)}
      </b>
    </p>
  );
}
