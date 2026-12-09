# Online slot booking with UPI, and an admin page

Status: draft for owner review. Date: 7 Dec 2026. This is phase 3.

## Why

Customers ask to book on WhatsApp today, and the owner tracks bookings by hand. The owner wants:

- customers to see which hours are free and book a slot themselves;
- payment by the club's own UPI QR, with no payment gateway and no fees;
- one place, behind a passkey, to see every booking, add bookings taken in person or on WhatsApp, and undo a booking.

The club opens on 12 December 2026. The owner wants free services wherever possible.

## Goals

- **Live availability:** a customer can see which hours are free for each station and book one or more back-to-back hours in a few minutes on a phone.
- **No double booking:** two people can never hold or book the same station-hour, even at the same moment.
- **Visible at once:** a booking made by a customer or by the owner shows as taken on the public page immediately.
- **Emails:**
  - the customer gets a confirmation email, and a reminder email 15 minutes before the slot;
  - the owner gets an email for every booking, with the details, the slot, the UPI transaction ID and the screenshot.
- **Admin page:** the owner sees every booking with all of those details, can add a booking, and can reverse one.
- **Running cost: ₹0.** Every service used is on a free tier.

## Non-goals

- A payment gateway, or automatic checking that money arrived. The owner matches the transaction ID against their UPI app.
- Refunds through the site. The owner refunds by hand in their UPI app.
- WhatsApp messages. The owner picked email to stay free; WhatsApp can be added later.
- Customer accounts or logins.
- Student Hour pricing online. It stays a desk deal, because a student ID is checked in person.
- Booking the library or the chill pass. They are not booked by the hour.

## Anti-goals

- A slot shown as free that is already taken, or two confirmed bookings for one station-hour.
- Customer names, phone numbers, emails or screenshots readable by anyone but the owner.
- A weaker CSP or security headers on the existing pages.
- Any paid API.
- A booking lost because an email failed. The booking is saved first, and the emails follow.

## Decided with the owner

- **Stations:** the three hourly items from the price list:
  - `ps5-couch`: PS5 couch station, up to 4 players;
  - `ps5-sim`: PS5 sim rig;
  - `xbox-sim`: Xbox sim rig.
- **Slots:**
  - one-hour slots on the hour, from 11 AM, so the first is 11–12 and the last is 10–11 PM;
  - a booking is one or more back-to-back hours on one station on one day;
  - the price is the sum of each hour's rate: weekday rate Monday to Friday, weekend rate Saturday and Sunday, from the existing `prices` collection.
- **Flow:** details first, then payment, then the screenshot, then the transaction ID check, then confirmed.
- **Transaction ID:** read from the screenshot by free OCR (Tesseract) on our own server.
  - **Found:** the customer confirms it, or corrects it.
  - **Not found:** the customer types it in.
  - **Either way, confirmed straight away.** There is no waiting for the owner to approve.
- **Email, not WhatsApp,** sent through the owner's Gmail with an app password.
- **Admin passkey:** set by the owner as a Vercel environment variable.
- **Student Hour:** not offered online.

## Approaches

- **A. Build it into the current site (picked).** The same Next.js app and MongoDB, plus Vercel Blob for screenshots, Gmail for email, and a free outside scheduler for reminders. It keeps one site, one database and the existing security setup.
- **B. An off-the-shelf booking tool** (Cal.com and similar). Rejected: these tools have no UPI screenshot step, and the free tiers don't cover custom payment steps.
- **C. Google Forms or Sheets.** Rejected: they can't show live availability on the site or stop double bookings.

## Design

### Customer flow: `/book`

1. **Choose.**
   - The customer picks a station, a day and a start hour, then the number of hours: 1 to 4, and never past 11 PM. Taken hours show as taken.
   - The days offered run from today (or 12 Dec 2026 before opening) to 14 days ahead. Hours already started today are not offered.
   - The price total updates as they choose.
