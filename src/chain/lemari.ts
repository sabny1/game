// Typed access to the Lemari contract: clothes for the character in the game only.
import { createCalls } from "./calls.ts";
import { type Payer, signerOf } from "./signer.ts";

/** A product of a clothes shop in one colour. It comes in every size. */
export interface Piece {
  shop: number;
  product: number;
  colour: number;
}

export function createLemari(contractId: string, specBase64: string[]) {
  const { read, write } = createCalls(contractId, specBase64);
  return {
    contractId,
    /** One for every product of the shop. Zero is not sold for the game. */
    prices: (shop: number) => read<bigint[]>("prices", { shop_id: shop }),
    piecesOf: (owner: string) => read<Piece[]>("pieces_of", { owner }),
    setPrice: (owner: Payer, shop: number, product: number, price: bigint) => write(owner, "set_price", { shop_id: shop, product, price }),
    buy: (buyer: Payer, { shop, product, colour }: Piece, maxPrice: bigint) =>
      write(buyer, "buy", { buyer: signerOf(buyer).address, shop_id: shop, product, colour, max_price: maxPrice }),
  };
}
export type Lemari = ReturnType<typeof createLemari>;
