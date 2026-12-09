"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { formatHour, type StationId } from "@/booking/rules";

/**
 * The admin page's two dialogs: adding a booking, and reversing one. Both are native modal <dialog>s, so the
 * page behind is inert while open (focus stays inside) and Escape closes them; focus goes back to the button
 * that opened them.
 */

type Res = { status: number; data: Record<string, unknown> };

async function postJson(url: string, body: unknown): Promise<Res> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    credentials: "same-origin",
    cache: "no-store",
  });
  return { status: res.status, data: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

const OFFLINE = "We couldn't reach the booking system. Check the connection and try again.";
const DOWN = "The booking system is unavailable right now. Try again in a minute.";
const SIGNED_OUT = "Your session has ended. Sign in again, then retry.";

function Dialog({
  open,
  onClose,
  titleId,
  opener,
  children,
}: {
  open: boolean;
  onClose: () => void;
  titleId: string;
  /** The button that opened it, given explicitly: Safari does not focus a button on click. */
  opener: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      d.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="adm-dialog"
      aria-labelledby={titleId}
      onCancel={(e) => {
        // Escape: let React state drive the close
        e.preventDefault();
        onClose();
      }}
      onClose={() => {
        const o = opener.current;
        if (o && document.contains(o)) o.focus();
        if (open) onClose();
      }}
    >
      {children}
    </dialog>
  );
}

type StationOption = { id: StationId; name: string };

export function AddBooking({
  stations,
  date,
  today,
  currentHour,
  firstHour,
  lastHour,
}: {
  stations: StationOption[];
  date: string;
  /** Today in IST and the hour under way, from the server: today only that hour onwards can be added. */
  today: string;
  currentHour: number;
  firstHour: number;
  lastHour: number;
}) {
  const router = useRouter();
  const titleId = useId();
  const openerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState<string | null>(null);
  const earliest = (d: string) => (d === today ? Math.max(firstHour, currentHour) : firstHour);
  const [day, setDay] = useState(date);
  const [start, setStart] = useState(earliest(date));
  const [hours, setHours] = useState(1);
  const from = earliest(day);
  const startHours = Array.from({ length: Math.max(0, lastHour - from + 1) }, (_, i) => from + i);
  const maxHours = Math.max(1, lastHour - start + 1);

  /** A new day: keep the start if it is still offered, else the first hour offered, and re-clamp the length. */
  function pickDay(d: string) {
    setDay(d);
    const s = Math.min(Math.max(start, earliest(d)), lastHour);
    setStart(s);
    setHours((n) => Math.min(n, lastHour - s + 1));
  }

  function close() {
    setOpen(false);
    setError(null);
    setFieldErrors({});
  }

  async function submit(form: HTMLFormElement) {
    if (busy) return;
    const f = new FormData(form);
    const text = (k: string) => String(f.get(k) ?? "").trim();
    const name = text("name");
    if (!name) {
      setFieldErrors({ name: "Enter a name, or a reason like “Blocked: maintenance”." });
      return;
    }
    const amountText = text("amount");
    const body = {
      station: text("station"),
      date: text("date"),
      start,
      hours,
      name,
      ...(text("phone") ? { phone: text("phone") } : {}),
      ...(text("email") ? { email: text("email") } : {}),
      ...(text("note") ? { note: text("note") } : {}),
      ...(amountText ? { amount: Number(amountText) } : {}),
    };
    if (amountText && !(Number.isInteger(body.amount) && (body.amount as number) >= 0)) {
      setFieldErrors({ amount: "Enter the amount in whole rupees, like 700, or leave it empty." });
      return;
    }
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      const r = await postJson("/api/admin/bookings", body);
      if (r.status === 201) {
        const label = `${stations.find((s) => s.id === body.station)?.name ?? body.station}, ${formatHour(start)} to ${formatHour(start + hours)}`;
        setDone(`Booking added: ${label}.`);
        setOpen(false);
        form.reset();
        setDay(date);
        setStart(earliest(date));
        setHours(1);
        if (body.date !== date) router.push(`/admin?date=${body.date}`);
        else router.refresh();
      } else if (r.status === 409) {
        const taken = (r.data.hours as number[] | undefined) ?? [];
        setError(
          `${taken.map(formatHour).join(", ") || "Those hours"} ${taken.length === 1 ? "is" : "are"} already booked on that station. Pick other hours.`,
        );
      } else if (r.status === 400) {
        const fields = (r.data.fields as string[] | undefined) ?? [];
        const errs: Record<string, string> = {};
        if (fields.includes("phone")) errs.phone = "Enter a 10-digit Indian mobile number, or an international one starting with +.";
        if (fields.includes("email")) errs.email = "Enter an email address, like name@example.com, or leave it empty.";
        if (fields.includes("date")) errs.date = "Pick today or a day in the next 90 days.";
        if (fields.includes("start") || fields.includes("hours")) errs.start = "Pick hours that haven't passed yet.";
        if (fields.includes("name")) errs.name = "Enter a name of up to 80 characters.";
        if (fields.includes("note")) errs.note = "Keep the note to 200 characters.";
        setFieldErrors(errs);
        if (Object.keys(errs).length === 0) setError("Something in the form didn't go through. Check it and try again.");
      } else if (r.status === 401) {
        setError(SIGNED_OUT);
      } else {
        setError(DOWN);
      }
    } catch {
      setError(OFFLINE);
    } finally {
      setBusy(false);
    }
  }

  const fieldError = (k: string) => (
    <p className="bk-error" id={`adm-add-${k}-error`}>
      {fieldErrors[k]}
    </p>
  );

  return (
    <>
      <button
        ref={openerRef}
        type="button"
        className="bk-primary adm-add"
        onClick={() => {
          setDone(null);
          setOpen(true);
        }}
      >
        Add booking
      </button>
      <p className="adm-done" role="status">
        {done}
      </p>
      <Dialog open={open} onClose={close} titleId={titleId} opener={openerRef}>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit(e.currentTarget);
          }}
        >
          <h2 id={titleId}>Add booking</h2>
          <p className="bk-hint">It is confirmed at once and blocks the hours on the booking page. No screenshot needed.</p>
          <div className="bk-field">
            <label htmlFor="adm-add-station">Station</label>
            <select id="adm-add-station" name="station" defaultValue={stations[0]?.id} data-autofocus>
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="bk-field">
            <label htmlFor="adm-add-date">Day</label>
            <input
              id="adm-add-date"
              name="date"
              type="date"
              value={day}
              onChange={(e) => pickDay(e.target.value)}
              required
              aria-invalid={Boolean(fieldErrors.date)}
              aria-describedby="adm-add-date-error"
            />
            {fieldError("date")}
          </div>
          <div className="adm-row">
            <div className="bk-field">
              <label htmlFor="adm-add-start">Start</label>
              <select
                id="adm-add-start"
                name="start"
                value={start}
                onChange={(e) => {
                  const s = Number(e.target.value);
                  setStart(s);
                  setHours((n) => Math.min(n, lastHour - s + 1));
                }}
                aria-invalid={Boolean(fieldErrors.start)}
                aria-describedby="adm-add-start-error"
              >
                {startHours.map((h) => (
                  <option key={h} value={h}>
                    {formatHour(h)}
                  </option>
                ))}
              </select>
              {startHours.length === 0 ? <p className="bk-hint">No hours are left today. Pick another day.</p> : null}
            </div>
            <div className="bk-field">
              <label htmlFor="adm-add-hours">Hours</label>
              <select id="adm-add-hours" name="hours" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                {Array.from({ length: maxHours }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n === 1 ? "1 hour" : `${n} hours`} (to {formatHour(start + n)})
                  </option>
                ))}
              </select>
            </div>
          </div>
          {fieldError("start")}
          <div className="bk-field">
            <label htmlFor="adm-add-name">Name</label>
            <input
              id="adm-add-name"
              name="name"
              maxLength={80}
              autoComplete="off"
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby="adm-add-name-hint adm-add-name-error"
              onChange={() => fieldErrors.name && setFieldErrors((e) => ({ ...e, name: "" }))}
            />
            <p className="bk-hint" id="adm-add-name-hint">
              The customer&apos;s name, or a reason such as “Blocked: maintenance” to close the hours.
            </p>
            {fieldError("name")}
          </div>
          <div className="bk-field">
            <label htmlFor="adm-add-phone">Mobile number (optional)</label>
            <input
              id="adm-add-phone"
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              maxLength={20}
              aria-invalid={Boolean(fieldErrors.phone)}
              aria-describedby="adm-add-phone-error"
            />
            {fieldError("phone")}
          </div>
          <div className="bk-field">
            <label htmlFor="adm-add-email">Email (optional)</label>
            <input
              id="adm-add-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="off"
              maxLength={254}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby="adm-add-email-hint adm-add-email-error"
            />
            <p className="bk-hint" id="adm-add-email-hint">
              With an email, the customer gets a confirmation and a reminder.
            </p>
            {fieldError("email")}
          </div>
          <div className="bk-field">
            <label htmlFor="adm-add-amount">Amount paid in ₹ (optional)</label>
            <input
              id="adm-add-amount"
              name="amount"
              inputMode="numeric"
              autoComplete="off"
              maxLength={7}
              aria-invalid={Boolean(fieldErrors.amount)}
              aria-describedby="adm-add-amount-error"
            />
            {fieldError("amount")}
          </div>
          <div className="bk-field">
            <label htmlFor="adm-add-note">Note (optional)</label>
            <input
              id="adm-add-note"
              name="note"
              maxLength={200}
              autoComplete="off"
              placeholder="paid cash"
              aria-invalid={Boolean(fieldErrors.note)}
              aria-describedby="adm-add-note-error"
            />
            {fieldError("note")}
          </div>
          <p className="bk-error adm-dialog-error" role="alert">
            {error}
            {error === SIGNED_OUT ? (
              <>
                {" "}
                <Link href="/admin/login" prefetch={false}>
                  Sign in
                </Link>
              </>
            ) : null}
          </p>
          <div className="bk-actions">
            <button type="submit" className="bk-primary" aria-busy={busy} disabled={startHours.length === 0}>
              {busy ? "Saving…" : "Save booking"}
            </button>
            <button type="button" className="bk-secondary" onClick={close}>
              Cancel
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

