import { describe, expect, it } from "vitest";
import { KIND, MAX_LINES } from "../src/chain/toko.ts";
import { bestSize, guessBody, isBody, MODEL, sits } from "../src/shop/fit.ts";
import { SAMPLE_RACKS } from "../src/shop/samples.ts";
import { bagTotal, inBag, parseTickets, withLine } from "../src/shop/toko.ts";

const [tee, , , trousers] = SAMPLE_RACKS as [(typeof SAMPLE_RACKS)[0], (typeof SAMPLE_RACKS)[0], (typeof SAMPLE_RACKS)[0], (typeof SAMPLE_RACKS)[0]];
const sizeFor = (product: typeof tee, body: Partial<typeof MODEL>) => product.sizes[bestSize(product, { ...MODEL, ...body })]?.name;

describe("size advice", () => {
  it("goes up with the person", () => {
    expect([80, 88, 94, 100, 106].map((chest) => sizeFor(tee, { chest }))).toEqual(["S", "M", "L", "XL", "XXL"]);
    expect([74, 78, 85, 92, 99].map((waist) => sizeFor(trousers, { waist }))).toEqual(["S", "M", "L", "XL", "XXL"]);
  });
  it("lets trousers give a centimetre, and no more", () => {
    expect(sizeFor(trousers, { waist: 75 })).toBe("S");
    expect(sizeFor(trousers, { waist: 76 })).toBe("M");
  });
  it("says so when nothing fits", () => {
    expect(sizeFor(tee, { chest: 130 })).toBeUndefined();
    expect(sits(KIND.Tee, tee.sizes[4]!, { ...MODEL, chest: 130 })).toBe("too tight");
    expect(sizeFor(trousers, { waist: 110 })).toBeUndefined();
  });
  it("guesses within what a person can enter", () => {
    for (const height of [140, 172, 210]) for (const weight of [35, 62, 160]) expect(isBody(guessBody(height, weight))).toBe(true);
    const { chest, waist } = guessBody(172, 62);
    expect(chest).toBeGreaterThan(86);
    expect(chest).toBeLessThan(98);
    expect(waist).toBeGreaterThan(70);
    expect(waist).toBeLessThan(82);
  });
});

describe("bag", () => {
  const soot = { product: 0, colour: 0, size: 1 };
  it("holds no more than the stock, and drops empty lines", () => {
    let bag = withLine([], SAMPLE_RACKS, soot, 3);
    expect(inBag(bag, soot)).toBe(3);
    expect(bagTotal(bag, SAMPLE_RACKS)).toBe(270_000_000n);
    bag = withLine(bag, SAMPLE_RACKS, soot, 99);
    expect(inBag(bag, soot)).toBe(10);
    const few = { product: 1, colour: 0, size: 4 };
    expect(inBag(withLine(bag, SAMPLE_RACKS, few, 9), few)).toBe(3);
    expect(withLine(bag, SAMPLE_RACKS, soot, 0)).toEqual([]);
    expect(withLine([], SAMPLE_RACKS, { product: 9, colour: 0, size: 0 }, 1)).toEqual([]);
  });
  it("holds as many different things as the contract takes", () => {
    let bag = withLine([], SAMPLE_RACKS, soot, 1);
    for (let colour = 0; colour < 4; colour++) for (let size = 0; size < 5; size++) bag = withLine(bag, SAMPLE_RACKS, { product: 0, colour, size }, 1);
    expect(bag).toHaveLength(MAX_LINES);
  });
});

describe("saved parcels", () => {
  it("survive odd contents of the browser's storage", () => {
    expect(parseTickets(null)).toEqual([]);
    expect(parseTickets({ slip: "x" })).toEqual([]);
    expect(parseTickets([null, { slip: 5 }, { slip: "MAMPIR1.a", sentAt: 12, number: "3", receipts: [{}, { hash: "ab", label: "Paid" }] }])).toEqual([
      { slip: "MAMPIR1.a", sentAt: 12, number: null, receipts: [{ hash: "ab", label: "Paid" }] },
    ]);
  });
});
