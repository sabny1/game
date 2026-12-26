// Typed access to the Memori contract: a player's saved game, as an NFT in their wallet.
import { createCalls } from "./calls.ts";
import { type Payer, signerOf } from "./signer.ts";
import { KIND, type Kind, type Size } from "./toko.ts";

export const MAN = 0;
export const WOMAN = 1;
/** The contract's own limits. */
export const MAX_CLOTHES = 24;
export const MAX_SIZE_NAME = 12;

/** One thing to wear, bought in the clothes shop. */
export interface Clothing {
  kind: Kind;
  rgb: number;
  size: Size;
}
export interface Memory {
  character: typeof MAN | typeof WOMAN;
  clothes: Clothing[];
  /** Which of `clothes` they have on. */
  worn: number[];
  /** One bit each, see src/memory/places.ts. */
  places: number;
  missions: number;
}

const isCount = (value: unknown, most = 0xffffffff): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= most;
const isKind = (value: unknown): value is Kind => Object.values(KIND).includes(value as Kind);

export function parseClothing(data: unknown): Clothing | null {
  const { kind, rgb, size } = (data ?? {}) as Partial<Clothing>;
  if (!isKind(kind) || !isCount(rgb, 0xffffff) || typeof size?.name !== "string" || !size.name || size.name.length > MAX_SIZE_NAME) return null;
  if (!isCount(size.around, 400) || !isCount(size.length, 400) || !size.around || !size.length) return null;
  return { kind, rgb, size: { name: size.name, around: size.around, length: size.length } };
}

/** Accepts only what this version can use. A memory it cannot read counts as none. */
export function parseMemory(data: unknown): Memory | null {
  const { character, clothes, worn, places, missions } = (data ?? {}) as Partial<Memory>;
  if ((character !== MAN && character !== WOMAN) || !Array.isArray(clothes) || !Array.isArray(worn) || !isCount(places) || !isCount(missions)) return null;
  const good = clothes.map(parseClothing);
  if (good.length > MAX_CLOTHES || good.includes(null)) return null;
  return { character, clothes: good as Clothing[], worn: worn.filter((index) => isCount(index, good.length - 1)), places, missions };
}

/** The contract keeps a garment flat. */
interface Garment {
  kind: Kind;
  rgb: number;
  size: string;
  around: number;
  length: number;
}

export function createMemori(contractId: string, specBase64: string[]) {
  const { read, write } = createCalls(contractId, specBase64);
  return {
    contractId,
    memoryOf: async (address: string): Promise<Memory | null> => {
      const found = await read<(Omit<Memory, "clothes"> & { clothes: Garment[] }) | null | undefined>("memory_of", { owner: address });
      return found ? parseMemory({ ...found, clothes: found.clothes.map(({ kind, rgb, size, around, length }) => ({ kind, rgb, size: { name: size, around, length } })) }) : null;
    },
    tokenOf: async (address: string) => (await read<number | null | undefined>("token_of", { owner: address })) ?? null,
    ownerOf: (token: number) => read<string>("owner_of", { token_id: token }),
    tokenUri: (token: number) => read<string>("token_uri", { token_id: token }),
    save: (owner: Payer, { clothes, ...memory }: Memory) =>
      write<number>(owner, "save", {
        owner: signerOf(owner).address,
        memory: { ...memory, clothes: clothes.map(({ kind, rgb, size: { name, around, length } }): Garment => ({ kind, rgb, size: name, around, length })) },
      }),
    forget: (owner: Payer) => write(owner, "forget", { owner: signerOf(owner).address }),
    transfer: (from: Payer, to: string, token: number) => write(from, "transfer", { from: signerOf(from).address, to, token_id: token }),
  };
}
export type Memori = ReturnType<typeof createMemori>;
