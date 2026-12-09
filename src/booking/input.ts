// Customer input rules shared by the booking form (blur checks) and the hold route (which also parses with zod).
// Pure: no server imports.

export type CustomerInput = { name: string; phone: string; email: string };
export type CustomerProblems = Partial<Record<keyof CustomerInput, string>>;

export const NAME_MAX = 80;
export const EMAIL_MAX = 254;

/** An Indian mobile number as `+91XXXXXXXXXX`: 10 digits starting 6–9, with an optional +91 or 0 in front. */
export function normalizePhone(raw: string): string | null {
  const compact = raw.trim().replace(/[\s-]/g, "");
  const m = /^(?:\+91|0)?([6-9]\d{9})$/.exec(compact);
  return m ? `+91${m[1]}` : null;
}

/** A loose shape check for the form; the server's zod email check is the authority. */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What is wrong with each field, in words for the form. Empty when all three are fine. */
export function customerProblems(c: CustomerInput): CustomerProblems {
  const out: CustomerProblems = {};
  const name = c.name.trim();
  if (!name) out.name = "Enter the name to book under.";
  else if (name.length > NAME_MAX) out.name = `Keep the name to ${NAME_MAX} characters.`;
  if (!normalizePhone(c.phone)) out.phone = "Enter a 10-digit Indian mobile number, like 98765 43210.";
  const email = c.email.trim();
  if (!EMAIL_SHAPE.test(email) || email.length > EMAIL_MAX) out.email = "Enter an email address, like name@example.com.";
  return out;
}

/** A UPI transaction ID with any spaces removed, or null unless it is exactly 12 digits. */
export function normalizeUpiRef(raw: string): string | null {
  const compact = raw.replace(/\s/g, "");
  return /^\d{12}$/.test(compact) ? compact : null;
}
