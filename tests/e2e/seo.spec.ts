import { expect, test } from "@playwright/test";
import { PAGE_SLUGS } from "../../src/content/pages";

const HOME_TITLE = "Bisaat Club | PS5, Sim Racing, Board Games and a Free Library in Frazer Town, Bangalore";
const DESCRIPTION =
  "Bisaat Club is a place to hang out on Coles Road, Frazer Town. PS5 gaming, sim racing rigs, board games and a free library. Open 11 AM to 11 PM, every day.";

test("robots.txt blocks the api and admin and names the sitemap", async ({ request }) => {
  const res = await request.get("/robots.txt");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/plain");
  const body = await res.text();
  expect(body).toContain("Disallow: /api/");
  expect(body).toContain("Disallow: /admin");
  expect(body).toContain("Disallow: /book/done/");
  expect(body).toMatch(/Sitemap: https?:\/\/[^/]+\/sitemap\.xml/);
});

test("sitemap.xml lists the home page, the inner pages and /book", async ({ request }) => {
  const res = await request.get("/sitemap.xml");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("xml");
  const body = await res.text();
  // Home + every inner page + /book
  expect(body.match(/<loc>/g)).toHaveLength(PAGE_SLUGS.length + 2);
  expect(body).toMatch(/<loc>https?:\/\/[^<]+\/book<\/loc>/);
  expect(body).not.toContain("/book/done");
  expect(body).not.toContain("lastmod");
});

test("the homepage title and canonical", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(HOME_TITLE);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", DESCRIPTION);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /^https?:\/\/[^/]+\/?$/);
});

for (const slug of PAGE_SLUGS) {
  test(`/${slug} has a canonical link`, async ({ page }) => {
    await page.goto(`/${slug}`);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`/${slug}$`));
  });
}

test("a page has its own Open Graph image", async ({ request, page }) => {
  const res = await request.get("/sim-racing/opengraph-image");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/png");
  await page.goto("/sim-racing");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/sim-racing\/opengraph-image/);
  expect((await request.get("/nope/opengraph-image")).status()).toBe(404);
});

test("no Google verification tag when the variable is unset", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('meta[name="google-site-verification"]')).toHaveCount(0);
});

for (const path of ["/", "/visit", "/events", "/prices"]) {
  test(`every JSON-LD script on ${path} carries a nonce`, async ({ page }) => {
    await page.goto(path);
    const scripts = page.locator('script[type="application/ld+json"]');
    expect(await scripts.count()).toBeGreaterThan(0);
    // The attribute is hidden from the DOM once parsed; the .nonce property keeps the value.
    const nonces = await scripts.evaluateAll((els) => els.map((e) => (e as HTMLScriptElement).nonce));
    for (const n of nonces) expect(n).toBeTruthy();
  });
}

test("/visit carries the business and breadcrumb JSON-LD", async ({ page }) => {
  await page.goto("/visit");
  const types = await page.locator('script[type="application/ld+json"]').evaluateAll((els) => els.map((e) => JSON.parse(e.textContent!)["@type"]));
  expect(types).toEqual(expect.arrayContaining(["BreadcrumbList", "LocalBusiness"]));
});

test("the homepage carries the LocalBusiness JSON-LD from the brief", async ({ page }) => {
  await page.goto("/");
  const all = await page.locator('script[type="application/ld+json"]').evaluateAll((els) => els.map((e) => JSON.parse(e.textContent!)));
  const b = all.find((x) => x["@type"] === "LocalBusiness");
  expect(b).toMatchObject({
    name: "Bisaat Club",
    telephone: "+919945205694",
    priceRange: "₹₹",
    geo: { latitude: 12.9954352, longitude: 77.6142372 },
    address: { streetAddress: "5th Floor, Gold Mani Business Center, 39/1, Coles Road", addressLocality: "Bangalore", postalCode: "560005" },
    openingHoursSpecification: { opens: "11:00", closes: "23:00" },
  });
  expect(b.openingHoursSpecification.dayOfWeek).toHaveLength(7);
  expect(b.sameAs).toContain("https://instagram.com/bisaatclub");
  expect(b.url).toMatch(/^https?:\/\//);
});
