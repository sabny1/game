// The seller's side: one shop per browser, run with its own testnet key.
import { create } from "zustand";
import { describeError } from "../chain/calls.ts";
import { isFinal, STATUS, type MenuItem, type Order, type Shop } from "../chain/kedai.ts";
import { normalizePickupCode, pickupCodeBytes } from "../chain/pickup-code.ts";
import { prepareWallet, usdcBalance } from "../chain/wallet.ts";
import { deployment, kedai } from "../config/kedai.ts";
import { createKey, loadKey } from "./keys.ts";

const SHOP = `mampir.shop.${deployment.contractId}`;

const SAMPLE_MENU: MenuItem[] = [
  { name: "Kopi Susu", price: 25_000_000n, stock: 30 },
  { name: "Americano", price: 20_000_000n, stock: 30 },
  { name: "Es Teh Manis", price: 12_500_000n, stock: 40 },
];

interface MerchantState {
  shopId: number | null;
  shop: Shop | null;
  menu: MenuItem[];
  orders: Order[];
  earned: bigint | null;
  /** What is being done right now, in words. Null when idle. */
  busy: string | null;
  error: string | null;
  notice: { text: string; hash?: string } | null;

  open(name: string, withSamples: boolean): Promise<void>;
  setOpen(open: boolean): Promise<void>;
  addItem(item: MenuItem): Promise<boolean>;
  setItem(index: number, price: bigint, stock: number): Promise<void>;
  accept(order: Order): Promise<void>;
  ready(order: Order): Promise<void>;
  reject(order: Order): Promise<void>;
  complete(order: Order, code: string): Promise<void>;
  claimNoShow(order: Order): Promise<void>;
  refresh(): Promise<void>;
  dismiss(): void;
}

function savedShop(): number | null {
  const saved = localStorage.getItem(SHOP);
  return saved && /^\d+$/.test(saved) && loadKey("merchant") ? Number(saved) : null;
}

export const useMerchant = create<MerchantState>((set, get) => {
  const say = (busy: string) => set({ busy });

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

  const context = () => {
    const key = loadKey("merchant");
    const { shopId } = get();
    if (!key || shopId === null) throw new Error("This browser has no shop yet.");
    return { key, shopId };
  };

  return {
    shopId: savedShop(),
    shop: null,
    menu: [],
    orders: [],
    earned: null,
    busy: null,
    error: null,
    notice: null,

    open: async (name, withSamples) => {
      await run("Making a testnet account", async () => {
        const key = loadKey("merchant") ?? createKey("merchant");
        await prepareWallet(key, 0n);
        say("Opening the shop");
        const { value: shopId, hash } = await kedai.openShop(key, name.trim());
        localStorage.setItem(SHOP, String(shopId));
        set({ shopId });
        if (withSamples) {
          for (const [index, item] of SAMPLE_MENU.entries()) {
            say(`Adding the sample menu, ${index + 1} of ${SAMPLE_MENU.length}`);
            await kedai.addItem(key, shopId, item);
          }
        }
        return { text: "Your shop is open on the Stellar testnet.", hash };
      });
    },

    setOpen: async (open) => {
      await run(open ? "Opening" : "Closing", async () => {
        const { key, shopId } = context();
        const { hash } = await kedai.setOpen(key, shopId, open);
        return { text: open ? "The shop is open." : "The shop is closed. Orders already paid still count.", hash };
      });
    },

    addItem: (item) =>
      run(`Adding ${item.name}`, async () => {
        const { key, shopId } = context();
        const { hash } = await kedai.addItem(key, shopId, item);
        return { text: `${item.name} is on the menu.`, hash };
      }),

    setItem: async (index, price, stock) => {
      await run("Saving", async () => {
        const { key, shopId } = context();
        const { hash } = await kedai.setItem(key, shopId, index, price, stock);
        return { text: `${get().menu[index]?.name ?? "Item"} is updated.`, hash };
      });
    },

    accept: async ({ number }) => {
      await run("Accepting", async () => {
        const { key, shopId } = context();
        const { hash } = await kedai.accept(key, shopId, number);
        return { text: `Order ${number + 1} accepted.`, hash };
      });
    },
    ready: async ({ number }) => {
      await run("Updating", async () => {
        const { key, shopId } = context();
        const { hash } = await kedai.ready(key, shopId, number);
        return { text: `Order ${number + 1} is marked ready.`, hash };
      });
    },
    reject: async ({ number }) => {
      await run("Returning the money", async () => {
        const { key, shopId } = context();
        const { hash } = await kedai.reject(key, shopId, number);
        return { text: `Order ${number + 1} declined. The buyer has the money back.`, hash };
      });
    },
    complete: async ({ number }, code) => {
      await run("Checking the code", async () => {
        const { key, shopId } = context();
        if (normalizePickupCode(code).length !== 16) throw new Error("A pickup code has 16 characters.");
        const { hash } = await kedai.complete(key, shopId, number, pickupCodeBytes(code));
        return { text: `Order ${number + 1} handed over. You have been paid.`, hash };
      });
    },
    claimNoShow: async ({ number }) => {
      await run("Claiming", async () => {
        const { key, shopId } = context();
        const { hash } = await kedai.claimNoShow(key, shopId, number);
        return { text: `Order ${number + 1} closed as not collected. You have been paid.`, hash };
      });
    },

    refresh: async () => {
      const { shopId } = get();
      const key = loadKey("merchant");
      if (shopId === null || !key) return;
      const [shop, menu, orders, earned] = await Promise.all([
        kedai.getShop(shopId),
        kedai.getMenu(shopId),
        kedai.recentOrders(shopId),
        usdcBalance(key.publicKey()),
      ]);
      set({ shop, menu, orders, earned });
    },

    dismiss: () => set({ error: null, notice: null }),
  };
});

/** Waiting orders first and oldest on top, as on a kitchen rail. */
export const openOrders = (orders: Order[]) =>
  orders.filter((o) => !isFinal(o.status)).sort((a, b) => a.number - b.number);
export const pastOrders = (orders: Order[]) => orders.filter((o) => isFinal(o.status));

/** True when the seller let the deadline pass and the buyer may take a refund. */
export const missedDeadline = (order: Order, now: number) =>
  (order.status === STATUS.Placed || order.status === STATUS.Accepted) && now > Number(order.deadline);
