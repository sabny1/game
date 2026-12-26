// Typed access to the Kedai contract. Used by the game, the merchant page and
// the Node scripts, so all of them exercise the same code.
import { type Payer, signerOf } from "./signer.ts";
import { createCalls } from "./calls.ts";

export const STATUS = {
  Placed: 0,
  Accepted: 1,
  Ready: 2,
  Completed: 3,
  Rejected: 4,
  Refunded: 5,
  NoShow: 6,
} as const;
export type Status = (typeof STATUS)[keyof typeof STATUS];

export const isFinal = (status: Status) => status >= STATUS.Completed;

export interface Shop {
  owner: string;
  name: string;
  open: boolean;
  item_count: number;
  order_count: number;
}

export interface MenuItem {
  name: string;
  price: bigint;
  stock: number;
}

export interface OrderLine {
  item: number;
  qty: number;
}

export interface Order {
  shop: number;
  number: number;
  buyer: string;
  lines: OrderLine[];
  total: bigint;
  status: Status;
  placed_at: bigint;
  deadline: bigint;
}

export type Kedai = ReturnType<typeof createKedai>;

export function createKedai(contractId: string, specBase64: string[]) {
  const { read, write } = createCalls(contractId, specBase64);

  return {
    contractId,
    getShop: (shop: number) => read<Shop>("get_shop", { shop_id: shop }),
    getMenu: (shop: number) => read<MenuItem[]>("get_menu", { shop_id: shop }),
    getOrder: (shop: number, number: number) =>
      read<Order>("get_order", { shop_id: shop, number }),
    recentOrders: (shop: number, limit = 20) =>
      read<Order[]>("recent_orders", { shop_id: shop, limit }),

    openShop: (owner: Payer, name: string) =>
      write<number>(owner, "open_shop", { owner: signerOf(owner).address, name }),
    setOpen: (owner: Payer, shop: number, open: boolean) =>
      write(owner, "set_open", { shop_id: shop, open }),
    addItem: (owner: Payer, shop: number, item: MenuItem) =>
      write<number>(owner, "add_item", { shop_id: shop, ...item }),
    setItem: (owner: Payer, shop: number, index: number, price: bigint, stock: number) =>
      write(owner, "set_item", { shop_id: shop, index, price, stock }),

    place: (
      buyer: Payer,
      shop: number,
      lines: OrderLine[],
      maxTotal: bigint,
      codeHash: Uint8Array,
    ) =>
      write<number>(buyer, "place", {
        buyer: signerOf(buyer).address,
        shop_id: shop,
        lines,
        max_total: maxTotal,
        code_hash: codeHash,
      }),
    confirm: (buyer: Payer, shop: number, number: number) =>
      write(buyer, "confirm", { shop_id: shop, number }),
    cancel: (buyer: Payer, shop: number, number: number) =>
      write(buyer, "cancel", { shop_id: shop, number }),
    refund: (anyone: Payer, shop: number, number: number) =>
      write(anyone, "refund", { shop_id: shop, number }),

    accept: (owner: Payer, shop: number, number: number) =>
      write(owner, "accept", { shop_id: shop, number }),
    ready: (owner: Payer, shop: number, number: number) =>
      write(owner, "ready", { shop_id: shop, number }),
    reject: (owner: Payer, shop: number, number: number) =>
      write(owner, "reject", { shop_id: shop, number }),
    complete: (owner: Payer, shop: number, number: number, code: Uint8Array) =>
      write(owner, "complete", { shop_id: shop, number, code }),
    claimNoShow: (owner: Payer, shop: number, number: number) =>
      write(owner, "claim_no_show", { shop_id: shop, number }),
  };
}