export function ReverseBooking({ id, bookingRef, consequence }: { id: string; bookingRef: string; consequence: string }) {
  const router = useRouter();
  const titleId = useId();
  const openerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [passkeyError, setPasskeyError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function close() {
    setOpen(false);
    setPasskeyError(null);
    setError(null);
  }

  async function submit(form: HTMLFormElement) {
    if (busy) return;
    const f = new FormData(form);
    const passkey = String(f.get("passkey") ?? "");
    const reason = String(f.get("reason") ?? "").trim();
    if (!passkey) {
      setPasskeyError("Enter the passkey to reverse this booking.");
      return;
    }
    setBusy(true);
    setPasskeyError(null);
    setError(null);
    try {
      const r = await postJson(`/api/admin/bookings/${id}/reverse`, { passkey, ...(reason ? { reason } : {}) });
      if (r.status === 200) {
        form.reset();
        setOpen(false);
        router.refresh();
      } else if (r.status === 403 && r.data.reason === "passkey") {
        setPasskeyError("That passkey didn't match. Check it and try again.");
        form.querySelector<HTMLInputElement>("input[name=passkey]")?.select();
      } else if (r.status === 429) {
        setError("That's 5 passkeys that didn't match in a minute. Wait a minute, then try again.");
      } else if (r.status === 409) {
        setError("This booking can't be reversed any more: it is already reversed or has expired. Close this to see it.");
        router.refresh();
      } else if (r.status === 401) {
        setError(SIGNED_OUT);
      } else {
        setError(DOWN);
      }
    } catch {
      setError(OFFLINE);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="adm-b-actions">
      <button
        ref={openerRef}
        type="button"
        className="bk-secondary adm-danger"
        onClick={() => setOpen(true)}
        aria-label={`Reverse ${bookingRef}`}
      >
        Reverse
      </button>
      <Dialog open={open} onClose={close} titleId={titleId} opener={openerRef}>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit(e.currentTarget);
          }}
        >
          <h2 id={titleId}>Reverse booking {bookingRef}?</h2>
          <p className="adm-consequence">{consequence}</p>
          <p className="bk-hint">The booking is kept, marked reversed. Tell the customer yourself.</p>
          <div className="bk-field">
            <label htmlFor={`adm-rev-pk-${id}`}>Passkey</label>
            <input
              id={`adm-rev-pk-${id}`}
              name="passkey"
              type="password"
              autoComplete="current-password"
              maxLength={512}
              data-autofocus
              aria-invalid={Boolean(passkeyError)}
              aria-describedby={`adm-rev-pk-${id}-error`}
              onChange={() => passkeyError && setPasskeyError(null)}
            />
            <p className="bk-error" id={`adm-rev-pk-${id}-error`}>
              {passkeyError}
            </p>
          </div>
          <div className="bk-field">
            <label htmlFor={`adm-rev-reason-${id}`}>Reason (optional)</label>
            <input id={`adm-rev-reason-${id}`} name="reason" maxLength={200} autoComplete="off" />
          </div>
          <p className="bk-error adm-dialog-error" role="alert">
            {error}
            {error === SIGNED_OUT ? (
              <>
                {" "}
                <Link href="/admin/login" prefetch={false}>
                  Sign in
                </Link>
              </>
            ) : null}
          </p>
          <div className="bk-actions">
            <button type="submit" className="bk-primary adm-danger-primary" aria-busy={busy}>
              {busy ? "Reversing…" : `Reverse booking ${bookingRef}`}
            </button>
            <button type="button" className="bk-secondary" onClick={close}>
              Keep booking
            </button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
