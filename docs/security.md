# Security notes

How the site is protected, as implemented. Phase 1 had no accounts, no payments and no public write path. Phase 3 (online booking) adds a small, allowlisted set of write routes, a single-owner admin sign-in, and encrypted customer data; no payment is processed by the site (the customer pays by UPI outside it). Sections below cover each.

## Dependency audit

Run on 2026-12-09 against `package-lock.json`.

| Command | Before | After |
| --- | --- | --- |
| `npm audit --omit=dev` | 1 critical (cross-spawn 7.0.6) | found 0 vulnerabilities |
| `npm audit` | 1 critical (cross-spawn), 1 low (minimatch 11.0.9, dev tooling) | found 0 vulnerabilities |

`npm ls cross-spawn` showed it pulled in by `@vercel/blob` (through `@vercel/oidc`, `@vercel/cli-exec`, `execa`) and by `eslint`. The three advisories are all Windows-only command or argument injection (batch files, quoting), so they are not reachable on Vercel's Linux functions; the production path is `@vercel/blob`, used for payment screenshots. A plain `npm audit fix` resolved both findings with patch and minor bumps only (cross-spawn 7.1.2, minimatch 11.0.12; lockfile only, no `--force`, no major changes) and the unit tests passed afterwards. Nothing is left unresolved. Re-run both commands before each release; fix high or critical findings with `npm audit fix` (never `--force` without review).

## Database users

Two users on database `bisaat`, created by `docker/mongo-init/01-users.js` (runs only on a fresh data volume):

| User | Roles | Used by |
| --- | --- | --- |
| `bisaat_ro` | `read` on `bisaat` | The running site (`MONGODB_URI_READ`) |
| `bisaat_rw` | `readWrite` on `bisaat` plus custom role `bisaatSchemaMaintainer` (`collMod`, `createCollection`, `createIndex`, scoped to `bisaat`) | Seed script only (`MONGODB_URI_WRITE`) |

A third user, `bisaat_app`, is used by the booking routes (`MONGODB_URI_BOOKINGS`): a custom role with `readWrite` on only the `bookings`, `slotLocks` and `rateLimits` collections of `bisaat`. If the cluster does not allow custom roles, the built-in `readWrite` on `bisaat` is the fallback (broader: it could also write the content collections). It cannot create collections or indexes; the seed script (`bisaat_rw`) does that.

| User | Roles | Used by |
| --- | --- | --- |
| `bisaat_app` | custom role `readWrite` on `bookings`, `slotLocks`, `rateLimits` (fallback: built-in `readWrite` on `bisaat`) | Booking and admin routes and the scheduled job (`MONGODB_URI_BOOKINGS`) |

The content paths of the site never hold write credentials: they use only the read-only user. Only the booking routes hold `bisaat_app`, which cannot touch the content collections when it has the custom role. The extra seed role lets the seed script create collections and apply validators without broader rights. Online booking is off when `MONGODB_URI_BOOKINGS` is unset.

### Existing volumes and managed clusters

The init script does not re-run on an existing volume. On self-hosted MongoDB, apply the role by hand as an admin user in `mongosh` (placeholders, never commit real values). This snippet is self-hosted only; on Atlas, custom roles are created under Database Access instead:

```js
const appDb = db.getSiblingDB("bisaat");
appDb.createRole({
  role: "bisaatSchemaMaintainer",
  privileges: [{ resource: { db: "bisaat", collection: "" }, actions: ["collMod", "createCollection", "createIndex"] }],
  roles: [],
});
// If bisaat_rw already exists:
appDb.grantRolesToUser("bisaat_rw", [{ role: "bisaatSchemaMaintainer", db: "bisaat" }]);
// If the users do not exist yet:
appDb.createUser({ user: "bisaat_ro", pwd: "<RO_PASSWORD>", roles: [{ role: "read", db: "bisaat" }] });
appDb.createUser({
  user: "bisaat_rw",
  pwd: "<RW_PASSWORD>",
  roles: [{ role: "readWrite", db: "bisaat" }, { role: "bisaatSchemaMaintainer", db: "bisaat" }],
});
```

