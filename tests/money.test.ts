import { describe, expect, it } from "vitest";
import { ContractError, describeError } from "../src/chain/calls.ts";
import { formatUsdc, parseUsdc } from "../src/chain/money.ts";
import { createPickupCode, formatPickupCode, hashPickupCode, normalizePickupCode } from "../src/chain/pickup-code.ts";

describe("amounts", () => {
  it("round-trips without floating point", () => {
    for (const n of [1n, 25_000_000n, 9_999_999n, 123_456_789_012_345n]) expect(parseUsdc(formatUsdc(n))).toBe(n);
    expect(formatUsdc(45_000_000n)).toBe("4.50");
    expect(parseUsdc("2,5")).toBe(25_000_000n);
  });
  it("refuses anything that is not a plain amount", () => {
    for (const text of ["", "-1", "1e5", "0x10", "1.2.3", "1.00000001", "abc", "١"]) expect(parseUsdc(text)).toBeNull();
  });
});

describe("pickup codes", () => {
  it("are long, unique and survive sloppy typing", async () => {
    const codes = new Set(Array.from({ length: 500 }, createPickupCode));
    expect(codes.size).toBe(500);
    const code = [...codes][0]!;
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{16}$/);
    const typed = ` ${formatPickupCode(code).toLowerCase()} `.replace(/0/g, "o").replace(/1/g, "l");
    expect(normalizePickupCode(typed)).toBe(code);
    expect(await hashPickupCode(typed)).toEqual(await hashPickupCode(code));
  });
});

describe("errors", () => {
  it("explains contract refusals and hides stack text", () => {
    expect(describeError(new Error("HostError: Error(Contract, #111)\nlog"))).toMatch(/Sold out/);
    expect(describeError(new Error("Error(Contract, #10)"))).toMatch(/Not enough/);
    expect(describeError(new ContractError("As is."))).toBe("As is.");
    expect(describeError(new TypeError("Failed to fetch"))).toMatch(/Cannot reach/);
  });
});
