import { Keypair } from "@stellar/stellar-sdk";
import { beforeEach, expect, it, vi } from "vitest";
import type { Piece } from "../src/chain/lemari.ts";
import { keySigner } from "../src/chain/signer.ts";
import { PARCEL } from "../src/chain/toko.ts";
import { SAMPLE_RACKS } from "../src/shop/samples.ts";

const data = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => void data.set(k, v),
  removeItem: (k: string) => void data.delete(k),
});

/** Stands in for both contracts, so these tests need no network. */
const chain = { pieces: [] as Piece[], paid: [] as bigint[], replyLost: false, fails: false, status: 0 as number };
const order = () => ({ shop: 0, number: 0, lines: [{ product: 0, colour: 1, size: 2, qty: 1 }], status: chain.status, slip_hash: new Uint8Array(32) });
vi.mock("../src/config/toko.ts", () => ({
  tokoDeployment: { contractId: "TOKO", shopId: 0 },
  toko: {
    getShop: async () => ({ open: true, name: "Toko" }),
    getProducts: async () => SAMPLE_RACKS,
    getOrder: async () => order(),
    recentOrders: async () => [],
  },
}));
vi.mock("../src/config/lemari.ts", () => ({
  lemariDeployment: { contractId: "LEMARI", tokoId: "TOKO" },
  lemari: {
    prices: async () => [10_000_000n, 10_000_000n, 0n, 10_000_000n],
    piecesOf: async () => chain.pieces,
    buy: async (_: unknown, piece: Piece, price: bigint) => {
      if (chain.fails) throw new Error("fetch failed");
      chain.pieces = [...chain.pieces, piece];
      chain.paid.push(price);
      if (chain.replyLost) throw new Error("fetch failed");
      return { hash: "h", value: undefined };
    },
  },
}));
vi.mock("../src/chain/wallet.ts", () => ({ usdcBalance: async () => 10n, prepareWallet: async () => "", balances: async () => ({}) }));

const boneTee = { kind: 0, rgb: 0xe2dac6 };
async function open() {
  vi.resetModules();
  const { enter } = await import("../src/account/account.ts");
  const { useToko, isYours } = await import("../src/shop/toko.ts");
  const { useWardrobe } = await import("../src/shop/wardrobe.ts");
  enter("guest", keySigner(Keypair.random()));
  await useToko.getState().refresh();
  return { toko: useToko, wardrobe: useWardrobe, isYours };
}
beforeEach(() => {
  data.clear();
  Object.assign(chain, { pieces: [], paid: [], replyLost: false, fails: false, status: PARCEL.Placed });
});
const L = { product: 0, colour: 1, size: 2 };

it("pays, owns and wears it without an address, a bag or a parcel", async () => {
  const { toko, wardrobe, isYours } = await open();
  expect(await toko.getState().buyForGame(L)).toBe(true);
  expect(chain.paid).toEqual([10_000_000n]);
  expect(wardrobe.getState().top).toMatchObject({ ...boneTee, size: { name: "L" } });
  expect(wardrobe.getState().owned).toHaveLength(1);
  expect(toko.getState()).toMatchObject({ bag: [], tickets: [], busy: null, error: null });
  expect(isYours(SAMPLE_RACKS[0]!, L, toko.getState().pieces, [])).toBe(true);
  expect(isYours(SAMPLE_RACKS[0]!, { ...L, colour: 0 }, toko.getState().pieces, wardrobe.getState().owned)).toBe(false);
});

it("keeps it once when the reply gets lost, and gives nothing when the payment failed", async () => {
  const { toko, wardrobe } = await open();
  chain.fails = true;
  expect(await toko.getState().buyForGame(L)).toBe(false);
  expect(toko.getState().error).toMatch(/Cannot reach/);
  expect(wardrobe.getState().owned).toEqual([]);
  Object.assign(chain, { fails: false, replyLost: true });
  expect(await toko.getState().buyForGame(L)).toBe(true);
  expect([chain.paid.length, wardrobe.getState().owned.length]).toEqual([1, 1]);
});

it("does not sell what has no price for the game", async () => {
  const { toko } = await open();
  expect(await toko.getState().buyForGame({ product: 2, colour: 0, size: 0 })).toBe(false);
  expect(chain.paid).toEqual([]);
});

it("changes size without a second one in the wardrobe", async () => {
  const { toko, wardrobe } = await open();
  await toko.getState().buyForGame(L);
  const size = SAMPLE_RACKS[0]!.sizes[4]!;
  wardrobe.getState().wear({ kind: 0, rgb: boneTee.rgb, size });
  expect(wardrobe.getState()).toMatchObject({ top: { size }, owned: [{ size }] });
});

it("hangs up what the saved game has missed, once", async () => {
  chain.pieces = [{ shop: 0, product: 0, colour: 1 }, { shop: 9, product: 0, colour: 0 }];
  const { toko, wardrobe } = await open();
  await toko.getState().refreshPieces();
  await toko.getState().refreshPieces();
  expect(wardrobe.getState().owned).toMatchObject([boneTee]);
});

it("keeps what was bought for the game when a real one is sent back", async () => {
  for (const forGame of [true, false]) {
    chain.status = PARCEL.Shipped;
    chain.pieces = [];
    const { toko, wardrobe } = await open();
    wardrobe.getState().own([{ kind: 0, rgb: boneTee.rgb, size: SAMPLE_RACKS[0]!.sizes[2]! }]);
    if (forGame) await toko.getState().buyForGame(L);
    toko.setState({ tickets: [{ slip: "s", number: 0, sentAt: 1, receipts: [] }] });
    await toko.getState().refreshParcels();
    chain.status = PARCEL.Returned;
    await toko.getState().refreshParcels();
    expect(wardrobe.getState().owned).toHaveLength(forGame ? 1 : 0);
  }
});
