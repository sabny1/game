// The buyer's side: shop, cart, test wallet and the order in progress.
import { create } from "zustand";
import { approve, Cancelled, useAccount } from "../account/account.ts";
import { describeError, type Receipt } from "../chain/calls.ts";
import { isFinal, type MenuItem, type Order, type OrderLine, type Shop } from "../chain/kedai.ts";
import { createPickupCode, hashPickupCode } from "../chain/pickup-code.ts";
import { formatUsdc } from "../chain/money.ts";
import type { Signer } from "../chain/signer.ts";
import { prepareWallet, usdcBalance } from "../chain/wallet.ts";
import { deployment, kedai } from "../config/kedai.ts";

/** Test USDC a new wallet starts with. */
export const STARTING_USDC = 200_000_000n;

const parameter = new URLSearchParams(globalThis.location?.search ?? "").get("shop");
/** Which shop stands in the city: the demo shop, or one from a merchant's link. */
export const SHOP_ID = parameter && /^\d{1,9}$/.test(parameter) ? Number(parameter) : deployment.shopId;
export const isDemoShop = SHOP_ID === deployment.shopId;

/** Kept in the browser so a closed tab never loses the pickup code. */
interface Ticket {
  code: string;
  /** Unknown while the payment is on its way. */
  number: number | null;
  /** Seconds since 1970, by this computer's clock. */
  sentAt: number;
  /** Transactions of this order, oldest first. */
  receipts: { label: string; hash: string }[];
}
/** Each account has its own, so signing in as someone else never shows a stranger's order. */
const ticketSlot = () => accountSlot(`mampir.ticket.${deployment.contractId}.${SHOP_ID}`);
/** Guests keep the plain name, which is where orders were before there were accounts. */
export function accountSlot(name: string): string {
  const { kind, address } = useAccount.getState();
  return kind && kind !== "guest" ? `${name}.${address}` : name;
}

function readTicket(): Ticket | null {
  try {
    return parseTicket(JSON.parse(localStorage.getItem(ticketSlot()) ?? "null"));
  } catch {
    return null;
  }
}

/** Accepts only what this version can show, filling in what is optional. */
export function parseTicket(data: unknown): Ticket | null {
  if (typeof data !== "object" || data === null) return null;
  const { code, number, sentAt, receipts } = data as Partial<Ticket>;
  if (typeof code !== "string" || typeof sentAt !== "number") return null;
  return {
    code,
    sentAt,
    number: typeof number === "number" ? number : null,
    receipts: Array.isArray(receipts) ? receipts.filter((r) => typeof r?.hash === "string") : [],
  };
}
const saveTicket = (ticket: Ticket | null) =>
  ticket ? localStorage.setItem(ticketSlot(), JSON.stringify(ticket)) : localStorage.removeItem(ticketSlot());

export type Busy = null | "wallet" | "paying" | "confirming" | "cancelling" | "refunding";

interface ShopState {
  shop: Shop | null;
  menu: MenuItem[];
  /** Quantity by menu position. */
  cart: Record<number, number>;
  address: string | null;
  balance: bigint | null;
  ticket: Ticket | null;
  order: Order | null;
  busy: Busy;
  error: string | null;
  /** False while the testnet cannot be reached. */
  online: boolean;

  setQuantity(item: number, quantity: number): void;
  setUpWallet(): Promise<void>;
  pay(): Promise<void>;
  confirm(): Promise<void>;
  cancel(): Promise<void>;
  refund(): Promise<void>;
  topUp(): Promise<void>;
  finish(): void;
  dismissError(): void;
  refreshShop(): Promise<void>;
  refreshOrder(): Promise<void>;
}

let wallet: Signer | null = null;
let settingUp: Promise<void> | null = null;

export const cartLines = (cart: Record<number, number>): OrderLine[] =>
  Object.entries(cart)
    .filter(([, qty]) => qty > 0)
    .map(([item, qty]) => ({ item: Number(item), qty }));

export const cartTotal = (cart: Record<number, number>, menu: MenuItem[]) =>
  cartLines(cart).reduce((sum, { item, qty }) => sum + (menu[item]?.price ?? 0n) * BigInt(qty), 0n);