On Atlas, create the custom role and the same two users in Database Access (built-in `read` and `readWrite` on `bisaat`, plus the custom role). Use distinct strong passwords.

## Connection security

- `src/server/db/tls.ts`: when `NODE_ENV=production`, the URI must use TLS (`mongodb+srv://`, or `tls=true` / `ssl=true`). `tls=false`, `ssl=false`, `tlsInsecure=true`, `tlsAllowInvalidCertificates=true` and `tlsAllowInvalidHostnames=true` are rejected. The only exception is a plain `mongodb://` URI whose every host is loopback (`localhost`, `127.0.0.1`, `[::1]`), used for local Docker. The error message never contains the URI.
- `serverSelectionTimeoutMS` is 2000, so an unreachable database fails fast and the page serves the bundled content.
- Connection strings and passwords live only in environment variables. They are never logged and never reach the client bundle; all DB code is under `src/server/` and imports `server-only`.

### Network restriction

Restrict who can reach MongoDB in addition to credentials.

**Atlas with Vercel (the chosen setup)**
- Owner decision: no Vercel Static IPs for now, so the Atlas Project IP Access List has `0.0.0.0/0`. Atlas filters by source IP only; Vercel functions connect from changing addresses, and the site's domain says nothing about where those connections come from, so a domain-based restriction is not possible.
- What protects the database instead: TLS on every connection (enforced by `src/server/db/tls.ts`), SCRAM authentication with long random passwords per user, the site holding only the read-only user, Atlas encryption at rest, and server-side encryption of personal data (below), so even a leaked read credential exposes only ciphertext for those fields.
- To tighten later: buy Vercel Static IPs (Pro or Enterprise, paid add-on) and replace `0.0.0.0/0` with those addresses. Static IPs do not cover builds by default: a build that cannot reach Atlas prerenders `/opengraph-image` from the bundled content, and it refreshes from the database within 60 s at runtime.
- Keep the write URI out of Vercel. Seed and edit from a trusted machine whose IP is added to the access list temporarily.
- The site uses `attachDatabasePool` from `@vercel/functions` with `maxIdleTimeMS: 5000`, so idle connections are closed before a function instance is suspended instead of piling up against the cluster's connection limit. Off Vercel it does nothing.

**Atlas on other hosts**
- Add the app hosts' egress IPs to the Project IP Access List (no `0.0.0.0/0`), or use a private endpoint / VPC peering.
- Use separate DB users as above. TLS is on by default; keep `mongodb+srv://`.
- Scope each user to the `bisaat` database only.

**Self-hosted**
- Bind `mongod` to a private interface (`net.bindIp`), not `0.0.0.0`. The bundled `docker-compose.yml` publishes only on `127.0.0.1`; remove or change that mapping deliberately.
- Firewall port 27017 so only the app hosts can connect.
- Enable TLS (`net.tls.mode: requireTLS`, server certificate and CA file) and use a certificate the app hosts trust. Enable authorization (`security.authorization: enabled`).

## Personal data encryption

