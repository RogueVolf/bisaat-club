# Phase 2 design: public pages, search visibility, a roomier walk-through

Status: draft for owner review. Date: 27 Nov 2026. Builds on phase 1: the brief is `bisaat-club-coding-agent-prompt.md` in the repo root, the phase 1 plan is `docs/superpowers/plans/2026-11-27-phase-1-site.md`, and the site is live at https://bisaat-club.vercel.app.

## Why

Bisaat Club opens on Saturday 12 December 2026. Today the site is one full-screen walk-through with about 100 words of text. The owner wants two things from this phase:

1. **To be found.** Show up when people in Bangalore search for things to do, for a "third space", and for sim racing. Google ranks pages on their text, so each of those searches needs a page that is really about it. "Things to do in Bangalore" is mostly won on Google Maps (Google Business Profile, reviews) and in blog lists; the site supports that but cannot win it alone.
2. **A roomier first impression.** The walk-through should feel big and spacious, and the description card should take slightly less of a phone screen. The owner accepts drawing the room larger than the real one.

Most visitors arrive from Instagram on an iPhone, so phones come first; desktop is secondary.

## Goals

- Five new public pages, written for the searches above, reachable from the homepage, with their facts (prices, hours, address, events) coming from the database so the owner can change them without a deploy.
- Technical search basics across the site: page titles and descriptions per page, canonical URLs, sitemap, robots, structured data (business, events, breadcrumbs), Open Graph per page.
- A walk-through that feels larger: larger room, wider lens on phones, viewpoints that show more floor, and a shorter description card on phones. The owner picks the final look from side-by-side screenshots before it is finished.
- An off-site checklist for the owner: Google Business Profile, Google Search Console, the things the code cannot do.

## Non-goals

- Bookings, payments, accounts, the admin area (phases 3 to 5). No placeholder pages for them.
- Real 360° photos of the room (separate work once the photos exist; this phase keeps the `RoomRenderer` seam intact).
- A blog, a custom domain, paid ads, analytics beyond what is listed here.

## Anti-goals (would make this a failure even if it works)

- Pages stuffed with keywords that read badly to a person. Copy is written for visitors first; it uses the words people search with, naturally.
- A homepage that stops feeling like the approved one: the walk-through stays full-screen, the header and card keep their style and brand colours.
- Facts that disagree between pages (a price on one page, another price on the next). Every fact has one source in the database.
- Slower phones: new pages must stay light (no WebGL, no client JavaScript beyond the menu), and the walk-through must stay smooth.

## Constraints

- Everything from phase 1 still holds: one Next.js app on Vercel, MongoDB Atlas (read-only user for the site), server-rendered text, strict CSP with nonces, `/admin` and non-GET API denied, bundled fallback content when the database is down, zod validation plus `$jsonSchema` validators, nothing secret in the client.
- Domain is `bisaat-club.vercel.app` (owner decision). It can rank; a custom domain would help trust and branding later but is out of scope.
- New database fields reach the live Atlas database through `npm run seed -- --if-empty` (validators updated, missing fields filled, owner edits kept). The seed backfill must be extended for every new collection and field in this phase.
- Brand colours and DM Sans as in phase 1.

## Approaches considered (picked by Claude; the owner handed over the how)

1. **Reaching the pages.** Picked: a menu button in the header (a third round button beside the day/night toggle) opening a full-screen list of pages, plus one contextual link per zone card ("More about sim racing →"). Rejected: links in the card (makes the card taller, against the brief to shrink it); a scrolling homepage with content below the room (changes the full-screen feel).
2. **Where page text lives.** Picked: the database, like zones today, so wording, prices, events and hours change without a deploy. Rejected: copy in code (every typo needs a deploy).
3. **Making the room bigger.** Picked: a larger room (about 1.4× wider and deeper) with furniture kept at real size and spread out, plus a wider lens. Rejected: scaling everything up (sofas and tables look oversized; it reads as "small person", not "big room").

## The pages

All pages share one layout: the ink header with the logo (linking home) and the menu button, readable text on cream (night mode follows the same toggle and stored preference as the homepage), a booking button using `settings.bookingUrl` and `bookingLabel`, and a footer with address, hours, Instagram and WhatsApp. Text is server-rendered.