export const useShop = create<ShopState>((set, get) => {
  /** Runs one action at a time and turns failures into a message. */
  async function run(busy: Exclude<Busy, null>, action: () => Promise<void>) {
    if (get().busy) return;
    set({ busy, error: null });
    try {
      await action();
    } catch (error) {
      if (!(error instanceof Cancelled)) set({ error: describeError(error) });
    } finally {
      set({ busy: null });
    }
  }

  /** Remembers the ticket here and in the browser. */
  function keep(ticket: Ticket | null) {
    saveTicket(ticket);
    set({ ticket });
  }

  async function refreshBalance() {
    if (wallet) set({ balance: await usdcBalance(wallet.address) });
  }

  /** Settles the current order with one contract call by the buyer. */
  async function settle(label: string, call: (key: Signer, number: number) => Promise<Receipt<void>>) {
    const { ticket } = get();
    if (!wallet || ticket?.number == null) return;
    const { hash } = await call(wallet, ticket.number);
    keep({ ...ticket, receipts: [...ticket.receipts, { label, hash }] });
    await Promise.all([get().refreshOrder(), refreshBalance()]);
  }

  return {
    shop: null,
    menu: [],
    cart: {},
    address: null,
    balance: null,
    ticket: null,
    order: null,
    busy: null,
    error: null,
    online: true,

    setQuantity: (item, quantity) => {
      const most = Math.min(20, get().menu[item]?.stock ?? 0);
      set({ cart: { ...get().cart, [item]: Math.max(0, Math.min(most, quantity)) }, error: null });
    },

    /** Safe to call often: it only creates and fills a wallet when needed. */
    setUpWallet: () => {
      settingUp ??= (async () => {
        try {
          const { signer, kind } = useAccount.getState();
          // Not signed in yet: the game asks again once someone is.
          if (!signer) return;
          wallet = signer;
          set({ address: wallet.address, ticket: readTicket() });
          const balance = await usdcBalance(wallet.address);
          // Someone's own wallet would ask them to sign, so that waits until they want it.
          if (balance === 0n && !get().ticket && kind !== "wallet") await prepareWallet(wallet, STARTING_USDC);
          await refreshBalance();
        } catch (error) {
          set({ error: describeError(error) });
        } finally {
          settingUp = null;
        }
      })();
      return settingUp;
    },

    pay: () =>
      run("paying", async () => {
        await (settingUp ?? (get().balance === null ? get().setUpWallet() : undefined));
        const { cart, menu, ticket } = get();
        const lines = cartLines(cart);
        if (!wallet || lines.length === 0 || ticket) return;
        await approve(`pay ${formatUsdc(cartTotal(cart, menu))} USDC`);
        const code = createPickupCode();
        const sent: Ticket = { code, number: null, sentAt: Math.floor(Date.now() / 1000), receipts: [] };
        // Saved first: if the tab closes mid-payment, the code survives.
        saveTicket(sent);
        try {
          const { hash, value: number } = await kedai.place(
            wallet,
            SHOP_ID,
            lines,
            cartTotal(cart, menu),
            await hashPickupCode(code),
          );
          keep({ ...sent, number, receipts: [{ label: "Paid into escrow", hash }] });
          set({ cart: {} });
        } catch (error) {
          // Look on chain before giving up: a lost reply is not a failed payment.
          const found = await findOrder(wallet.address, sent).catch(() => undefined);
          if (!found) {
            // Undefined means we could not look, so keep the code and check later.
            keep(found === null ? null : sent);
            throw error;
          }
          keep({ ...sent, number: found.number });
          set({ cart: {} });
        }
        await Promise.all([get().refreshOrder(), refreshBalance(), get().refreshShop()]);
      }),

    confirm: () => run("confirming", () => settle("Pickup confirmed, shop paid", (key, n) => kedai.confirm(key, SHOP_ID, n))),
    cancel: () => run("cancelling", () => settle("Cancelled, money returned", (key, n) => kedai.cancel(key, SHOP_ID, n))),
    refund: () => run("refunding", () => settle("Refunded", (key, n) => kedai.refund(key, SHOP_ID, n))),

    topUp: () =>
      run("wallet", async () => {
        if (!wallet) return;
        await prepareWallet(wallet, STARTING_USDC);
        await refreshBalance();
      }),

    dismissError: () => set({ error: null }),

    finish: () => {
      keep(null);
      set({ order: null, error: null });
    },

    refreshShop: async () => {
      const [shop, menu] = await Promise.all([kedai.getShop(SHOP_ID), kedai.getMenu(SHOP_ID)]);
      set({ shop, menu });
    },

    refreshOrder: async () => {
      const { ticket, order } = get();
      if (!ticket || !wallet || (order && isFinal(order.status))) return;
      if (ticket.number !== null) {
        const latest = await kedai.getOrder(SHOP_ID, ticket.number);
        set({ order: latest });
        if (isFinal(latest.status)) await refreshBalance();
        return;
      }
      const found = await findOrder(wallet.address, ticket);
      if (found) {
        keep({ ...ticket, number: found.number });
        set({ order: found });
      } else if (Date.now() / 1000 - ticket.sentAt > 120) {
        // The payment can no longer land, so nothing was charged.
        keep(null);
      }
    },
  };
});

/** Finds a payment whose reply never arrived. Null means it is not on chain. */
async function findOrder(buyer: string, ticket: Ticket): Promise<Order | null> {
  const orders = await kedai.recentOrders(SHOP_ID);
  // Two minutes of slack for a computer whose clock runs ahead.
  return orders.find((o) => o.buyer === buyer && Number(o.placed_at) > ticket.sentAt - 120 && !isFinal(o.status)) ?? null;
}
