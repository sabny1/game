// Typed access to the Akte contract: the deed of every house in town, as an NFT.
import { createCalls } from "./calls.ts";
import { type Payer, signerOf } from "./signer.ts";

export interface Deed {
  owner: string;
  /** The owner's name in town, as a number: src/online/names.ts. NO_NAME after it was given away. */
  name: number;
}
export const NO_NAME = 0xffffffff;
/** What stands on a deed. */
export interface Plan {
  title: string;
  land: number;
  built: number;
  floors: number;
}

export function createAkte(contractId: string, specBase64: string[]) {
  const { read, write } = createCalls(contractId, specBase64);
  return {
    contractId,
    deeds: async () => new Map(await read<Iterable<[number, Deed]>>("deeds")),
    tokenUri: (house: number) => read<string>("token_uri", { token_id: house }),
    setPlans: (admin: Payer, plans: Map<number, Plan>) => write(admin, "set_plans", { plans: [...plans].sort(([a], [b]) => a - b) }),
    setName: (owner: Payer, house: number, name: number) => write(owner, "set_name", { token_id: house, name }),
    give: (owner: Payer, house: number, to: string) => write(owner, "transfer", { from: signerOf(owner).address, to, token_id: house }),
  };
}
export type Akte = ReturnType<typeof createAkte>;