| Route | Written for searches like | Content |
| --- | --- | --- |
| `/sim-racing` | sim racing Bangalore, F1 simulator Bangalore, racing simulator near me | The two F1-style cockpits (one PS5, one Xbox), games (Gran Turismo 7, F1 25), rig prices from the price list, booking. |
| `/third-space` | third space Bangalore, places to hang out without a laptop, board game café Frazer Town | What a third space is and how Bisaat is one: stay for hours, the no-laptops rule, board games, chill-zone pass, library. |
| `/whats-here` | things to do in Frazer Town / Bangalore, PS5 gaming lounge Bangalore | Every zone with a short section each (PS5 corner, sim racing, board games, reading room, reception), linking to the dedicated pages. |
| `/prices` | gaming café prices Bangalore, PS5 per hour Bangalore | The full price list from the `prices` collection, weekday and weekend, Student Hour, chill-zone pass, library free. |
| `/library` | free library Bangalore, reading room Frazer Town | The free lending library run by Safar-e-Siyahi, 500+ books, borrow or read here. |
| `/events` | events in Bangalore this weekend, board game night Bangalore | Upcoming events from a new `events` collection; past events drop off automatically. When there are none, a short line pointing to Instagram. Each event carries `Event` structured data, which is what gets events into Google's event listings. |
| `/visit` | how to reach / address / hours | Address (5th Floor, Gold Mani Business Centre, Coles Road, Frazer Town, 560005), landmark, map link, hours, getting up to the club, payment, house rules, a short FAQ (see "Visit facts" below). |

The brief's "what's here, prices, library, events, visit" are all present; `/sim-racing` and `/third-space` are added because they match the owner's target searches. Opening day is also stated on every page until it passes, using the same opening logic as the header.

### Visit facts (from the owner, 27 Nov)

These are the only visit facts the copy may state:

- **Food and drink:** packaged food and beverages are sold at the club. No outside food.
- **Walk-ins and booking:** walk-ins are welcome. Booking ahead is appreciated for a smooth visit, especially at weekends. People who book should arrive at least 15 minutes before their slot.
- **Age:** under-18s are welcome only with an adult guardian present.
- **Payment:** cash and UPI. No cards.
- **Getting there:** the nearest landmark is Kunafa World, at the junction of Coles Road and Cleveland Road. There is street parking only, with no parking in the building. The lift goes to the 4th floor, and then there is one flight of stairs to the 5th floor. The page says this plainly, because the club is not step-free.
- **House rules:** no smoking and no alcohol on the premises. Keep the space pleasant for everyone. No laptops, as in phase 1.

