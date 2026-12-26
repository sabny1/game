// The seller's side of the clothes shop: one shop per browser, run with its own testnet key.
import type { Keypair } from "@stellar/stellar-sdk";
import { create } from "zustand";
import { describeError, type Receipt } from "../chain/calls.ts";
import { type Address, hashSlip, openSlip, sameBytes, slipContext } from "../chain/slip.ts";
import { type ClothesShop, isDone, PARCEL, type Parcel, type Product } from "../chain/toko.ts";
import { prepareWallet, usdcBalance } from "../chain/wallet.ts";
import { toko, tokoDeployment } from "../config/toko.ts";
import { createKey, loadKey } from "./keys.ts";
import { SAMPLE_RACKS } from "./samples.ts";
import { sealKeys } from "./sealkey.ts";

const SHOP = `mampir.toko.${tokoDeployment.contractId}`;

interface SellerState {
  shopId: number | null;
  shop: ClothesShop | null;
  products: Product[];
  orders: Parcel[];
  earned: bigint | null;
  /** Addresses from slips that were opened, by order. In memory only, gone with the tab. */
  addresses: Record<number, Address>;
  /** False when this browser no longer holds the key that new slips are sealed for. */
  canOpen: boolean;
  /** What is being done right now, in words. Null when idle. */
  busy: string | null;
  error: string | null;
  notice: { text: string; hash?: string } | null;

  open(name: string, withSamples: boolean): Promise<void>;
  setOpen(open: boolean): Promise<void>;
  renewSeal(): Promise<void>;
  addProduct(product: Product): Promise<boolean>;
  setProduct(index: number, price: bigint, stock: number[]): Promise<boolean>;
  readSlip(slip: string): Promise<boolean>;
  pack(order: Parcel): Promise<void>;
  ship(order: Parcel, tracking: string): Promise<void>;
  giveBack(order: Parcel): Promise<void>;
  settle(order: Parcel): Promise<void>;
  refresh(): Promise<void>;
  dismiss(): void;
}

function savedShop(): number | null {
  const saved = globalThis.localStorage?.getItem(SHOP);
  return saved && /^\d+$/.test(saved) && loadKey("seller") ? Number(saved) : null;
}

export const useSeller = create<SellerState>((set, get) => {
  async function run(busy: string, action: () => Promise<{ text: string; hash?: string } | void>): Promise<boolean> {
    if (get().busy) return false;
    set({ busy, error: null, notice: null });
    try {
      const notice = await action();
      if (notice) set({ notice });
      return true;
    } catch (error) {
      set({ error: describeError(error) });
      return false;
    } finally {
      set({ busy: null });
      // Show the true state either way: a refused step often means it moved on.
      void get().refresh().catch(() => {});
    }
  }
  /** One contract call by the seller, with what to say when it worked. */
  const act = (busy: string, text: string, call: (key: Keypair, shopId: number) => Promise<Receipt<unknown>>) =>
    run(busy, async () => {
      const key = loadKey("seller");
      const { shopId } = get();
      if (!key || shopId === null) throw new Error("This browser has no shop yet.");
      const { hash } = await call(key, shopId);
      return { text, hash };
    });
  const nameOf = ({ number }: Parcel) => `Order ${number + 1}`;

  return {
    shopId: savedShop(),
    shop: null,
    products: [],
    orders: [],
    earned: null,
    addresses: {},
    canOpen: true,
    busy: null,
    error: null,
    notice: null,

    open: async (name, withSamples) => {
      await run("Making a testnet account", async () => {
        const key = loadKey("seller") ?? createKey("seller");
        const { point } = await sealKeys();
        await prepareWallet(key, 0n);
        set({ busy: "Opening the shop" });
        const { value: shopId, hash } = await toko.openShop(key, name.trim(), point);
        localStorage.setItem(SHOP, String(shopId));
        set({ shopId });
        for (const [index, product] of (withSamples ? SAMPLE_RACKS : []).entries()) {
          set({ busy: `Filling the racks, ${index + 1} of ${SAMPLE_RACKS.length}` });
          await toko.addProduct(key, shopId, product);
        }
        return { text: "Your shop is open on the Stellar testnet.", hash };
      });
    },
    setOpen: async (open) => {
      await act(open ? "Opening" : "Closing", open ? "The shop is open." : "The shop is closed. Orders already paid still count.", (key, id) => toko.setOpen(key, id, open));
    },
    renewSeal: async () => {
      await act("Renewing the key", "New slips are sealed for this browser from now on.", async (key, id) => toko.setSeal(key, id, (await sealKeys()).point));
    },
    addProduct: (product) => act(`Hanging up ${product.name}`, `${product.name} is on the racks.`, (key, id) => toko.addProduct(key, id, product)),
    setProduct: (index, price, stock) => act("Saving", `${get().products[index]?.name ?? "It"} is updated.`, (key, id) => toko.setProduct(key, id, index, price, stock)),

    readSlip: (slip) =>
      run("Opening the slip", async () => {
        const { shopId } = get();
        if (shopId === null) return;
        const { privateKey } = await sealKeys();
        const address = await openSlip(slip, privateKey, slipContext(tokoDeployment.contractId, shopId));
        const print = await hashSlip(slip);
        const order = get().orders.find(({ slip_hash }) => sameBytes(slip_hash, print));
        // Anyone can seal a slip for this shop. Only one that was paid for counts.
        if (!order) throw new Error("This slip opens, but no recent order was paid with it. Do not send anything.");
        set({ addresses: { ...get().addresses, [order.number]: address } });
        return { text: `This slip belongs to ${nameOf(order).toLowerCase()}.` };
      }),
    pack: async (order) => {
      await act("Packing", `${nameOf(order)} is packed.`, (key, id) => toko.pack(key, id, order.number));
    },
    ship: async (order, tracking) => {
      await act("Marking as sent", `${nameOf(order)} is on its way.`, (key, id) => toko.ship(key, id, order.number, tracking.trim()));
    },
    giveBack: async (order) => {
      await act("Returning the money", `${nameOf(order)}: the buyer has the money back.`, (key, id) => toko.giveBack(key, id, order.number));
    },
    settle: async (order) => {
      await act("Collecting", `${nameOf(order)} is closed. You have been paid.`, (key, id) => toko.settle(key, id, order.number));
    },

    refresh: async () => {
      const { shopId } = get();
      const key = loadKey("seller");
      if (shopId === null || !key) return;
      const [shop, products, orders, earned, { point }] = await Promise.all([
        toko.getShop(shopId),
        toko.getProducts(shopId),
        toko.recentOrders(shopId),
        usdcBalance(key.publicKey()),
        sealKeys(),
      ]);
      set({ shop, products, orders, earned, canOpen: sameBytes(shop.seal, point) });
    },
    dismiss: () => set({ error: null, notice: null }),
  };
});

/** What still needs something from someone, oldest first. */
export const openParcels = (orders: Parcel[]) => orders.filter((o) => !isDone(o.status)).sort((a, b) => a.number - b.number);
export const pastParcels = (orders: Parcel[]) => orders.filter((o) => isDone(o.status));
/** True when the seller let a deadline pass and the buyer may take a refund. */
export const isLate = (order: Parcel, now: number) => (order.status === PARCEL.Placed || order.status === PARCEL.Packed) && now > Number(order.deadline);
