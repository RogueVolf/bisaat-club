import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)],
  );
}

describe("asset budgets", () => {
  it("header logo is at most 8 KB", () => {
    const file = path.join(root, "public/brand/logo.webp");
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeLessThanOrEqual(8192);
  });

  it("room sign texture exists and is at most 40 KB", () => {
    const file = path.join(root, "public/brand/sign.webp");
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeLessThanOrEqual(40960);
  });

  it("app icon is at most 10 KB", () => {
    expect(statSync(path.join(root, "src/app/icon.png")).size).toBeLessThanOrEqual(10240);
  });

  it("every /brand/ path referenced in src exists in public", () => {
    const refs = new Set<string>();
    for (const f of walk(path.join(root, "src")).filter((f) => /\.(tsx?|css)$/.test(f))) {
      for (const m of readFileSync(f, "utf8").matchAll(/\/brand\/[\w.-]+/g)) refs.add(m[0]);
    }
    expect(refs.size).toBeGreaterThan(0);
    for (const r of refs) expect(existsSync(path.join(root, "public", r)), r).toBe(true);
  });
});