Where they live (Claude's call, following "one source per fact"):

- Facts used on more than one page or in structured data go in `settings`:
  - `paymentMethods` (`["Cash", "UPI"]`): the visit page, the prices page and `paymentAccepted` in structured data;
  - `houseRules` (a list of short lines): the visit and third-space pages;
  - `address.landmark`: the visit page, the footer and the structured data's address description.
- The rest are written once, in the `/visit` page document:
  - getting up to the club;
  - parking;
  - food;
  - booking and arriving 15 minutes early;
  - age.
- They go in a `faq` list (`{ question, answer }`) shown as an expandable list that works without JavaScript (`<details>`).
- No `FAQPage` structured data: Google no longer shows FAQ results for ordinary businesses, so it would add nothing.
- The seed backfill fills these new settings fields on the live database without touching owner edits.

### Content model (new)

- `pages` collection, one document per page: `slug`, `title` (page title for search), `description` (search snippet, ≤ 160 characters), `heading`, `intro`, `sections` (array of `{ heading, body }`, plain text with paragraphs; no HTML, so nothing can inject markup), and an optional `faq` (array of `{ question, answer }`, plain text). Seeded with Claude-written drafts from the phase 1 facts; the owner edits them in Atlas.
- `events` collection: `title`, `startsAt`, `endsAt` (ISO with offset), `description`, `price` text, optional `bookingUrl` (same rules as the booking setting), `published` flag. Seeded empty.
- `zones` gains an optional `pageSlug` for the "More about …" link.
- `settings` gains `paymentMethods`, `houseRules` and `address.landmark` (required, seeded with the owner's answers), and an optional `geo` (latitude, longitude) and `businessProfileUrl` for structured data and the map, when the owner supplies them.
- Events and the map pin: not yet known (asked 27 Nov). `events` starts empty and `/events` points to Instagram. Without a pin, the map link uses today's `mapsUrl`. Both can be added in Atlas later with no code change.
- All validated the same two ways as today (zod and `$jsonSchema`), with the same safe-key rules, the same caching (60 s) and the same fallback to bundled content.

## Search basics (site-wide)

- Unique `<title>` and meta description per page from its `pages` document. The homepage title changes from "Bisaat Club — Walk the floor" to one that names what and where, for example "Bisaat Club · PS5, sim racing, board games and a library in Frazer Town, Bangalore".
- Canonical URL per page; `sitemap.xml` (all public pages, events included) and `robots.txt` (allow everything public, disallow `/api/` and `/admin`).
- Structured data: the existing `LocalBusiness` gains a more specific type (`EntertainmentBusiness`), `priceRange`, `geo` when known, and `hasMap`; `Event` per upcoming event; `BreadcrumbList` on inner pages.
- Open Graph image per page (same style as today's, with the page heading).
- Internal links: menu, zone links, footer, and pages linking to each other where it reads naturally.
- Search Console verification through a meta tag whose value comes from an env var (works on `vercel.app`, no DNS needed).

## The walk-through look

- **Larger room:** about 1.4× wider and deeper than the real 11 m × 5.5 m; ceiling a little higher. Furniture keeps real-world size and is spread so each zone has more open floor around it. Zone camera positions, yaw, pitch and hotspot anchors are recalculated; since those live in the `zones` collection, the live database is updated by a seed migration (not by hand).
- **Wider lens on phones:** today a portrait phone sees about 37° side to side; target roughly 55° to 60°, with landscape and desktop adjusted to match. Edges must not look stretched.
- **Viewpoints:** placed further back so each view shows floor and depth, not a wall of furniture.
- **Shorter card on phones:** smaller title, tighter spacing and slightly smaller buttons (still at least 44 px tall to tap) so the card takes roughly 15% less height on a 390×844 screen. The small-phone and landscape rules are adjusted to match.
- **Owner picks:** Claude renders two or three variants of the room and of the card at iPhone size and shows them side by side; the owner picks one before the work is finished.
- Smoothness budgets from phase 1 (`npm run measure:iphone`) must still pass.
- The pixel comparison against the original reference page no longer applies (the look is changing on purpose). It is retired and replaced by checks that still matter: every hotspot reachable, the card under its height limit, canvas and card text present.

## Off-site checklist for the owner (written into the README)

1. Create or claim the Google Business Profile: categories (for example gaming café, board game club), the exact address and map pin, hours, photos, the website link, and asking early visitors for reviews. This is the main lever for "things to do" and map searches.
2. Verify the site in Google Search Console (paste the verification code into the Vercel env var) and submit the sitemap.
3. Put the website link in the Instagram bio.
4. Add events to the `events` collection as they are planned, so they can show up in Google's event listings.

## Decisions made while reviewing this design (Claude's calls; the owner can overrule)

- **Two releases.** Release A: the pages, menu, content model and search basics. It does not depend on the walk-through look and should be live well before 12 December, so Google has time to find it. Release B: the larger room, lens, viewpoints and shorter card, after the owner picks a variant. If no pick has been made by 8 December, Claude ships the variant it recommended when showing them.
- **Facts on the pages come from their own collections, not from page text.** Prices, hours, address, zone names and events are rendered from `prices`, `settings`, `zones` and `events` as structured blocks placed between the editable text sections. The `pages` documents hold only prose (intro and sections), and they never contain a price or a time. So one edit in Atlas changes a price everywhere, and the pages cannot disagree.
- **Copy never invents facts.** Drafts state only what the owner has provided. Anything not known (for example parking or food) is left out rather than guessed.
- **Client JavaScript on the new pages** is limited to the menu and the day/night toggle, the same code as the homepage, including the pre-paint mode script, so there is no theme flash. Everything else, including all links, works without JavaScript.
- **The menu is an enhancement, not the only path.** Its links are in the server HTML (a `<nav>` that the button reveals). Every inner page also has footer links to all the pages, and the homepage zone cards link to their pages, so crawlers and visitors without JavaScript reach everything. The open menu behaves as a modal: focus is trapped and Escape closes it.
- **Rendering and dates.** Pages already render per request (the CSP nonce requires it) on top of the 60 s content cache, so "opens 12 December", event lists and event structured data are always current. An event counts as upcoming until its `endsAt` passes, so a running event stays listed. The sitemap is rendered per request too, with `lastmod` taken from the content.
- **`geo` and the Business Profile link are optional.** Without them, the map link uses today's `mapsUrl` and the structured data leaves out `geo`. Both are optional in zod and in the Mongo validator, so the seed never fails on existing documents. When the owner provides them, `geo` goes into structured data and the Business Profile URL into `sameAs`.
- **`robots.txt`, `sitemap.xml` and the per-page Open Graph images** are public GET routes, outside the API rate limit and the `/admin` deny. The Search Console verification env var is optional: when it is unset, no tag is rendered and the build is unaffected.
- **Database down.** `pages` and `events` fall back to bundled seed content like the other collections. With the fallback, `/events` shows the "follow us on Instagram" line and the sitemap lists the fixed pages only.

## Left to the builder

- Exact copy for the page drafts (from the phase 1 facts; owner reviews).
- Exact menu design within the header style, its keyboard and screen-reader behaviour, focus handling.
- Exact geometry of the larger room and the lens values, within the targets above and subject to the owner's pick.
- Test design, following phase 1's pattern (unit, integration, e2e on WebKit iPhone 13 and SE plus Chromium).
