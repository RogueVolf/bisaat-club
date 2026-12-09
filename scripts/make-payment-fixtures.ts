/**
 * Generates the OCR test fixtures in tests/fixtures/payments/: four phone-sized payment receipts rendered from
 * HTML with Playwright's Chromium, plus expected.json with each one's UPI transaction ID and amount.
 *
 * Three follow the layout and labels of common UPI app receipts (a "UPI transaction ID" line, a "UTR" line, a
 * "UPI Ref No." printed in groups beside a long order number); the fourth is a plain note with no ID. Every
 * name, handle and number is invented, and there are no app logos or brand marks.
 *
 * Run: npx tsx scripts/make-payment-fixtures.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const OUT = path.resolve(__dirname, "../tests/fixtures/payments");

type Fixture = { file: string; ref: string | null; amount: number; html: string };

const page = (body: string, css: string) => `<!doctype html><html><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0; }
  body { width: 412px; min-height: 860px; font-family: system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif; }
  ${css}
</style></head><body>${body}</body></html>`;

const FIXTURES: Fixture[] = [
  {
    file: "gpay.png",
    ref: "412345678901",
    amount: 1300,
    html: page(
      `<div class="bar">&#8592;</div>
      <div class="to">To Bisaat Club</div>
      <div class="amt">&#8377;1,300</div>
      <div class="ok">&#10003; Completed</div>
      <div class="when">9 Dec 2026, 6:42 pm</div>
      <div class="card">
        <div class="k">UPI transaction ID</div><div class="v">412345678901</div>
        <div class="k">To: BISAAT CLUB</div><div class="v">club.counter@exampleupi</div>
        <div class="k">From: TEST CUSTOMER (Example Bank)</div><div class="v">test.customer@fakebank</div>
        <div class="k">Payment reference</div><div class="v">CICAgFAKEexampleRefXq</div>
      </div>`,
      `body { background: #fff; color: #202124; padding: 16px 24px; }
      .bar { font-size: 22px; color: #5f6368; }
      .to { margin-top: 48px; text-align: center; font-size: 18px; }
      .amt { margin-top: 12px; text-align: center; font-size: 52px; font-weight: 400; }
      .ok { margin-top: 16px; text-align: center; font-size: 16px; color: #188038; }
      .when { margin-top: 8px; text-align: center; font-size: 14px; color: #5f6368; }
      .card { margin-top: 40px; border: 1px solid #dadce0; border-radius: 12px; padding: 16px; }
      .k { font-size: 14px; color: #5f6368; margin-top: 14px; }
      .k:first-child { margin-top: 0; }
      .v { font-size: 16px; margin-top: 4px; }`,
    ),
  },
  {
    file: "phonepe.png",
    ref: "309812345678",
    amount: 2600,
    html: page(
      `<div class="head"><div class="title">Transaction Successful</div><div class="when">07:15 pm on 09 Dec 2026</div></div>
      <div class="box">
        <div class="lbl">Paid to</div>
        <div class="row"><span class="name">Bisaat Club</span><span class="amt">&#8377;2,600</span></div>
        <div class="sub">club.counter@exampleupi</div>
      </div>
      <div class="box">
        <div class="lbl">Transfer Details</div>
        <div class="k">Transaction ID</div><div class="v">T2612091915084471200375</div>
        <div class="k">Debited from</div><div class="row"><span class="v">XXXXXXXX4821</span><span class="v">&#8377;2,600</span></div>
        <div class="k">UTR: 309812345678</div>
      </div>`,
      `body { background: #f2f2f7; color: #1c1c1e; }
      .head { background: #2e7d4f; color: #fff; padding: 28px 20px 22px; }
      .title { font-size: 22px; font-weight: 600; }
      .when { font-size: 14px; margin-top: 6px; opacity: .9; }
      .box { background: #fff; margin: 12px; border-radius: 10px; padding: 16px; }
      .lbl { font-size: 14px; color: #6b6b70; margin-bottom: 10px; }
      .row { display: flex; justify-content: space-between; align-items: baseline; }
      .name { font-size: 18px; font-weight: 600; }
      .amt { font-size: 22px; font-weight: 600; }
      .sub { font-size: 14px; color: #6b6b70; margin-top: 4px; }
      .k { font-size: 14px; color: #6b6b70; margin-top: 14px; }
      .v { font-size: 16px; margin-top: 4px; }`,
    ),
  },
  {
    file: "paytm.png",
    ref: "512345678901",
    amount: 650,
    html: page(
      `<div class="top">
        <div class="ok">Paid Successfully</div>
        <div class="amt">&#8377;650</div>
        <div class="to">To: Bisaat Club</div>
        <div class="upi">UPI ID: club.counter@exampleupi</div>
      </div>
      <div class="list">
        <div class="line"><span>From</span><span>Test Customer</span></div>
        <div class="line"><span>UPI Ref No:</span><span>5123 4567 8901</span></div>
        <div class="line"><span>Order ID:</span><span>202612091845331207</span></div>
        <div class="line"><span>Date</span><span>09 Dec 2026, 06:45 PM</span></div>
      </div>`,
      `body { background: #fff; color: #101010; }
      .top { background: #e8f3fb; padding: 36px 20px 28px; text-align: center; }
      .ok { font-size: 18px; font-weight: 600; color: #0b6e3a; }
      .amt { font-size: 48px; font-weight: 700; margin-top: 10px; }
      .to { font-size: 18px; margin-top: 10px; }
      .upi { font-size: 14px; color: #555; margin-top: 4px; }
      .list { padding: 8px 20px; }
      .line { display: flex; justify-content: space-between; font-size: 16px; padding: 14px 0; border-bottom: 1px solid #eee; }
      .line span:first-child { color: #555; }`,
    ),
  },
  {
    file: "plain.png",
    ref: null,
    amount: 1950,
    html: page(
      `<div class="title">Payment successful</div>
      <div class="amt">&#8377;1,950</div>
      <div class="p">Sent to Bisaat Club</div>
      <div class="p">9 Dec 2026 at 8:05 pm</div>
      <div class="p">Bank account ending 4821</div>`,
      `body { background: #fafafa; color: #222; padding: 80px 28px; }
      .title { font-size: 22px; font-weight: 600; }
      .amt { font-size: 44px; font-weight: 600; margin: 20px 0; }
      .p { font-size: 17px; margin-top: 12px; color: #444; }`,
    ),
  },
];

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2.5 });
    // The receipts are self-contained: refuse any request so nothing leaks out or slows the render
    await context.route("**/*", (route) => route.abort());
    const tab = await context.newPage();
    for (const f of FIXTURES) {
      await tab.setContent(f.html, { waitUntil: "load" });
      const png = await tab.screenshot({ type: "png", fullPage: false, animations: "disabled" });
      writeFileSync(path.join(OUT, f.file), png);
      console.log(`wrote ${f.file} (${png.length} bytes)`);
    }
  } finally {
    await browser.close();
  }
  const expected = FIXTURES.map(({ file, ref, amount }) => ({ file, ref, amount }));
  writeFileSync(path.join(OUT, "expected.json"), `${JSON.stringify(expected, null, 2)}\n`);
  console.log("wrote expected.json");
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
