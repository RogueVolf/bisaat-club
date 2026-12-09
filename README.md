# Bisaat Club

Website for Bisaat Club, a games and reading space in Frazer Town, Bengaluru. The homepage is a phone-first, first-person walk-through of the room (WebGL) with a bottom sheet for each zone, a countdown to opening day (replaced by an "open" label and the hours once the club opens), and a booking button. Seven public pages at `/whats-here`, `/sim-racing`, `/third-space`, `/prices`, `/library`, `/events` and `/visit` carry the text and structured data that search engines and people reading on a phone need; a menu button in the header and a "More about ..." link on each zone card lead to them. The site also serves `sitemap.xml`, `robots.txt` and an Open Graph image per page. Content (zones, prices, hours, links, page text, events) is stored in MongoDB and falls back to bundled data if the database is unavailable.

Online slot booking (phase 3) lets a visitor pick a station, a day and 1 to 4 back-to-back hours, pay by UPI QR, upload the payment screenshot and enter the 12-digit transaction ID, and get a confirmation page and email. A passkey-protected owner page at `/admin` lists, adds and reverses bookings. It stays off ("Online booking isn't open yet", plus the WhatsApp button) until the owner checklist below is done.

One Next.js 16 app (App Router) serves the site, the content API and the booking API. Production runs on Vercel with MongoDB Atlas; locally it runs against MongoDB in Docker.

## Prerequisites

- Node.js 20.19+
- Docker (local MongoDB 8.2)

## Setup

```bash
cp .env.example .env     # then fill in every value
docker compose up -d     # MongoDB on 127.0.0.1:27017, users created on first start
npm install
npm run seed             # creates collections, validators and content
npm run dev              # http://localhost:3000
```

Example local values (choose your own passwords; do not commit `.env`):

```
MONGODB_URI_READ=mongodb://bisaat_ro:<RO_PASSWORD>@127.0.0.1:27017/bisaat
MONGODB_URI_WRITE=mongodb://bisaat_rw:<RW_PASSWORD>@127.0.0.1:27017/bisaat
MONGODB_DB=bisaat
```

The users are only created on a fresh Docker volume. For an existing volume, see `docs/security.md`.

## Environment variables

