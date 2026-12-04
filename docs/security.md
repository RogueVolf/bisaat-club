# Security notes

How the site is protected, as implemented. Phase 1 has no accounts, no payments and no public write path.

## Dependency audit

Run on 2026-11-27 against `package-lock.json`.

| Command | Before | After |
| --- | --- | --- |
| `npm audit --omit=dev` | found 0 vulnerabilities | unchanged (no change needed) |
| `npm audit` | found 0 vulnerabilities | unchanged (no change needed) |

No upgrades were required, so none were made. Nothing is left unresolved. Re-run both commands before each release; fix high or critical findings with `npm audit fix` (never `--force` without review).

## Database users

Two users on database `bisaat`, created by `docker/mongo-init/01-users.js` (runs only on a fresh data volume):

| User | Roles | Used by |
| --- | --- | --- |
| `bisaat_ro` | `read` on `bisaat` | The running site (`MONGODB_URI_READ`) |
| `bisaat_rw` | `readWrite` on `bisaat` plus custom role `bisaatSchemaMaintainer` (`collMod`, `createCollection`, `createIndex`, scoped to `bisaat`) | Seed script only (`MONGODB_URI_WRITE`) |

The site process never holds write credentials. The extra role lets the seed script create collections and apply validators without broader rights.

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

Atlas encrypts disks and backups by default. On top of that, personal data (bookings, names, phone numbers and payment references, from later phases) is encrypted by the server before it is written and decrypted only on the server: `src/server/crypto/field-encryption.ts`, imported only from server code (`server-only`).

- AES-256-GCM, a random 96-bit IV per value, authenticated: a modified value fails to decrypt instead of returning garbage. Each value is bound to a caller-supplied context such as `bookings.phone:<id>`, so a value copied into another field or record also fails.
- Key: `DATA_ENCRYPTION_KEY`, 32 random bytes in base64 (`npm run key:generate`), set as a sensitive Vercel env var. It never goes into MongoDB, the client bundle or logs; error messages never contain it. Keep a copy in the owner's password manager: if the key is lost, encrypted data cannot be recovered.
- Rotation: set the new key as `DATA_ENCRYPTION_KEY` and the old one as `DATA_ENCRYPTION_KEY_PREVIOUS`, re-encrypt existing values (each token records which key made it), then remove the old key.
- Not encrypted with this key: the public site content (zones, prices, settings). It is public on the website anyway, and the owner edits it directly in Atlas until the admin area exists (owner decision). It is still covered by Atlas's at-rest encryption.
- Encrypted fields cannot be searched or validated by MongoDB. When a lookup is needed (for example bookings by phone number), store a keyed hash (HMAC) of the normalised value alongside, rather than the plain value.

## Content integrity

- Collections `settings` (single document `_id: "site"`), `zones` and `prices` each have a strict `$jsonSchema` validator (`src/server/db/validators.ts`): required fields, `additionalProperties: false`, typed fields and enums (timezone, days, country, price unit), `validationLevel: strict`, `validationAction: error`. The seed script applies them with `createCollection` or `collMod`.
- Reads are validated again with zod on the way in (`src/server/content/repository.ts`) and on the way out of the API. Any key starting with `$` or containing `.` is rejected (`src/content/safe-keys.ts`).
- `getSiteContent()` is cached with `unstable_cache` (revalidate 60 s). On any failure, invalid content or empty collections it falls back to the bundled seed (`src/content/seed.ts`), so the homepage always renders. A fallback result can itself be cached for up to 60 s.

## HTTP surface

- Only `GET /api/content` exists. Any query parameter returns 400 (`invalid_query`), including operator-style keys (`$where`) and dotted keys. The response is zod-validated; success sends `Cache-Control: public, s-maxage=60, stale-while-revalidate=300`, errors `no-store`.
- `src/proxy.ts` (Next.js middleware) normalises the path (repeated URL decoding, slash collapsing, `;` matrix parameters, trailing dots and spaces, `..`, case) and then:
  - `/admin` and `/admin/*` return 403.
  - Any non-GET/HEAD request to `/api/*` returns 405 with `Allow: GET, HEAD`.
  - Undecodable paths return 400.
- `/robots.txt`, `/sitemap.xml`, the per-page pages (`/<slug>`) and their `opengraph-image` routes are public GET routes. They are outside the API method and rate-limit rules and the `/admin` deny, return only public content, and the sitemap and robots output never include `/admin` or `/api`.
- Page and event text (`pages` intro, sections and FAQ; `events` title, description and price) is plain text rendered by React, so it is escaped. No HTML or Markdown is interpreted, and no `dangerouslySetInnerHTML` is used for it. The only inline scripts are the JSON-LD blocks and the day/night script, which carry the CSP nonce; JSON-LD is serialised with `<` escaped.
- There is no authentication and no write endpoint. Content is changed directly in MongoDB by someone with the write credentials.

### Rate limit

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
