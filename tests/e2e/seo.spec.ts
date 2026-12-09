import { expect, test } from "@playwright/test";
import { PAGE_SLUGS } from "../../src/content/pages";

const HOME_TITLE = "Bisaat Club · PS5, sim racing, board games and a library in Frazer Town, Bangalore";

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

test("sitemap.xml lists the home page, the seven pages and /book", async ({ request }) => {
  const res = await request.get("/sitemap.xml");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("xml");
  const body = await res.text();
  expect(body.match(/<loc>/g)).toHaveLength(9);
  expect(body).toMatch(/<loc>https?:\/\/[^<]+\/book<\/loc>/);
  expect(body).not.toContain("/book/done");
  expect(body).not.toContain("lastmod");
});

test("the homepage title and canonical", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(HOME_TITLE);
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
  expect(types).toEqual(expect.arrayContaining(["BreadcrumbList", "EntertainmentBusiness"]));
});
