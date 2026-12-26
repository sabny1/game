// The buyer's side of the clothes shop. Clothes for the game only are paid and worn at
// once; real ones go through the bag, an address slip and a parcel on the way.
import { create } from "zustand";
import { approve, Cancelled, useAccount } from "../account/account.ts";
import { describeError, type Receipt } from "../chain/calls.ts";
import { formatUsdc } from "../chain/money.ts";
import type { Piece } from "../chain/lemari.ts";
import { MAX_CLOTHES } from "../chain/memori.ts";
import type { Signer } from "../chain/signer.ts";
import { type Address, hashSlip, sameBytes, sealSlip, slipContext } from "../chain/slip.ts";
import { type ClothesShop, isDone, MAX_LINES, MAX_QTY, type Parcel, type ParcelLine, PARCEL, type Product, stockOf, type Variant } from "../chain/toko.ts";
import { usdcBalance } from "../chain/wallet.ts";
import { lemari, lemariDeployment } from "../config/lemari.ts";
import { toko, tokoDeployment } from "../config/toko.ts";
import { accountSlot, useShop } from "./store.ts";
import { bestSize } from "./fit.ts";
import { type Garment, sameLook, useWardrobe } from "./wardrobe.ts";

const parameter = new URLSearchParams(globalThis.location?.search ?? "").get("toko");
/** Whose clothes hang in the shop: the demo seller's, or those of a seller's link. */
export const TOKO_ID = parameter && /^\d{1,9}$/.test(parameter) ? Number(parameter) : tokoDeployment.shopId;
export const isDemoToko = TOKO_ID === tokoDeployment.shopId;

/** Kept in the browser. The slip is sealed: the address itself is never stored. */
export interface ParcelTicket {
  slip: string;
  /** Unknown while the payment is on its way. */
  number: number | null;
  /** Seconds since 1970, by this computer's clock. */
  sentAt: number;
  receipts: { label: string; hash: string }[];
}
const ticketsSlot = () => accountSlot(`mampir.parcels.${tokoDeployment.contractId}.${TOKO_ID}`);

/** Accepts only what this version can show, filling in what is optional. */
export function parseTickets(data: unknown): ParcelTicket[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((entry: Partial<ParcelTicket> | null) => {
    if (typeof entry?.slip !== "string" || typeof entry.sentAt !== "number") return [];
    const { slip, sentAt, number, receipts } = entry;
    return [{ slip, sentAt, number: typeof number === "number" ? number : null, receipts: Array.isArray(receipts) ? receipts.filter((r) => typeof r?.hash === "string") : [] }];
  });
}
function readTickets(): ParcelTicket[] {
  try {
    return parseTickets(JSON.parse(localStorage.getItem(ticketsSlot()) ?? "null"));
  } catch {
    return [];
  }
}

export type TokoBusy = null | "dressing" | "paying" | "receiving" | "cancelling" | "refunding" | "disputing";

interface TokoState {
  shop: ClothesShop | null;
  products: Product[];
  /** What each product costs for the game only. Zero, or nothing, is not sold that way. */
  gamePrices: bigint[];
  /** Bought for the game only, says the contract. */
  pieces: Piece[];
  bag: ParcelLine[];
  tickets: ParcelTicket[];
  /** What the contract says about them, by order number. */
  parcels: Record<number, Parcel>;
  busy: TokoBusy;
  error: string | null;

  refresh(): Promise<void>;
  refreshParcels(): Promise<void>;
  /** Fetches what they own, and hangs up what their saved game has missed. */
  refreshPieces(): Promise<void>;
  /** Pays for one colour of a product and puts it on, in the size that was tried. */
  buyForGame(variant: Variant): Promise<boolean>;
  setBag(variant: Variant, qty: number): void;
  pay(address: Address): Promise<boolean>;
  receive(number: number): Promise<void>;
  cancel(number: number): Promise<void>;
  refund(number: number): Promise<void>;
  dispute(number: number): Promise<void>;
  /** Puts a finished parcel out of sight. */
  forget(ticket: ParcelTicket): void;
  dismissError(): void;
}

const same = (a: Variant, b: Variant) => a.product === b.product && a.colour === b.colour && a.size === b.size;
export const inBag = (bag: readonly ParcelLine[], variant: Variant) => bag.find((line) => same(line, variant))?.qty ?? 0;
export const bagTotal = (bag: readonly ParcelLine[], products: readonly Product[]) =>
  bag.reduce((sum, { product, qty }) => sum + (products[product]?.price ?? 0n) * BigInt(qty), 0n);

/** The bag with `qty` of one variant, within what the contract and the stock allow. */
export function withLine(bag: readonly ParcelLine[], products: readonly Product[], variant: Variant, qty: number): ParcelLine[] {
  const product = products[variant.product];
  const most = Math.max(0, Math.min(qty, MAX_QTY, product ? stockOf(product, variant) : 0));
  const { product: p, colour, size } = variant;
  if (most === 0) return bag.filter((line) => !same(line, variant));
  if (inBag(bag, variant) > 0) return bag.map((line) => (same(line, variant) ? { ...line, qty: most } : line));
  return bag.length < MAX_LINES ? [...bag, { product: p, colour, size, qty: most }] : [...bag];
}

