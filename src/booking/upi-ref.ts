/**
 * Finding the UPI transaction ID (the 12-digit UTR / UPI reference number) and the amount in OCR text from a
 * payment screenshot. Pure: no I/O, safe for client and server.
 */

const UPI_REF = /^\d{12}$/;

/** A UPI transaction ID is exactly 12 digits. */
export function isUpiRef(s: string): boolean {
  return UPI_REF.test(s);
}

const LABEL = /UTR|UPI\s*(Ref(erence)?|transaction)\s*(No|ID|number)?|Transaction\s*ID|Ref\.?\s*No/gi;
/** How far after a label (in characters) its number may start: the same line or the next one or two. */
const LABEL_REACH = 80;

type Candidate = { value: string; start: number };

/**
 * 12-digit numbers in the text: a run of exactly 12 digits with no digit either side, or three groups of four
 * split by single spaces (`4123 4567 8901`, the way apps print a UTR). A 12-digit stretch of a longer number is
 * not one, and nothing after a `+` is: that is a phone number (`+919876543210`, `+91 98765 43210`).
 */
function candidates(text: string): Candidate[] {
  const found: Candidate[] = [];
  // Maximal runs of digit groups joined by a single space or tab
  for (const m of text.matchAll(/\d+(?:[ \t]\d+)*/g)) {
    const phone = text[m.index - 1] === "+";
    const groups = m[0].split(/[ \t]/);
    if (!phone && groups.length === 3 && groups.every((g) => g.length === 4)) {
      found.push({ value: groups.join(""), start: m.index });
      continue;
    }
    // Otherwise each group stands alone (a 12-digit ID printed next to an amount, say)
    let offset = 0;
    for (const [i, g] of groups.entries()) {
      // After a +, the first group is a country code or a whole phone number
      if (g.length === 12 && !(phone && i === 0)) found.push({ value: g, start: m.index + offset });
      offset += g.length + 1;
    }
  }
  return found;
}

/**
 * The UPI transaction ID in OCR text: the first 12-digit number on or after a label such as "UTR",
 * "UPI Ref No." or "UPI transaction ID"; failing that, the only 12-digit number in the text; else null.
 */
export function findUpiRef(text: string): string | null {
  const nums = candidates(text);
  if (nums.length === 0) return null;
  for (const label of text.matchAll(LABEL)) {
    const end = label.index + label[0].length;
    const next = nums.find((n) => n.start >= end);
    if (next && next.start - end <= LABEL_REACH) return next.value;
  }
  const distinct = new Set(nums.map((n) => n.value));
  return distinct.size === 1 ? nums[0].value : null;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `1300` as printed: plain, Western grouping (`1,300`) and Indian grouping (`1,30,000`). */
function integerForms(n: number): string[] {
  const plain = String(n);
  const western = plain.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const indian = plain.length > 3
    ? `${plain.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${plain.slice(-3)}`
    : plain;
  return [...new Set([plain, western, indian])];
}

/**
 * Whether the amount appears in the text, as `1300`, `1,300` or `1300.00`, with or without `₹`, `Rs` or `INR`.
 * Part of a bigger number (`13,000`, `₹1,300.50`, a long digit run) does not count. OCR often reads `₹` as a
 * `2` stuck to the number (`21,300`), so a lone leading 2 is allowed: this only clears a review flag, and the
 * club's amounts are never in the tens of thousands.
 */
export function amountSeen(text: string, amount: number): boolean {
  if (!Number.isFinite(amount) || amount < 0) return false;
  const whole = Math.floor(amount);
  const paise = Math.round((amount - whole) * 100);
  const ints = integerForms(whole).map(escape).join("|");
  const fraction = paise === 0 ? "(?:\\.00?)?" : `\\.${String(paise).padStart(2, "0")}`;
  // Either a lone "2" stuck to the front (OCR's usual reading of ₹), or no digit just before the number
  const start = "(?:(?<![\\w.,])2|(?<!\\d)(?<!\\d[.,]))";
  const pattern = new RegExp(`${start}(?:${ints})${fraction}(?!\\d|[.,]\\d)`);
  return pattern.test(text);
}
