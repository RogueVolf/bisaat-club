import { expect, test } from "@playwright/test";

test("menu button opens the page menu; Escape closes it and returns focus", async ({ page }) => {
  await page.goto("/");
  const button = page.locator("#menubtn");
  const menu = page.locator("dialog#menu");
  await expect(menu).toBeHidden();
  await button.tap();
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("link")).toHaveCount(7);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();
});

test("the close button closes the menu and returns focus", async ({ page }) => {
  await page.goto("/");
  await page.locator("#menubtn").tap();
  await page.getByRole("button", { name: "Close menu" }).tap();
  await expect(page.locator("dialog#menu")).toBeHidden();
  await expect(page.locator("#menubtn")).toBeFocused();
});

// Unfixed in Task 4, which adds the inner page routes.
test.fixme("the fourth menu link goes to the prices page", async ({ page }) => {
  await page.goto("/");
  await page.locator("#menubtn").tap();
  await page.locator("dialog#menu a").nth(3).tap();
  await expect(page).toHaveURL(/\/prices$/);
});

test("the zone card links to the zone's page after Next room", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#more")).toBeHidden();
  await page.locator("#next").tap();
  await expect(page.locator("#title")).toHaveText("PS5 corner");
  const more = page.locator("#more");
  await expect(more).toBeVisible();
  await expect(more).toHaveAttribute("href", "/whats-here");
  await expect(more).toHaveText("More about PS5 corner →");
});

for (const width of [320, 375, 390]) {
  test(`the homepage header fits a ${width}px wide phone`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 });
    await page.goto("/");
    const overflow = await page.evaluate(() => {
      const right = document.getElementById("menubtn")!.getBoundingClientRect().right;
      return { scroll: document.documentElement.scrollWidth, right, inner: window.innerWidth };
    });
    expect(overflow.scroll).toBeLessThanOrEqual(width);
    expect(overflow.right).toBeLessThanOrEqual(width);
    // Header text must not run under the logo or the buttons
    const [brand, open, mode] = await Promise.all(["#brand", "#open", "#mode"].map((s) => page.locator(s).boundingBox()));
    expect(brand!.x + brand!.width).toBeLessThanOrEqual(open!.x + 0.5);
    expect(open!.x + open!.width).toBeLessThanOrEqual(mode!.x + 0.5);
  });
}

test("a day/night choice made on the homepage is remembered, and a deep link still wins", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-mode", "day");
  await page.locator("#mode").tap();
  await expect(page.locator("html")).toHaveAttribute("data-mode", "night");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-mode", "night");
  await page.goto("/#lib-day");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-mode", "day");
  await expect(page.locator("#title")).toHaveText("Reading room");
});

test("header buttons and the zone link are at least 44px tall", async ({ page }) => {
  await page.goto("/");
  await page.locator("#next").tap();
  await expect(page.locator("#more")).toBeVisible();
  for (const id of ["#mode", "#menubtn", "#more"]) expect((await page.locator(id).boundingBox())!.height).toBeGreaterThanOrEqual(44);
});