2. **Details.**
   - Fields: name, phone (Indian mobile, 10 digits; `+91` added) and email. All three are required.
   - A short line says these are used only for this booking and its emails.
3. **Hold.**
   - Submitting the details holds the hours for 10 minutes and creates the booking with status `held`.
   - If any hour was taken meanwhile, the customer is told which, and picks again. Nothing is held.
4. **Pay.**
   - The page shows:
     - the amount;
     - the club's UPI QR image, with a download button;
     - a countdown for the hold.
   - If the owner sets a UPI ID, it also shows an "Open UPI app" button: a `upi://pay` link with the payee, name, amount and a note of the booking reference. A customer on a phone cannot scan a QR on their own screen, so this matters.
   - Then: "Paid? Upload the screenshot."
5. **Upload.**
   - A screenshot is required.
   - The customer uploads one image: JPEG, PNG or WebP. The browser scales it down to at most 2000 px on the long side and sends it as JPEG, so the upload stays well under Vercel's 4.5 MB request limit. The server refuses anything over 4 MB.
   - The server re-encodes it to WebP, which strips metadata and shrinks it, and stores it privately in Vercel Blob.
   - The server then runs OCR for the transaction ID.
6. **Confirm the ID.**
   - **Found:** "We found this transaction ID: 412345678901. Is that right?" They confirm it or edit it.
   - **Not found:** "We couldn't read the transaction ID. Please type the 12-digit UPI transaction ID (UTR / UPI Ref No.)."
   - On confirm, the server:
     - checks the ID is 12 digits;
     - checks it has not been used on any booking, including reversed ones (unique). If it has, the customer sees: "This transaction ID is already on another booking. Check it, or WhatsApp us.";
     - checks the hold is still live, or that the hours are still free if the hold has just lapsed;
     - marks the booking `confirmed`.
7. **Confirmed.**
   - The customer lands on `/book/done/<token>`, which reuses the hidden page's design: "You're booked.", the slot, the amount, the arrive-15-minutes-early line, and hours and address.
   - The token is an unguessable random value stored on the booking, so the page shows only that one booking. The page is noindex.
   - The confirmation email to the customer and the booking email to the owner are sent.

**Lapsed holds.** If the hold lapses before the screenshot, the hours free up. A customer who paid late can still upload and confirm, as long as the hours are still free. If they are not, the page says so plainly and tells them to WhatsApp the club, which refunds. The owner gets an email saying a late payment needs a refund.

**Rate limits.** Holding, uploading and confirming are rate-limited per IP. More than 5 live holds from one IP are refused. Serverless instances share no memory, so these limits are counted in MongoDB: a `rateLimits` collection with a TTL index, keyed by a hash of the IP, never the raw IP.

### Owner flow: `/admin`