Atlas encrypts disks and backups by default. On top of that, personal data (booking customers' names, phone numbers, emails and UPI transaction IDs) is encrypted by the server before it is written and decrypted only on the server: `src/server/crypto/field-encryption.ts`, imported only from server code (`server-only`).

- AES-256-GCM, a random 96-bit IV per value, authenticated: a modified value fails to decrypt instead of returning garbage. Each value is bound to a caller-supplied context such as `bookings.phone:<id>`, so a value copied into another field or record also fails.
- Key: `DATA_ENCRYPTION_KEY`, 32 random bytes in base64 (`npm run key:generate`), set as a sensitive Vercel env var. It never goes into MongoDB, the client bundle or logs; error messages never contain it. Keep a copy in the owner's password manager: if the key is lost, encrypted data cannot be recovered.
- Rotation: set the new key as `DATA_ENCRYPTION_KEY` and the old one as `DATA_ENCRYPTION_KEY_PREVIOUS`, re-encrypt existing values (each token records which key made it), then remove the old key. The HMAC keys below are derived from the current `DATA_ENCRYPTION_KEY` only, so a rotation also changes every stored hash and they are not recomputed: the unique UPI-reference hash and the OCR-reference hash of earlier bookings no longer match (a transaction ID from before the rotation is no longer caught as a duplicate), and the hashed IP kept on earlier holds no longer matches, so per-IP live-hold counts for them restart (holds last 10 minutes), and any hold in progress loses its cookie proof. Recompute them as part of a rotation if that matters.
- Not encrypted with this key: the public site content (zones, prices, settings). It is public on the website anyway, and the owner edits it directly in Atlas until the admin area exists (owner decision). It is still covered by Atlas's at-rest encryption.
- Booking fields: `name`, `phone`, `email` and the transaction ID are encrypted with context `bookings.<field>:<bookingId>`. The transaction ID's duplicate check uses a separate HMAC-SHA256 (`upiRefHash`, unique index) keyed by HKDF of `DATA_ENCRYPTION_KEY` with info `bookings.upiRef.v1`, so the ID is never stored or compared in plain text. Admin notes and reverse reasons are stored unencrypted: they must not hold contact details. None of the customer data appears in logs, error text or client payloads other than the signed-in admin's.
- Encrypted fields cannot be searched or validated by MongoDB. When a lookup is needed (for example bookings by phone number), store a keyed hash (HMAC) of the normalised value alongside, rather than the plain value.

## Content integrity

- Collections `settings` (single document `_id: "site"`), `zones` and `prices` each have a strict `$jsonSchema` validator (`src/server/db/validators.ts`): required fields, `additionalProperties: false`, typed fields and enums (timezone, days, country, price unit), `validationLevel: strict`, `validationAction: error`. The seed script applies them with `createCollection` or `collMod`.
- Reads are validated again with zod on the way in (`src/server/content/repository.ts`) and on the way out of the API. Any key starting with `$` or containing `.` is rejected (`src/content/safe-keys.ts`).
- `getSiteContent()` is cached with `unstable_cache` (revalidate 60 s). On any failure, invalid content or empty collections it falls back to the bundled seed (`src/content/seed.ts`), so the homepage always renders. A fallback result can itself be cached for up to 60 s.

## HTTP surface

- `GET /api/content` is the public content route. Any query parameter returns 400 (`invalid_query`), including operator-style keys (`$where`) and dotted keys. The response is zod-validated; success sends `Cache-Control: public, s-maxage=60, stale-while-revalidate=300`, errors `no-store`.
- `src/proxy.ts` (Next.js middleware) normalises the path (repeated URL decoding, slash collapsing, `;` matrix parameters, trailing dots and spaces, `..`, case) and then:
  - `/admin` and `/admin/*` return 403 unless `ADMIN_PASSKEY` is set and at least 8 characters and `ADMIN_SESSION_SECRET` at least 16.
  - A non-GET/HEAD request to `/api/*` returns 405 with `Allow: GET, HEAD`, except POST to this allowlist (matched on the normalised path): `/api/book/hold`, `/api/book/<id>/screenshot`, `/api/book/<id>/confirm`, `/api/admin/login`, `/api/admin/logout`, `/api/admin/bookings`, `/api/admin/bookings/<id>/reverse` and `/api/jobs/tick` (`<id>` is a 24-character hex id). Every other path and method stays 405.
  - Undecodable paths return 400.
- `/robots.txt`, `/sitemap.xml`, the per-page pages (`/<slug>`) and their `opengraph-image` routes are public GET routes. They are outside the API method and rate-limit rules and the `/admin` deny, return only public content, and the sitemap and robots output never include `/admin` or `/api`.
- Page and event text (`pages` intro, sections and FAQ; `events` title, description and price) is plain text rendered by React, so it is escaped. No HTML or Markdown is interpreted, and no `dangerouslySetInnerHTML` is used for it. The only inline scripts are the JSON-LD blocks and the day/night script, which carry the CSP nonce; JSON-LD is serialised with `<` escaped.
- Public site content is still changed directly in MongoDB by someone with the write credentials; the new write routes only touch bookings and rate-limit counters.

### Booking and admin write paths

- Each route validates its input with zod. Every write route except `/api/jobs/tick` requires the request's `Origin` header to equal the site origin exactly (`src/server/http/same-origin.ts`; a missing Origin is rejected), the CSRF defence. The site origin is `SITE_URL`, or the production URL when unset, so a custom domain must be made the only hostname (redirect the rest) or its own writes are refused. `/api/jobs/tick` instead requires `Authorization: Bearer ${CRON_SECRET}`, compared in constant time (503 if `CRON_SECRET` is unset).
- Hold cookie: a hold sets `bc_hold_<id>` (an HMAC of the booking id, `HttpOnly`, `SameSite=Strict`, `Path=/api/book`, 24 h, `Secure` over HTTPS). The screenshot and confirm routes answer 404 without it, because booking ids are partly predictable and must not work on their own. A confirmation page is reached by an unguessable 128-bit token.
- Screenshots: the server rejects anything over 4 MB or not a decodable JPEG, PNG or WebP (pixel count capped), strips metadata and re-encodes as WebP (at most 2000 px). The stored file is in a private Vercel Blob (no public URL, `addRandomSuffix: false`); it is only streamed to a signed-in admin by `/api/admin/screenshots/<id>` (`private, no-store`) and attached to the owner's email. It is deleted 180 days after the slot by the scheduled job, which also clears the booking's name, phone, email and transaction ID then. Tesseract OCR runs on the server and its text is never stored or returned. The transaction ID check (12 digits, unique) cannot prove a payment was made.
- Without a Blob store (`BLOB_STORE_ID` with OIDC, or `BLOB_READ_WRITE_TOKEN`), a production deployment reports booking unavailable. Email is optional: without Gmail credentials each email is recorded as `skipped`, never sent elsewhere. The `.data/` file stand-ins for Blob and email are used outside production only; a local production build uses them only when `BOOKINGS_LOCAL_STANDINS=1` (a test-only switch for the e2e servers), and never on Vercel (`VERCEL` or `VERCEL_ENV` set), whatever the variable says.

### Admin session

- `ADMIN_PASSKEY` (at least 8 characters; sign-in and reverse share a limit of 5 tries a minute per IP) is compared in constant time (both sides hashed to 32 bytes first). A correct passkey sets cookie `bc_admin` = `v1.<expiresMs>.<HMAC-SHA256>`, signed with `ADMIN_SESSION_SECRET` (at least 16 characters), valid 12 hours, `HttpOnly`, `Path=/`, `Secure` on HTTPS and on Vercel. Nothing is stored server side.
- `SameSite=Lax`, not Strict, so the "Open admin" link in the owner's email arrives signed in. It adds no cross-site write path: every admin write is a POST that also requires the exact `Origin`, and a Lax cookie is not sent on cross-site POSTs. Admin replies are `private, no-store`.
- Logging out only clears the cookie in that browser (a copied cookie stays valid until it expires). To sign out everywhere, rotate `ADMIN_SESSION_SECRET`.
- Passkey guesses are limited to 5 failures a minute per IP, shared between sign-in and the passkey re-entry that reversing a booking requires (the attempt is counted before the check and given back when correct; over the limit the passkey is not checked). If the database is unreachable nobody can sign in.

### Rate limit

The booking and admin routes also have limits kept in MongoDB (`rateLimits` collection, shared by all function instances, expiring through a TTL index): fixed one-minute windows per client IP, for example 20 holds, 10 screenshots and 20 confirms a minute, plus at most 5 live holds per IP and the passkey limit above. The key is an HMAC of the IP (HKDF-derived from `DATA_ENCRYPTION_KEY`, info `rateLimits.ip.v1`); the raw IP is never stored.

The in-memory limit below applies to `/api/*` generally.

In-memory, fixed one-minute window, applied to `/api/*` only (page routes are not limited). Limit is `RATE_LIMIT_PER_MINUTE` (default 60); over-limit requests get 429 with `Retry-After`. At most 10,000 keys are tracked; the oldest are evicted first.

Limitations:
- On Vercel, the edge overwrites `X-Forwarded-For` with the connecting client's IP (a client-supplied value is discarded), so the key is the visitor's address. Vercel runs many function instances, though, so the in-app limit is loose there; enforce the real limit with a Vercel Firewall rate-limit rule on `/api/*`.
- The client key is the rightmost `x-forwarded-for` entry, falling back to `x-real-ip`. The app must run behind exactly one trusted reverse proxy or platform edge that overwrites or appends `X-Forwarded-For` and sets `X-Forwarded-Proto`. Behind two or more proxies the key becomes a proxy address, so all clients share one bucket. Never expose the app directly: Next only fills `x-forwarded-for` with `??=`, so a directly connected client can set the rightmost entry itself and bypass the limit. Without `X-Forwarded-Proto`, `upgrade-insecure-requests` is dropped from the CSP (HSTS still applies).
- Each process keeps its own counters, so with N instances the effective limit is N times higher and resets on restart. For strict limits enforce them at the edge (CDN, WAF or proxy).

### Headers and CSP

Sent on every proxied response (`src/server/http/security-headers.ts`):

- `Content-Security-Policy` with a fresh nonce per request: `default-src 'self'`; `script-src 'self' 'nonce-<n>' 'strict-dynamic'`; `style-src 'self' 'unsafe-inline'`; `img-src 'self' data: blob:`; `font-src 'self'`; `connect-src 'self'`; `frame-ancestors 'none'`; `base-uri 'self'`; `form-action 'self'`; `object-src 'none'`; `upgrade-insecure-requests` (production, and only when the request arrived over HTTPS, directly or per `x-forwarded-proto`: Safari would otherwise upgrade `http://localhost` and LAN asset URLs and break local testing on an iPhone). Development adds `'unsafe-eval'` and `ws:`. `style-src 'unsafe-inline'` is kept because the ported markup uses inline styles; scripts are nonce-only. Fonts are self-hosted via `next/font`, so no external hosts are allowed.
- `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` (owner approved preload). The header alone does nothing extra: preloading starts when the domain is submitted at hstspreload.org, after which browsers refuse plain HTTP for the domain and every subdomain, and removal takes months. The site uses its `*.vercel.app` address, and the whole `.app` top-level domain is already on the preload list, so there is nothing to submit. For a custom domain later: submit only once it is live and every subdomain serves HTTPS. The apex must be the host that serves the app: the list checks the apex's HTTPS response, and a redirect issued by Vercel's domain settings (for example apex to `www`) is answered by the Vercel edge without this header's `includeSubDomains; preload`.
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- The proxy skips static assets (`/_next/static`, `/brand/*`, `/posters/*`, icons), so `next.config.ts` sets the same five static headers (not the CSP) for every path.

## Secrets

- `.env` is git-ignored; `.env.example` lists names only. See the README for the table.
- Use a secret manager or host-level env configuration in production. Rotate the DB passwords if they were ever shared.
- `SITE_URL` is not secret. When it is unset, empty or invalid on a Vercel production deployment, the app uses `https://` plus `VERCEL_PROJECT_PRODUCTION_URL` (validated as a hostname). Otherwise it uses the request origin (`x-forwarded-proto`/`x-forwarded-host`, or `host`, validated strictly as a hostname with optional port) and falls back to localhost only if that is also unusable. It logs one warning per process, only when `NODE_ENV=production`.
