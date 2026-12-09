import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { amountSeen, findUpiRef } from "../../src/booking/upi-ref";
import { readPaymentText, stopOcr } from "../../src/server/bookings/ocr";

// Runs real Tesseract on generated receipts (npx tsx scripts/make-payment-fixtures.ts). Set SKIP_OCR=1 to skip.
const dir = path.resolve(__dirname, "../fixtures/payments");
type Expected = { file: string; ref: string | null; amount: number };
const fixtures = JSON.parse(readFileSync(path.join(dir, "expected.json"), "utf8")) as Expected[];

describe.skipIf(process.env.SKIP_OCR === "1")("readPaymentText (real OCR)", () => {
  afterAll(async () => {
    await stopOcr();
  });

  it("has the four fixtures", () => {
    expect(fixtures.map((f) => f.file).sort()).toEqual(["gpay.png", "paytm.png", "phonepe.png", "plain.png"]);
  });

  for (const fixture of fixtures) {
    it(`reads ${fixture.file}`, { timeout: 20_000 }, async () => {
      const started = performance.now();
      const text = await readPaymentText(readFileSync(path.join(dir, fixture.file)));
      const ms = Math.round(performance.now() - started);
      console.log(`ocr ${fixture.file}: ${ms} ms`);
      expect(findUpiRef(text)).toBe(fixture.ref);
      expect(amountSeen(text, fixture.amount)).toBe(true);
      expect(ms).toBeLessThan(20_000);
    });
  }
});
