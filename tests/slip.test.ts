import { describe, expect, it } from "vitest";
import { checkAddress, createSealKeys, hashSlip, openSlip, publicPoint, sealSlip, slipContext, type Address } from "../src/chain/slip.ts";

const home: Address = { name: "Rina Contoh", phone: "+62 812-0000-0000", street: "Jl. Contoh No. 1 🏠", city: "Malang", postcode: "65119", note: "" };
const context = slipContext("CTEST", 0);

describe("address slip", () => {
  it("opens only with the seller's key, for that shop, unchanged", async () => {
    const [seller, stranger] = await Promise.all([createSealKeys(), createSealKeys()]);
    const slip = await sealSlip({ ...home, name: "  Rina Contoh " }, await publicPoint(seller.publicKey), context);
    expect(await openSlip(slip, seller.privateKey, context)).toEqual(home);
    // Chat apps wrap long lines.
    expect(await openSlip(` ${slip.slice(0, 90)}\n${slip.slice(90)} `, seller.privateKey, context)).toEqual(home);
    const flipped = slip.slice(0, -2) + (slip.at(-2) === "A" ? "B" : "A") + slip.at(-1);
    for (const attempt of [
      () => openSlip(slip, stranger.privateKey, context),
      () => openSlip(slip, seller.privateKey, slipContext("CTEST", 1)),
      () => openSlip(flipped, seller.privateKey, context),
      () => openSlip(slip.slice(0, 120), seller.privateKey, context),
    ]) await expect(attempt()).rejects.toThrow(/does not open/);
    await expect(openSlip("hello", seller.privateKey, context)).rejects.toThrow(/not an address slip/);
  });

  it("never shows the address, not even by looking the same or by its length", async () => {
    const seal = await publicPoint((await createSealKeys()).publicKey);
    const [a, b, long] = await Promise.all([sealSlip(home, seal, context), sealSlip(home, seal, context), sealSlip({ ...home, street: "Jl. Contoh Panjang Sekali No. 100" }, seal, context)]);
    expect(a).not.toBe(b);
    expect(long.length).toBe(a.length);
    expect(a).not.toMatch(/Rina|Malang/);
    const [x, y] = await Promise.all([hashSlip(a), hashSlip(`${a}\n`)]);
    expect(x).toEqual(y);
    expect(x.length).toBe(32);
  });

  it("does not let the seller's key leave the browser", async () => {
    const { privateKey } = await createSealKeys();
    await expect(crypto.subtle.exportKey("pkcs8", privateKey)).rejects.toThrow();
  });

  it("says what is missing from an address", () => {
    expect(checkAddress(home)).toEqual({});
    expect(Object.keys(checkAddress({ ...home, name: " ", phone: "12", postcode: "?", street: "x".repeat(200) })).sort()).toEqual(["name", "phone", "postcode", "street"]);
  });
});