/** What a line of an order is once it is worn. */
const garmentsOf = (lines: readonly ParcelLine[], products: readonly Product[]): Garment[] =>
  lines.flatMap(({ product, colour, size }) => {
    const { kind, colours, sizes } = products[product] ?? {};
    const [tint, cut] = [colours?.[colour], sizes?.[size]];
    return kind !== undefined && tint && cut ? { kind, rgb: tint.rgb, size: cut } : [];
  });
/** One colour of a product of this shop, as the game knows it. */
const lookOf = ({ kind, colours }: Product, colour: number) => ({ kind, rgb: colours[colour]?.rgb ?? -1 });
const boughtForGame = (pieces: readonly Piece[], products: readonly Product[], garment: Garment) =>
  pieces.some(({ shop, product, colour }) => shop === TOKO_ID && products[product] && sameLook(lookOf(products[product], colour), garment));
/** Whether they may wear this colour already, bought for the game or as a real one. */
export const isYours = (product: Product, { product: index, colour }: Variant, pieces: readonly Piece[], owned: readonly Garment[]) =>
  pieces.some((piece) => piece.shop === TOKO_ID && piece.product === index && piece.colour === colour) || owned.some((garment) => sameLook(garment, lookOf(product, colour)));
/** A contract that sells the racks of another Toko has nothing for these. */
const sellsForGame = lemariDeployment.tokoId === tokoDeployment.contractId;

const cameBack = ({ status }: Parcel) => status === PARCEL.Returned || status === PARCEL.Refunded;

