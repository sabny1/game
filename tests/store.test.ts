import { beforeAll, describe, expect, it, vi } from "vitest";

// The first import reads the whole Stellar SDK, which is slow on a cold disk.
beforeAll(async () => {
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  });
  await import("../src/shop/store.ts");
}, 60_000);

describe("saved ticket", () => {
  it("accepts an older ticket and refuses damaged ones", async () => {
    const { parseTicket } = await import("../src/shop/store.ts");
    expect(parseTicket({ code: "ABC", number: 0, sentAt: 5 })).toEqual({ code: "ABC", number: 0, sentAt: 5, receipts: [] });
    expect(parseTicket({ code: "ABC", number: "0", sentAt: 5, receipts: [null, { label: "Paid", hash: "x" }] })).toEqual({
      code: "ABC", number: null, sentAt: 5, receipts: [{ label: "Paid", hash: "x" }],
    });
    for (const bad of [null, 3, "x", {}, { code: 1, sentAt: 5 }, { code: "ABC" }]) expect(parseTicket(bad)).toBeNull();
  });
});

describe("cart", () => {
  it("never exceeds the stock or the contract's limit", async () => {
    const { useShop, cartTotal, cartLines } = await import("../src/shop/store.ts");
    useShop.setState({ menu: [{ name: "A", price: 25n, stock: 3 }, { name: "B", price: 10n, stock: 99 }] });
    const { setQuantity } = useShop.getState();
    setQuantity(0, 9);
    setQuantity(1, 50);
    const { cart, menu } = useShop.getState();
    expect(cart).toEqual({ 0: 3, 1: 20 });
    expect(cartTotal(cart, menu)).toBe(275n);
    setQuantity(1, -4);
    expect(cartLines(useShop.getState().cart)).toEqual([{ item: 0, qty: 3 }]);
  });
});
