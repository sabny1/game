// Typed access to the Toko contract: clothes that are sent to an address.
import { type Payer, signerOf } from "./signer.ts";
import { createCalls } from "./calls.ts";

export const KIND = { Tee: 0, Shirt: 1, Sweater: 2, Trousers: 3 } as const;
export type Kind = (typeof KIND)[keyof typeof KIND];

export const PARCEL = {
  Placed: 0,
  Packed: 1,
  Shipped: 2,
  Disputed: 3,
  Received: 4,
  Returned: 5,
  Refunded: 6,
  Settled: 7,
} as const;
export type ParcelStatus = (typeof PARCEL)[keyof typeof PARCEL];

export const isDone = (status: ParcelStatus) => status >= PARCEL.Received;

/** The contract's own limits. */
export const MAX_LINES = 8;
export const MAX_QTY = 10;

export interface ClothesShop {
  owner: string;
  name: string;
  open: boolean;
  /** Public key that address slips are sealed with. */
  seal: Uint8Array;
  product_count: number;
  order_count: number;
}

/** One row of the size chart, in centimetres around and from top to hem. */
export interface Size {
  name: string;
  around: number;
  length: number;
}

export interface Product {
  name: string;
  kind: Kind;
  price: bigint;
  colours: { name: string; rgb: number }[];
  sizes: Size[];
  /** Every size of the first colour, then of the second, and so on. */
  stock: number[];
}

/** One colour in one size of a product. */
export interface Variant {
  product: number;
  colour: number;
  size: number;
}
export interface ParcelLine extends Variant {
  qty: number;
}

export interface Parcel {
  shop: number;
  number: number;
  buyer: string;
  lines: ParcelLine[];
  total: bigint;
  status: ParcelStatus;
  slip_hash: Uint8Array;
  tracking: string;
  placed_at: bigint;
  deadline: bigint;
}

export const stockOf = (product: Product, { colour, size }: Omit<Variant, "product">) =>
  product.stock[colour * product.sizes.length + size] ?? 0;

export type Toko = ReturnType<typeof createToko>;

export function createToko(contractId: string, specBase64: string[]) {
  const { read, write } = createCalls(contractId, specBase64);
  const order = (signer: Payer, method: string, shop: number, number: number) =>
    write(signer, method, { shop_id: shop, number });

  return {
    contractId,
    getShop: (shop: number) => read<ClothesShop>("get_shop", { shop_id: shop }),
    getProducts: (shop: number) => read<Product[]>("get_products", { shop_id: shop }),
    getOrder: (shop: number, number: number) => read<Parcel>("get_order", { shop_id: shop, number }),
    recentOrders: (shop: number, limit = 20) => read<Parcel[]>("recent_orders", { shop_id: shop, limit }),

    openShop: (owner: Payer, name: string, seal: Uint8Array) =>
      write<number>(owner, "open_shop", { owner: signerOf(owner).address, name, seal }),
    setOpen: (owner: Payer, shop: number, open: boolean) => write(owner, "set_open", { shop_id: shop, open }),
    setSeal: (owner: Payer, shop: number, seal: Uint8Array) => write(owner, "set_seal", { shop_id: shop, seal }),
    addProduct: (owner: Payer, shop: number, product: Product) =>
      write<number>(owner, "add_product", { shop_id: shop, product }),
    setProduct: (owner: Payer, shop: number, index: number, price: bigint, stock: number[]) =>
      write(owner, "set_product", { shop_id: shop, index, price, stock }),

    place: (buyer: Payer, shop: number, lines: ParcelLine[], maxTotal: bigint, slipHash: Uint8Array) =>
      write<number>(buyer, "place", {
        buyer: signerOf(buyer).address,
        shop_id: shop,
        lines,
        max_total: maxTotal,
        slip_hash: slipHash,
      }),
    cancel: (buyer: Payer, shop: number, number: number) => order(buyer, "cancel", shop, number),
    refund: (anyone: Payer, shop: number, number: number) => order(anyone, "refund", shop, number),
    receive: (buyer: Payer, shop: number, number: number) => order(buyer, "receive", shop, number),
    dispute: (buyer: Payer, shop: number, number: number) => order(buyer, "dispute", shop, number),

    pack: (owner: Payer, shop: number, number: number) => order(owner, "pack", shop, number),
    ship: (owner: Payer, shop: number, number: number, tracking: string) =>
      write(owner, "ship", { shop_id: shop, number, tracking }),
    giveBack: (owner: Payer, shop: number, number: number) => order(owner, "give_back", shop, number),
    settle: (owner: Payer, shop: number, number: number) => order(owner, "settle", shop, number),
  };
}
