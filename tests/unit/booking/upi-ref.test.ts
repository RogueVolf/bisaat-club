import { describe, expect, it } from "vitest";
import { amountSeen, findUpiRef, isUpiRef } from "@/booking/upi-ref";

describe("findUpiRef", () => {
  it("reads the number after a 'UPI transaction ID' label on the next line", () => {
    expect(findUpiRef("UPI transaction ID\n412345678901")).toBe("412345678901");
  });

  it("joins a UTR printed in space-separated groups", () => {
    expect(findUpiRef("UTR: 4123 4567 8901")).toBe("412345678901");
  });

  it("prefers the labelled ID over a longer order number", () => {
    const text = "Order ID 123456789012345678\nUPI Ref No. 309812345678\nPaid to Bisaat Club";
    expect(findUpiRef(text)).toBe("309812345678");
  });

  it("prefers the labelled ID over an unlabelled 12-digit number before it", () => {
    expect(findUpiRef("Phone 919876543210\nTransaction ID: 401122334455")).toBe("401122334455");
  });

  it("takes the only standalone 12-digit number when nothing is labelled", () => {
    expect(findUpiRef("Paid ₹1,300\n512398765432\n9 Dec 2026")).toBe("512398765432");
  });

  it("gives null for two unlabelled 12-digit numbers", () => {
    expect(findUpiRef("412345678901\n498765432109")).toBeNull();
  });

  it("gives null when there are no digits", () => {
    expect(findUpiRef("Payment successful")).toBeNull();
  });

  it("ignores a 12-digit run inside a longer digit run", () => {
    expect(findUpiRef("Order 1234567890123456")).toBeNull();
    expect(findUpiRef("UTR 1234567890123")).toBeNull();
  });

  it("does not take a phone number for the ID", () => {
    expect(findUpiRef("Paid to Ravi +91 98765 43210\nRs 1300")).toBeNull();
    expect(findUpiRef("UTR\nRavi +91 98765 43210\n 412345678901")).toBe("412345678901");
    expect(findUpiRef("Mobile 98765 43210")).toBeNull();
    expect(findUpiRef("Paid to +919876543210")).toBeNull();
    expect(findUpiRef("UPI Ref No. +919876543210 309812345678")).toBe("309812345678");
  });

  it("joins only the 4-4-4 grouping a UTR is shown in", () => {
    expect(findUpiRef("UTR 41234 5678901")).toBeNull();
    expect(findUpiRef("UTR 412 345 678 901")).toBeNull();
  });

  it("does not join groups that would make more than 12 digits", () => {
    expect(findUpiRef("4123 4567 8901 2345")).toBeNull();
  });
});

describe("amountSeen", () => {
  it("matches common ways an amount is printed", () => {
    expect(amountSeen("Paid ₹1,300", 1300)).toBe(true);
    expect(amountSeen("Amount Rs. 1300.00", 1300)).toBe(true);
    expect(amountSeen("INR 1300", 1300)).toBe(true);
    expect(amountSeen("You paid 1300", 1300)).toBe(true);
    expect(amountSeen("₹ 1,300.00", 1300)).toBe(true);
  });

  it("allows for OCR reading the rupee sign as a 2 or another symbol", () => {
    // Tesseract's English model has no ₹: it comes out as "2", "=", "~" or "£" stuck to the number
    expect(amountSeen("21,300", 1300)).toBe(true);
    expect(amountSeen("XXXX4821 =2,600", 2600)).toBe(true);
    expect(amountSeen("~650", 650)).toBe(true);
    expect(amountSeen("£1,950", 1950)).toBe(true);
    expect(amountSeen("4821,300", 1300)).toBe(false);
  });

  it("does not match a different amount that shares digits", () => {
    expect(amountSeen("₹130", 1300)).toBe(false);
    expect(amountSeen("₹13,000", 1300)).toBe(false);
    expect(amountSeen("₹1,300.50", 1300)).toBe(false);
    expect(amountSeen("UTR 412345678901300", 1300)).toBe(false);
  });
});

describe("isUpiRef", () => {
  it("accepts exactly 12 digits", () => {
    expect(isUpiRef("412345678901")).toBe(true);
    expect(isUpiRef("41234567890")).toBe(false);
    expect(isUpiRef("4123456789012")).toBe(false);
    expect(isUpiRef("41234567890a")).toBe(false);
    expect(isUpiRef(" 412345678901")).toBe(false);
  });
});
