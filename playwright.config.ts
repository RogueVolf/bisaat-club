import { randomBytes } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";
import { ADMIN_PASSKEY, ADMIN_SESSION_SECRET } from "./tests/e2e/admin-env";

const PORT = 3200;
// Deliberately not SITE_URL: a shell with a production SITE_URL must never point the tests at production.
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

// The local database settings (the server reads .env itself; the booking setup and teardown need them here).
try {
  process.loadEnvFile(".env");
} catch {
  // no .env: the booking suite skips itself
}
// Online booking needs its own database user; locally the write user stands in for it.
process.env.MONGODB_URI_BOOKINGS ||= process.env.MONGODB_URI_WRITE ?? "";
// Customer fields are encrypted: a throwaway key for this run when none is set. Set on process.env so the
// test workers and global teardown see the same one.
process.env.DATA_ENCRYPTION_KEY ||= randomBytes(32).toString("base64");

const BOOKING_ENV = {
  MONGODB_URI_BOOKINGS: process.env.MONGODB_URI_BOOKINGS,
  DATA_ENCRYPTION_KEY: process.env.DATA_ENCRYPTION_KEY,
  // Writes must come from the site's origin, which is this server here
  SITE_URL: baseURL,
  // Screenshots and emails go to .data/ (src/server/bookings/standins.ts), as in development
  BOOKINGS_LOCAL_STANDINS: "1",
  // The owner's /admin, with throwaway secrets made for this run (tests/e2e/admin-env.ts)
  ADMIN_PASSKEY,
  ADMIN_SESSION_SECRET,
};

// The database-down suite has its own config (playwright.fallback.config.ts); book-off runs in its own project.
const PHONE_IGNORE = [/fallback\.spec/, /book-off\.spec/];

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results/e2e",
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  // Puts a test UPI QR in public/pay/ (booking on) and removes it and the test bookings afterwards.
  globalSetup: "./tests/e2e/book-setup.ts",
  globalTeardown: "./tests/e2e/book-teardown.ts",
  use: { baseURL },
  projects: [
    { name: "iphone-13", testIgnore: PHONE_IGNORE, use: { ...devices["iPhone 13"] } },
    { name: "iphone-se", testIgnore: PHONE_IGNORE, use: { ...devices["iPhone SE"] } },
    {
      name: "chromium-390",
      testIgnore: PHONE_IGNORE,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
    // Takes the QR away, so it runs only after every other project has finished.
    {
      name: "booking-off",
      testMatch: /book-off\.spec/,
      dependencies: ["iphone-13", "iphone-se", "chromium-390"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 } },
    },
  ],
  webServer: {
    command: `npm run build && npm start -- -p ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: BOOKING_ENV,
  },
});