export const useToko = create<TokoState>((set, get) => {
  async function run(busy: Exclude<TokoBusy, null>, action: () => Promise<void>): Promise<boolean> {
    if (get().busy) return false;
    set({ busy, error: null });
    try {
      await action();
      return true;
    } catch (error) {
      if (!(error instanceof Cancelled)) set({ error: describeError(error) });
      return false;
    } finally {
      set({ busy: null });
    }
  }

  function keep(tickets: ParcelTicket[]) {
    localStorage.setItem(ticketsSlot(), JSON.stringify(tickets));
    set({ tickets });
  }
  /** Changes one ticket, wherever it stands by now. */
  const change = (slip: string, by: (ticket: ParcelTicket) => ParcelTicket | null) =>
    keep(get().tickets.flatMap((ticket) => (ticket.slip === slip ? (by(ticket) ?? []) : ticket)));

  const wallet = () => {
    const { signer } = useAccount.getState();
    if (!signer) throw new Error("Your wallet is not ready yet. Try again in a moment.");
    return signer;
  };
  /** Both shops are paid from the same wallet. */
  const refreshBalance = async () => {
    const { address } = useAccount.getState();
    if (address) useShop.setState({ balance: await usdcBalance(address) });
  };

  const settle = (busy: Exclude<TokoBusy, null>, label: string, number: number, call: (key: Signer) => Promise<Receipt<void>>) =>
    run(busy, async () => {
      const { hash } = await call(wallet());
      const ticket = get().tickets.find((t) => t.number === number);
      if (ticket) change(ticket.slip, (t) => ({ ...t, receipts: [...t.receipts, { label, hash }] }));
      await Promise.all([get().refreshParcels(), refreshBalance()]);
    }).then(() => {});

  return {
    shop: null,
    products: [],
    gamePrices: [],
    pieces: [],
    bag: [],
    tickets: readTickets(),
    parcels: {},
    busy: null,
    error: null,

    refresh: async () => {
      const [shop, products, gamePrices] = await Promise.all([
        toko.getShop(TOKO_ID),
        toko.getProducts(TOKO_ID),
        // The real clothes are still for sale when this one does not answer.
        sellsForGame ? lemari.prices(TOKO_ID).catch(() => get().gamePrices) : [],
      ]);
      // The same racks again are no news, and the game would hang everything up anew.
      const text = (value: unknown) => JSON.stringify(value, (_, v) => (typeof v === "bigint" ? String(v) : v));
      const now = get();
      set({ shop: text(shop) === text(now.shop) ? now.shop : shop, products: text(products) === text(now.products) ? now.products : products, gamePrices: text(gamePrices) === text(now.gamePrices) ? now.gamePrices : gamePrices });
    },

    refreshParcels: async () => {
      const waiting = get().tickets.filter(({ number }) => number === null || !get().parcels[number] || !isDone(get().parcels[number]!.status));
      if (waiting.length === 0) return;
      const found = await Promise.all(waiting.filter((t) => t.number !== null).map((t) => toko.getOrder(TOKO_ID, t.number!)));
      for (const parcel of found) {
        const before = get().parcels[parcel.number];
        if (before && !cameBack(before) && cameBack(parcel)) {
          const { pieces, products } = get();
          // The money came back, but what was bought for the game stays.
          useWardrobe.getState().disown(garmentsOf(parcel.lines, products).filter((garment) => !boughtForGame(pieces, products, garment)));
        }
      }
      set({ parcels: { ...get().parcels, ...Object.fromEntries(found.map((parcel) => [parcel.number, parcel])) } });
      for (const ticket of waiting.filter((t) => t.number === null)) {
        // Being paid at this moment: the answer is still to come.
        if (get().busy === "paying") continue;
        const parcel = await findParcel(ticket.slip);
        if (parcel) {
          change(ticket.slip, (t) => ({ ...t, number: parcel.number }));
          set({ parcels: { ...get().parcels, [parcel.number]: parcel } });
        } else if (Date.now() / 1000 - ticket.sentAt > 120) {
          // The payment can no longer land, so nothing was charged.
          change(ticket.slip, () => null);
        }
      }
    },

    refreshPieces: async () => {
      const { address } = useAccount.getState();
      if (!address || !sellsForGame) return;
      const pieces = await lemari.piecesOf(address);
      if (pieces.length > 0 && get().products.length === 0) await get().refresh();
      if (useAccount.getState().address !== address) return;
      set({ pieces });
      const { products } = get();
      const { owned, own, body } = useWardrobe.getState();
      const missed = pieces.flatMap(({ shop, product: index, colour }) => {
        const product = shop === TOKO_ID ? products[index] : undefined;
        if (!product || owned.some((garment) => sameLook(garment, lookOf(product, colour)))) return [];
        return garmentsOf([{ product: index, colour, size: Math.max(0, bestSize(product, body)), qty: 1 }], products);
      });
      own(missed.slice(0, Math.max(0, MAX_CLOTHES - owned.length)));
    },

    buyForGame: (variant) =>
      run("dressing", async () => {
        const { products, gamePrices } = get();
        const { product, colour } = variant;
        const price = gamePrices[product];
        const [garment] = garmentsOf([{ ...variant, qty: 1 }], products);
        if (!price || !garment) throw new Error("This one is not sold for the game.");
        const key = wallet();
        await approve(`pay ${formatUsdc(price)} USDC`);
        const piece: Piece = { shop: TOKO_ID, product, colour };
        try {
          await lemari.buy(key, piece, price);
        } catch (error) {
          // Look on chain before giving up: a lost reply is not a failed payment.
          const pieces = await lemari.piecesOf(key.address).catch(() => []);
          if (!pieces.some((p) => p.shop === TOKO_ID && p.product === product && p.colour === colour)) throw error;
        }
        set({ pieces: [...get().pieces, piece] });
        useWardrobe.getState().wear(garment);
        await refreshBalance().catch(() => {});
      }),

    setBag: (variant, qty) => set({ bag: withLine(get().bag, get().products, variant, qty), error: null }),

    pay: (address) =>
      run("paying", async () => {
        const { shop, bag, products } = get();
        if (!shop || bag.length === 0) throw new Error("The bag is empty.");
        const key = wallet();
        await approve(`pay ${formatUsdc(bagTotal(bag, products))} USDC`);
        const slip = await sealSlip(address, shop.seal, slipContext(tokoDeployment.contractId, TOKO_ID));
        const sent: ParcelTicket = { slip, number: null, sentAt: Math.floor(Date.now() / 1000), receipts: [] };
        // Saved first: if the tab closes mid-payment, the slip survives.
        keep([sent, ...get().tickets]);
        try {
          const { hash, value: number } = await toko.place(key, TOKO_ID, bag, bagTotal(bag, products), await hashSlip(slip));
          change(slip, (t) => ({ ...t, number, receipts: [{ label: "Paid into escrow", hash }] }));
        } catch (error) {
          // Look on chain before giving up: a lost reply is not a failed payment.
          const parcel = await findParcel(slip).catch(() => undefined);
          // Undefined means we could not look, so keep the slip and check later.
          if (!parcel) {
            if (parcel === null) change(slip, () => null);
            throw error;
          }
          change(slip, (t) => ({ ...t, number: parcel.number }));
        }
        useWardrobe.getState().own(garmentsOf(bag, products));
        set({ bag: [] });
        await Promise.allSettled([get().refreshParcels(), refreshBalance(), get().refresh()]);
      }),

    receive: (number) => settle("receiving", "Received, shop paid", number, (key) => toko.receive(key, TOKO_ID, number)),
    cancel: (number) => settle("cancelling", "Cancelled, money returned", number, (key) => toko.cancel(key, TOKO_ID, number)),
    refund: (number) => settle("refunding", "Refunded", number, (key) => toko.refund(key, TOKO_ID, number)),
    dispute: (number) => settle("disputing", "Payout stopped", number, (key) => toko.dispute(key, TOKO_ID, number)),
    forget: ({ slip }) => change(slip, () => null),
    dismissError: () => set({ error: null }),
  };
});

// Another account has other parcels.
useAccount.subscribe((now, before) => {
  if (now.address !== before.address) useToko.setState({ tickets: readTickets(), parcels: {}, pieces: [] });
});

/** The order that carries this slip's fingerprint. Null means it is not on chain. */
async function findParcel(slip: string): Promise<Parcel | null> {
  const [orders, print] = await Promise.all([toko.recentOrders(TOKO_ID), hashSlip(slip)]);
  return orders.find(({ slip_hash }) => sameBytes(slip_hash, print)) ?? null;
}
