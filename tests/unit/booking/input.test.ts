import { describe, expect, it } from "vitest";
import { customerProblems, normalizePhone, normalizeUpiRef } from "@/booking/input";

describe("normalizePhone", () => {
  it.each([
    ["9945205694", "+919945205694"],
    ["+91 99452 05694", "+919945205694"],
    ["+91-99452-05694", "+919945205694"],
    ["09945205694", "+919945205694"],
    [" 6000000000 ", "+916000000000"],
  ])("%s -> %s", (raw, e164) => {
    expect(normalizePhone(raw)).toBe(e164);
  });

  it.each(["", "5945205694", "994520569", "99452056941", "+1 9945205694", "91 9945205694x", "+9199452056", "00919945205694"])(
    "rejects %j",
    (raw) => {
      expect(normalizePhone(raw)).toBeNull();
    },
  );
});

describe("customerProblems", () => {
  const ok = { name: "Ayesha Khan", phone: "99452 05694", email: "ayesha@example.com" };

  it("has none for valid details", () => {
    expect(customerProblems(ok)).toEqual({});
  });

  it("names each bad field", () => {
    expect(customerProblems({ name: "  ", phone: "123", email: "nope" })).toEqual({
      name: expect.any(String),
      phone: expect.any(String),
      email: expect.any(String),
    });
    expect(customerProblems({ ...ok, name: "x".repeat(81) })).toHaveProperty("name");
    expect(customerProblems({ ...ok, email: `${"a".repeat(250)}@x.in` })).toHaveProperty("email");
  });
});

describe("normalizeUpiRef", () => {
  it("strips spaces and keeps exactly 12 digits", () => {
    expect(normalizeUpiRef("4123 4567 8901")).toBe("412345678901");
    expect(normalizeUpiRef("412345678901")).toBe("412345678901");
    expect(normalizeUpiRef("41234567890")).toBeNull();
    expect(normalizeUpiRef("4123456789012")).toBeNull();
    expect(normalizeUpiRef("41234567890a")).toBeNull();
  });
});
