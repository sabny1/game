// Typed access to the Bpkb contract: the paper of every motorbike and car that was sold, as an NFT.
import { createCalls } from "./calls.ts";
import { type Payer, signerOf } from "./signer.ts";

/** What stands on a paper. */
export interface Model {
  title: string;
  car: boolean;
  power: number;
  top: number;
}

export function createBpkb(contractId: string, specBase64: string[]) {
  const { read, write } = createCalls(contractId, specBase64);
  return {
    contractId,
    /** The number of each paper, and which vehicle it is for. */
    vehicles: async (owner: string) => new Map(await read<Iterable<[number, number]>>("vehicles", { owner })),
    ownerOf: (paper: number) => read<string>("owner_of", { token_id: paper }),
    tokenUri: (paper: number) => read<string>("token_uri", { token_id: paper }),
    setModels: (admin: Payer, models: Map<number, Model>) => write(admin, "set_models", { models: [...models].sort(([a], [b]) => a - b) }),
    give: (owner: Payer, paper: number, to: string) => write(owner, "transfer", { from: signerOf(owner).address, to, token_id: paper }),
  };
}
export type Bpkb = ReturnType<typeof createBpkb>;