- **Sign-in.**
  - `/admin` asks for the passkey (`ADMIN_PASSKEY`, at least 16 characters), compared in constant time.
  - A correct passkey sets a signed, `HttpOnly`, `Secure`, `SameSite=Lax` session cookie (Lax so the owner email's "Open admin" link works; every admin write is a POST with an exact Origin check) for 12 hours, signed with `ADMIN_SESSION_SECRET`.
  - Failed attempts are rate-limited per IP, 5 a minute, counted in `rateLimits`. A passkey re-entered to reverse a booking is checked on the server and counts towards the same limit.
  - If either env var is unset, `/admin` stays 403, as it is today.
- **Bookings by day.** A list for the chosen day, today by default, showing:
  - station and hours;
  - status (held, confirmed, reversed);
  - customer name, phone (tap to call) and email;
  - amount and transaction ID;
  - the screenshot, opened through an admin-only route that streams it from Blob;
  - when it was booked;
  - whether each email was sent.
  
  A day grid at the top shows each station's hours as free, held or booked.
- **Add a booking.** Station, day, hours, name, and optionally phone, email and a note (for example "paid cash"). There is no screenshot. It confirms at once and blocks those hours. A confirmation email is sent only if an email was entered. Free text such as "Blocked: maintenance" in the name is fine, so the owner can close hours.
- **Reverse a booking.** This works on held and confirmed bookings. The owner re-enters the passkey to confirm. The booking is marked `reversed` (kept, not deleted), with when it was reversed and an optional reason, and its hours become free. No email goes to the customer; the owner tells them. A reversed booking gets no reminder.
- **Flags.** A booking is flagged for the owner to check when:
  - the transaction ID was typed by hand rather than read by OCR;
  - the amount did not appear in the screenshot's OCR text;
  - it was confirmed after its hold lapsed.

### Emails

- Sent with Nodemailer through Gmail SMTP, from `GMAIL_USER` with `GMAIL_APP_PASSWORD`. Plain text plus simple HTML.
- **Customer confirmation:** the slot, amount, transaction ID, address, the arrive-15-minutes-early line, the confirmation page link, and "Need to change it? WhatsApp us" with the number.
- **Customer reminder, 15 minutes before:** "Your PS5 rig slot starts at 4 PM", with the address and map link.
- **Owner booking email,** to `OWNER_EMAIL`: every detail plus the screenshot as an attachment.
- **Failures:** the booking keeps each email's state (`pending`, `sent` or `failed`, plus the attempt count). The scheduled job retries failed sends up to 3 times. The admin page shows the state.

### Scheduled job

- An endpoint, `/api/jobs/tick`, accepts only `Authorization: Bearer <CRON_SECRET>`.
- A free outside pinger (cron-job.org) calls it every 5 minutes. Vercel's free plan only runs cron jobs once a day. If Vercel Schedules turns out to be free on this plan and can run every 5 minutes, use it instead; that is the builder's call.
- Each run:
  - sends reminders for confirmed bookings whose start is within the next 15 minutes and that have no reminder sent yet. A booking made less than 15 minutes before its start gets no reminder;
  - retries failed emails;
  - releases expired holds.
- Every run is idempotent, so a missed or doubled ping does no harm.

### Data

- **`bookings` collection:**
  - id;
  - public reference: short, for example `BC-7K2Q`, shown to the customer and on the UPI note;
  - confirmation token: random, 128-bit;
  - station;
  - date (`YYYY-MM-DD`, IST) and hours (start hours as integers, back to back);
  - amount (₹);
  - status (`held`, `confirmed`, `reversed`, `expired`) and source (`online`, `admin`);
  - customer name, phone and email;
  - UPI transaction ID (unique among bookings that have one), and how it was found (`ocr`, `typed`);
  - screenshot Blob path;
  - flags;
  - email states;
  - timestamps: created, hold expires, confirmed, reversed (with an optional reason).
- **`slotLocks` collection:** one document per station-hour, with `_id` = `<station>:<date>:<hour>`, the booking id, and an expiry for holds.
  - The unique `_id` is what makes double booking impossible.
  - Holding inserts all of a booking's locks. If any insert fails, the ones inserted are removed, and the customer is told which hour is taken.
  - An expired hold's lock is replaced atomically by the new holder.
  - Reversing deletes the booking's locks.
- **Encryption:** name, phone, email and the transaction ID are encrypted with the existing field encryption (`src/server/crypto/field-encryption.ts`, `DATA_ENCRYPTION_KEY`), with the context bound to the booking id. The uniqueness of the transaction ID uses a keyed hash (HMAC) of it, stored next to the ciphertext. The HMAC key is derived from `DATA_ENCRYPTION_KEY` with HKDF, so no new variable is needed.
- **Validators:** `$jsonSchema` validators for both collections, in the same style as the existing ones.
- **Database user:** a new Atlas user `bisaat_app`, in `MONGODB_URI_BOOKINGS`.
  - **Rights:** `readWrite` on `bookings`, `slotLocks` and `rateLimits` only, through a custom role. If the free cluster won't allow the custom role, use built-in `readWrite` on the `bisaat` database instead.
  - **Who creates it:** the owner, by hand in Atlas Database Access, following a README step. No script needs admin rights.
  - **Collections:** the seed script, with `bisaat_rw`, creates the three collections, their validators and indexes.
  - **Content:** the site keeps `bisaat_ro`.
- **Retention:** 180 days after a booking's slot, the scheduled job deletes its screenshot and replaces the customer details with "removed". The booking row stays for counts. This is my call (see below).

### Settings

- Added to `settings`, seeded and editable in Atlas:
  - `booking.firstHour` 11, `booking.lastHour` 22 (the last start);
  - `booking.windowDays` 14;
  - `booking.opensOn` `2026-12-12`;
  - `booking.holdMinutes` 10;
  - `booking.stations` `["ps5-couch", "ps5-sim", "xbox-sim"]`;
  - `upiId` (optional) and `upiName`.
- The UPI QR image is a static file in `public/pay/` that the owner supplies. A UPI QR is not secret. Online booking is switched off until it is there (or `MONGODB_URI_BOOKINGS` is unset). When it is off, `/book` says so and shows the WhatsApp button, and the site's booking button keeps pointing to WhatsApp.
- The booking button's setting (`bookingUrl`, `bookingLabel`) changes to `/book` and "Book a slot" in the seed migration, only where it still has the old WhatsApp value.

### Security

- **Proxy changes:** `/admin` is allowed through only when both admin env vars are set. Non-GET API requests are allowed only on an explicit list of booking, admin and job routes; everything else keeps the 405. The CSP and headers are unchanged, and the new pages use the nonce like every other page.
- **Writes:** every write checks that `Origin` matches the site. Every input is validated with zod on the server.
- **Uploads:** the server checks the real image type by decoding it with sharp, not by the file name. Re-encoding drops anything that isn't the image.
- **Personal data:** customer data is never sent to the client except to the owner's signed-in page, and the confirmation page shows the customer only their own first name and slot. It never appears in logs or error messages.
- **No indexing:** `/admin` and `/book/done/*` are noindex and not in the sitemap. `/book` is in the sitemap.
- **Hidden page:** the temporary `BOOKING_CONFIRMED_SLUG` page is removed once this ships.

### New environment variables

- `MONGODB_URI_BOOKINGS`
- `ADMIN_PASSKEY`
- `ADMIN_SESSION_SECRET`
- `GMAIL_USER`
- `GMAIL_APP_PASSWORD`
- `OWNER_EMAIL`
- `CRON_SECRET`
- `BLOB_READ_WRITE_TOKEN` (set by Vercel when a Blob store is connected)

The README gets an owner checklist for each.

### When something is down

- **Database unreachable:** `/book` says booking is unavailable right now and shows the WhatsApp button. The rest of the site works as today, from the fallback content.
- **Blob or OCR fails:** the customer can still type the transaction ID. The booking is flagged "no screenshot".
- **Gmail fails:** the booking stands, and the email is retried.

## My calls (owner to check)

- A booking is 1 to 4 hours and ends by 11 PM.
- The screenshot is required. Phones scale it down before uploading.

- A 10-minute hold, and a 14-day booking window.
- Name, phone and email are all required online.
- The transaction ID must be 12 digits, the UPI reference format, and can be used for only one booking.
- Reversing sends no email to the customer.
- Customer details and screenshots are removed 180 days after the slot.
- A customer who pays after the hold lapses, and finds the hours taken, is told to WhatsApp for a refund.

## Left to the builder

- **OCR details:** the exact text patterns for finding the ID (labels such as UTR, UPI Ref No., UPI transaction ID, near a 12-digit number), and how the image is prepared for OCR. Tesseract's English data is bundled, not fetched at run time.
- **Server actions or route handlers** for writes, within the allowlist and Origin rules above.
- **Layout of `/book` and `/admin`,** following the inner-page look, night mode and the 320–1366 px range.
- **Vercel Schedules or the outside pinger.**
- **Tests,** following the existing patterns. OCR fixtures are generated screenshots in the style of GPay, PhonePe and Paytm, with known IDs.