| Name | Purpose |
| --- | --- |
| `MONGODB_URI_READ` | Read-only connection string (user `bisaat_ro`), used by the site |
| `MONGODB_URI_WRITE` | Read-write connection string (user `bisaat_rw`), used only by `npm run seed` |
| `MONGODB_DB` | Database name (`bisaat`) |
| `DATA_ENCRYPTION_KEY` | Server key that encrypts personal data before it is stored (`npm run key:generate`). Encrypts customer name, phone, email and transaction ID, and keys the hashes used for duplicate-ID detection and per-IP limits. Required for booking. Back it up: without it encrypted data cannot be recovered |
| `MONGODB_URI_BOOKINGS` | Read-write connection string for the bookings user `bisaat_app` (`bookings`, `slotLocks`, `rateLimits`). Unset: online booking is off |
| `ADMIN_PASSKEY` | Owner passkey for `/admin`, at least 8 characters (mix letters, numbers and symbols). Unset or shorter: `/admin` answers 403 |
| `ADMIN_SESSION_SECRET` | Signs the admin session cookie, at least 16 characters (`npm run key:generate`) |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `OWNER_EMAIL` | Optional. Gmail account and app password that send booking emails, and the address that gets the owner's copy. Without them bookings still work and no email is sent |
| `CRON_SECRET` | Secret for `/api/jobs/tick`, sent as `Authorization: Bearer <CRON_SECRET>` by the scheduled job |
| `BLOB_STORE_ID` or `BLOB_READ_WRITE_TOKEN` | Private Vercel Blob store for payment screenshots. Vercel sets one of them when a Blob store is connected (`BLOB_STORE_ID` for new stores, which sign in with the deployment's OIDC token) |
| `DATA_ENCRYPTION_KEY_PREVIOUS` | Only during a key rotation: the old key, for decrypting values not yet re-encrypted |
| `RATE_LIMIT_PER_MINUTE` | API requests per minute per IP before 429 (default 60) |
| `SITE_URL` | Public base URL, used for metadata, Open Graph and structured data. Set it in production to the canonical domain. If unset on Vercel production, the project's production domain (`VERCEL_PROJECT_PRODUCTION_URL`, chosen by Vercel) is used, which may be a host that redirects. Previews use their own host |
| `GOOGLE_SITE_VERIFICATION` | Optional. The verification code Google Search Console gives for the URL-prefix property. When set, the site renders the `google-site-verification` meta tag; when unset, no tag is rendered |
| `MONGO_ROOT_USERNAME`, `MONGO_ROOT_PASSWORD` | Docker compose: MongoDB root user |
| `MONGO_APP_RO_PASSWORD`, `MONGO_APP_RW_PASSWORD` | Docker compose: passwords for the two app users |
| `MONGODB_URI_TEST` | Root URI for the seed integration test (throwaway databases) |
| `BOOKINGS_LOCAL_STANDINS` | Test only: `1` lets a local production build (the e2e servers) keep screenshots and emails in `.data/` like development does. Ignored on Vercel; never set it there |

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` / `npm run typecheck` | ESLint and TypeScript |
| `npm test` | Unit tests plus the Docker-backed integration test (needs MongoDB running and `MONGODB_URI_TEST`) |
| `npm run test:e2e` | Playwright smoke tests: the main suite (builds and serves on port 3200; WebKit iPhone 13 and iPhone SE, plus a 390x844 Chromium sanity project), then the database-down fallback suite (`playwright.fallback.config.ts`, port 3201, same build, MongoDB unreachable). The booking tests use the local MongoDB (`MONGODB_URI_WRITE` stands in for the bookings user), put a test QR in `public/pay/` for the run and delete it, and the bookings they made, afterwards |
| `npm run posters [url]` | Screenshots every zone, day and night, in two shapes from the production build (serves it on port 3200, or uses the given URL) into `public/posters/*.webp`, each under 40 KB: the picture shown until the live view draws |
| `npm run measure:load [url]` | Median ttfb/fcp/lcp/dcl/load on `/` and `/visit`, throttled phone and laptop profiles (default `http://localhost:3200`) |
| `npm run measure:iphone` | Frame-time and load measurements for iPhone-class devices |
| `npm run seed` | Seed MongoDB (see below) |
| `npm run key:generate` | Print a new random 32-byte base64 value: use it for `DATA_ENCRYPTION_KEY`, `ADMIN_SESSION_SECRET` or `CRON_SECRET` |

First e2e run: `npx playwright install webkit chromium`.

## Seeding

`npm run seed` uses `MONGODB_URI_WRITE`. It creates the `settings`, `zones` and `prices` collections with their `$jsonSchema` validators (or updates the validators with `collMod` on existing collections) and upserts the bundled content from `src/content/seed.ts`. It overwrites documents with the same `_id`, so it resets edits to those documents.

`npm run seed -- --if-empty` never overwrites documents in a collection that already has some. It always updates every validator, and then, in one atomic update, fills in settings fields added since the database was first seeded, only where they are missing: `openLabel`, `address.postalCode`, `address.landmark`, `paymentMethods` and `houseRules`. (`geo` and `businessProfileUrl` are optional and are never filled; see the open questions.) It also:

- sets each zone's `pageSlug` where the zone has none;
- moves a zone's camera pose to the phase 2 viewpoint (larger room) only where all four pose fields (`cam`, `yaw`, `pitch`, `at`) still equal the phase 1 values (`PHASE1_POSES` in `scripts/seed.ts`); a zone with any edited pose field keeps its own;
- creates and fills the `pages` and `events` collections only when they are empty.

Use it on an existing database (including a Docker volume seeded earlier) after pulling new code, and in deploy scripts.

The room posters in `public/posters/` are made from the seed's camera poses. If you change a zone's pose (`cam`, `yaw`, `pitch`) in `src/content/seed.ts` or in the database, rerun `npm run posters` against a build that serves those poses.

## Changing content without a deploy

Edit the documents in MongoDB. The site re-reads content at most every 60 seconds, so changes go live within about a minute (an API or CDN cache may add up to its own 60 s). Use the read-write user in `mongosh`. The database validators only check types, enums and required fields, so edits must also follow the formats in `src/content/schema.ts` (for example the `openingAt` format, `whatsapp`, https URLs). An edit that passes MongoDB but fails the app's zod check is silently replaced by the bundled seed, and that fallback can be cached for up to 60 s. After an edit, run `curl <site>/api/content | grep source`: it should say `"db"`. If it says `"fallback"`, the edit was rejected; revert it.

```js
use bisaat
// Rename a zone
db.zones.updateOne({ _id: "ps5" }, { $set: { title: "PlayStation corner" } })
// Set the opening date (ISO 8601 with offset)
db.settings.updateOne({ _id: "site" }, { $set: { openingAt: "2026-12-20T09:00:00+05:30" } })
// Header after opening day: "<openLabel>" above "<hoursText>" (shown from openingAt onwards)
db.settings.updateOne({ _id: "site" }, { $set: { openLabel: "Open today", hoursText: "9 AM to 11 PM" } })
// Change the booking button (href and label come from these two fields)
db.settings.updateOne({ _id: "site" }, { $set: { bookingUrl: "https://example.com/book", bookingLabel: "Book a table" } })
```

If a document is invalid or the database is down, visitors see the bundled seed content instead.

### Add an event, or edit a page

Events show on `/events` and in Google's event listings until their `endsAt` passes. Keep rupee amounts for the standing prices, opening hours and the address out of page text (`intro`, section bodies, FAQ answers): those come from `prices` and `settings`, so one edit changes every page. An event's own `price` text is fine.

```js
use bisaat
// Add an event (ids are lowercase letters, digits and hyphens; dates are ISO 8601 with offset; bookingUrl is optional)
db.events.insertOne({ _id: "friday-fifa", id: "friday-fifa", title: "Friday FIFA night", startsAt: "2026-12-18T19:00:00+05:30", endsAt: "2026-12-18T22:00:00+05:30", description: "Bring a friend and take on the room.", price: "Free for anyone who has booked gaming", published: true })
// Hide an event without deleting it
db.events.updateOne({ _id: "friday-fifa" }, { $set: { published: false } })
// Edit the first text section of a page (sections are { heading, body }; plain text only, no HTML)
db.pages.updateOne({ _id: "sim-racing" }, { $set: { "sections.0.body": "New wording for the first section." } })
// Replace a page's intro
db.pages.updateOne({ _id: "visit" }, { $set: { intro: "New intro." } })
```

An event or page that fails the app's zod check is skipped (an invalid event) or replaced by its bundled seed page, so check the page after an edit.

## Deployment (Vercel and MongoDB Atlas)

Vercel builds and runs the app with no extra configuration: `vercel.json` only pins functions to Mumbai (`bom1`), next to the visitors and the database.

1. **Atlas.** Create the cluster in AWS Mumbai (`ap-south-1`) so it sits next to the functions. Create two database users scoped to the `bisaat` database: `bisaat_ro` with `read`, and `bisaat_rw` with `readWrite` plus a custom role granting `collMod`, `createCollection` and `createIndex` on `bisaat` (the same roles as `docker/mongo-init/01-users.js`). Use the `mongodb+srv://` strings Atlas gives you; they use TLS, which the app requires in production.
2. **Network access.** Atlas allows connections by IP address only, and Vercel functions have no fixed outbound IP without the paid Static IPs add-on (not bought for now). So the Atlas IP Access List has `0.0.0.0/0`. The database is protected by TLS, long random per-user passwords, the site holding only the read-only user, and server-side encryption of personal data. Restricting by domain is not possible: a domain names where visitors arrive, not where the app's database connections come from. See `docs/security.md`.
3. **Seed once**, from your machine (add your own IP to the Atlas access list temporarily): `MONGODB_URI_WRITE='<rw srv uri>' MONGODB_DB=bisaat npm run seed -- --if-empty`. The write URI never goes into Vercel.
4. **Vercel project env vars**: `MONGODB_URI_READ`, `MONGODB_DB` and `DATA_ENCRYPTION_KEY` (Production and Preview; the same key wherever the same database is used), optionally `RATE_LIMIT_PER_MINUTE` and `GOOGLE_SITE_VERIFICATION`. Mark the URI and the key as sensitive. `SITE_URL` can stay unset while the site uses its `*.vercel.app` address: Vercel's production URL is used automatically. Mark the URI as sensitive.
5. **Domain.** The site uses the `<project>.vercel.app` address Vercel assigns. The whole `.app` top-level domain is on browsers' HSTS preload list, so HTTPS is enforced with nothing to submit. If a custom domain is added later: make the apex the primary domain in Vercel, set `SITE_URL`, and see `docs/security.md` before submitting it for preload.
6. **Rate limiting.** The in-app limit is per function instance. Add a Vercel Firewall rate-limit rule on `/api/*` for a real limit.

Checks after the first deploy: `curl -sI https://<project>.vercel.app/ | grep -i strict-transport` should show the HSTS header, and `curl -s https://<project>.vercel.app/api/content | grep source` should say `"db"`.

### Other hosts

Any host that runs Node.js 20.19+ also works (`npm run build && npm start`, listening on `PORT`, default 3000):

- Set the runtime env vars above, and build with them present: `/opengraph-image` is prerendered at build time and reads content from the database.
- Run behind exactly one trusted reverse proxy or platform edge that overwrites or appends `X-Forwarded-For` and sets `X-Forwarded-Proto`. Never expose the app directly: the rightmost `X-Forwarded-For` entry is the rate-limit key, and a directly connected client can set it. Without `X-Forwarded-Proto`, `upgrade-insecure-requests` is dropped from the CSP (HSTS still applies).
- Ship `assets/` and `public/` alongside `.next`: the Open Graph image route reads files from `process.cwd()` at runtime.
- Restrict network access to MongoDB (firewall and private bind address if self-hosted).

Details are in `docs/security.md`.

## Project layout

```
src/app/            routes: homepage, 404, sitemap, robots, Open Graph image, GET /api/content
src/app/[slug]/     the seven public pages (page.tsx, per-page opengraph-image.tsx)
src/components/     server-rendered Header, Sheet, Stage, PageShell, Footer, Menu; client Walkthrough, MenuButton
src/components/blocks/  page blocks: prose, price table, hours and address, house rules, zone list, event list, FAQ
src/content/        zod schema, bundled seed, key guard, formatting, structured data
src/server/         server-only: db client, TLS policy, validators, content repository, rate limit, headers
src/server/bookings/  booking rules, repository, emails, screenshots, OCR, scheduled tick
src/server/admin/   admin session and passkey check
src/app/api/        content, book/*, admin/* and jobs/tick routes
src/app/book/, src/app/admin/  the booking flow and the owner page
src/proxy.ts        middleware: /admin deny, API write allowlist and rate limits, CSP and headers
src/scene/          RoomRenderer interface (types.ts) and the procedural WebGL implementation
src/walkthrough/    camera controller, hotspots, deep links, math (depend only on RoomRenderer)
scripts/            seed, icon generation, iPhone measurement, key generation, payment test fixtures
docker/             MongoDB init script (users and roles)
tests/              unit, integration and e2e
docs/security.md    protection policies as implemented
```

The day/night choice is remembered in the browser's `localStorage` under the key `bisaat-mode` (`day` or `night`): no personal data and no cookie.

### Swapping the scene (photos or a modelled room)

`src/scene/types.ts` defines `RoomRenderer`: `init(canvas, opts)` (return `false` if unsupported), `resize`, `render(camera, day)`, `project(worldPoint)` and `dispose`. Today's implementation is `src/scene/procedural/` (geometry, shader, renderer). The walk-through controller only talks to this interface, so to use 360 degree photos or a modelled scene, write another `RoomRenderer` and pass it to `startWalkthrough` in `src/components/Walkthrough.tsx` in place of `createProceduralRenderer()`. Camera poses and hotspot positions come from zone data (`cam`, `yaw`, `pitch`, `at`), so a new renderer must honour the same coordinate system, or the zone data be updated.

After changing the room or the zones' camera poses (in `src/content/seed.ts` or in the database), run `npm run build && npm run posters` and commit `public/posters/`: the posters are still pictures of the room, shown under the canvas until its first frame (and instead of it without WebGL), and would otherwise fade into a different view. The posters keep fixed names and are cached for up to a day (`Cache-Control: max-age=86400`), so after regenerating them a returning visitor may see the old picture for a moment before the live room fades in.

## Open questions for the owner

- **Room accuracy.** The code-drawn room is an estimate (36 ft wide, 16 ft left wall, 19 ft right wall, furniture from a verbal description). Real 360 degree photos follow after the interior is finished; they replace it through the `RoomRenderer` seam above.
- **Events to add.** Only add events that are really planned: `/events` shows a "follow us on Instagram" line until there is one. See "Add an event" above.
- **Google Maps pin and Business Profile link.** Send the exact map pin (latitude and longitude, stored as `geo`) and the link to the Google Business Profile (`businessProfileUrl`) once they exist. Until then the structured data leaves out `geo` and the Business Profile link, and the map link uses `mapsUrl`.
- **Live database.** The live Atlas database needs `npm run seed -- --if-empty` with the read-write user (`bisaat_rw`) to get the new collections, validators and fields. Deploy the code first and seed after: the code accepts the old settings document as it is. Its password was discarded and must be reset in Atlas first. Until then the live site serves the bundled content, which is identical to the seed.
- **Vector logo.** The brand kit is PNG only (`brand/`). The header still uses the logo extracted from the visiting card (`brand/logo-source.png`, built into `public/brand/logo.webp` by `scripts/make-icons.ts`); an SVG would sharpen it on high-density screens.

## Online booking: owner checklist

Do these once, in order. Until they are all done the site works as before and `/book` shows "Online booking isn't open yet". Nothing here is a secret to commit: values go into Vercel (Project, Settings, Environment Variables), never into the repository. Mark them Sensitive.

1. **MongoDB Atlas: the booking user.** In Database Access, create a custom role with `readWrite` on the `bookings`, `slotLocks` and `rateLimits` collections of database `bisaat`. If Atlas does not let you make a custom role, use the built-in `readWrite` role on `bisaat` instead (it works, it is just broader). Create the user `bisaat_app` with a long random password and that role, then put its `mongodb+srv://` connection string in Vercel as `MONGODB_URI_BOOKINGS`.
2. **Deploy, then create the collections.** Deploy this code first: the site reads the existing settings document (which has no `booking` field yet) and fills the booking defaults in itself, so the owner's edits keep showing. Then, from your computer, with the existing `bisaat_rw` URI: `MONGODB_URI_WRITE='<rw srv uri>' MONGODB_DB=bisaat npm run seed -- --if-empty`. This creates the booking collections and indexes and fills in the new booking settings. Run it again after any pull that changes the database.
3. **Vercel Blob.** In the Vercel project: Storage, create a Blob store (private), and connect it to the project. Vercel then sets `BLOB_STORE_ID` (or, for older stores, `BLOB_READ_WRITE_TOKEN`) itself.
4. **Gmail (optional).** Skip this and bookings still work: no emails go out, and you see every booking at `/admin`. To send them: on the Gmail account that will send the emails, turn on 2-Step Verification, then create an app password (Google Account, Security, App passwords). In Vercel set `GMAIL_USER` (that address), `GMAIL_APP_PASSWORD` and `OWNER_EMAIL` (where your copy of each booking goes; it can be the same address).
5. **Owner sign-in.** Set `ADMIN_PASSKEY` (your own passkey, at least 8 characters, mixing letters, numbers and symbols) and `ADMIN_SESSION_SECRET` (run `npm run key:generate` and paste the output; at least 16 characters). Make sure `DATA_ENCRYPTION_KEY` is also set (see the table above) and backed up.
6. **Scheduled job.** Set `CRON_SECRET` (run `npm run key:generate`; at least 16 characters). `vercel.json` schedules `GET /api/jobs/tick` every 15 minutes (Vercel Schedules; Hobby adds up to 15 minutes of jitter) and Vercel sends the secret itself; nothing else to set up. The job releases expired holds, sends reminders (15 to 45 minutes before the slot) and retries failed emails, and deletes old customer data. Check it under the project's **Schedules** tab.
7. **UPI QR.** Save the club's UPI QR image as `public/pay/upi-qr.png` and **commit it**, then redeploy: the file is read from the deployed build, so a file that is not committed and deployed does not count. Optionally set `upiId` and `upiName` on the `settings` document in Atlas (formats in `src/content/schema.ts`) to show them beside the QR.
8. **Clean up.** Remove `BOOKING_CONFIRMED_SLUG` from Vercel if it is still there; it is no longer used.

After the first deploy with everything set, open `/book` on the live site and confirm it shows the booking page and not "isn't open yet". It stays "isn't open yet" until all of these are true, checked on every request: `MONGODB_URI_BOOKINGS` is set; `DATA_ENCRYPTION_KEY` is a valid 32-byte key; `BLOB_STORE_ID` or `BLOB_READ_WRITE_TOKEN` is set; and `public/pay/upi-qr.png` is in the deployed build. If it is still closed, one of those is missing. (Gmail and `CRON_SECRET` are not part of the check. Without Gmail no emails go out; without `CRON_SECRET` the scheduled job does not run, so set it.) Then sign in at `/admin` and make a test booking.

Things to know:

- **Canonical origin only.** The site's write routes accept only requests whose `Origin` is the site's own address (`SITE_URL`, or the production URL when unset). If a custom domain is added later, set `SITE_URL` to it and redirect every other hostname to it, or booking from the other hostname is refused.
- **Signing out.** Logging out only clears the cookie in that browser. To sign out everywhere (for example a lost phone), change `ADMIN_SESSION_SECRET` and redeploy; to change the passkey, change `ADMIN_PASSKEY`.
- **Admin notes are not encrypted.** Do not put customer contact details in an admin booking's note or in a reverse reason: unlike name, phone, email and transaction ID, they are stored as plain text.
- **Booking lengths.** Online bookings are 1 to 4 hours. Owner-added bookings can be up to 12 hours; to close a whole day, add one named "Blocked: ..." (for example "Blocked: private event").
- **Rotating `DATA_ENCRYPTION_KEY`.** Follow the rotation note in `docs/security.md`. Besides re-encrypting stored values, it changes every keyed hash derived from the key, and those are not recomputed: duplicate transaction-ID detection no longer recognises IDs from bookings made before the rotation (the same ID could be used again), and per-IP hold counts for holds made before it restart from zero.
- **The transaction ID check cannot prove payment.** The site checks that the ID is 12 digits, not used before, and (when it can read the screenshot) matches it. It does not talk to any bank. Match the IDs in your UPI app before relying on a booking; reverse any that did not arrive.
- **Retention.** The scheduled job deletes a booking's customer details (name, phone, email, transaction ID) and its screenshot 180 days after the slot. The booking row itself, and a hash that keeps the transaction ID "used", stay.

## Off-site checklist for the owner

The code cannot do these; they are what makes the site findable.

1. **Google Business Profile.** Create or claim it: categories (for example gaming cafe, board game club), the exact address and map pin, hours, photos, the website link, and ask early visitors for reviews. This is the main lever for "things to do" and map searches.
2. **Google Search Console.** Add the site, paste the verification code into the Vercel env var `GOOGLE_SITE_VERIFICATION` (redeploy), verify, and submit `<site>/sitemap.xml`.
3. **Instagram.** Put the website link in the bio.
4. **Events.** Add events to the `events` collection as they are planned, so they can show up in Google's event listings.
