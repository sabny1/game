// Typed access to the Griya contract: the game's own coins, and the office that sells houses.
import { createCalls } from "./calls.ts";
import { type Payer, signerOf } from "./signer.ts";

export interface Purse {
  coins: bigint;
  missions: number;
  race: bigint;
  day: bigint;
  races: number;
}
/** What the game server signs for whoever finished a race. */
export interface Prize {
  race: bigint;
  prize: bigint;
  signature: Uint8Array;
}

export function createGriya(contractId: string, specBase64: string[]) {
  const { read, write } = createCalls(contractId, specBase64);
  const of = (payer: Payer) => ({ player: signerOf(payer).address });
  return {
    contractId,
    /** Nothing for a wallet that has not joined. */
    player: async (player: string) => (await read<Purse | undefined>("player", { player })) ?? null,
    prices: async () => new Map(await read<Iterable<[number, bigint]>>("prices")),
    /** Whoever works on the game: houses cost them nothing. */
    isDeveloper: (player: string) => read<boolean>("is_developer", { player }),
    parts: async () => new Map(await read<Iterable<[number, bigint]>>("parts")),
    /** One bit for each part this player bought. */
    partsOf: (player: string) => read<number>("parts_of", { player }),
    rewards: () => read<bigint[]>("rewards"),
    join: (payer: Payer) => write<bigint>(payer, "join", of(payer)),
    claimMission: (payer: Payer, mission: number) => write<bigint>(payer, "claim_mission", { ...of(payer), mission }),
    claimRace: (payer: Payer, { race, prize, signature }: Prize) => write<bigint>(payer, "claim_race", { ...of(payer), race, prize, signature }),
    buy: (payer: Payer, house: number, maxPrice: bigint, name: number) => write<bigint>(payer, "buy", { ...of(payer), house, max_price: maxPrice, name }),
    buyPart: (payer: Payer, part: number, maxPrice: bigint) => write<bigint>(payer, "buy_part", { ...of(payer), part, max_price: maxPrice }),
    setAkte: (admin: Payer, akte: string) => write(admin, "set_akte", { akte }),
    setPrices: (admin: Payer, prices: Map<number, bigint>) => write(admin, "set_prices", { prices: [...prices].sort(([a], [b]) => a - b) }),
    setParts: (admin: Payer, prices: Map<number, bigint>) => write(admin, "set_parts", { prices: [...prices].sort(([a], [b]) => a - b) }),
    setDeveloper: (admin: Payer, player: string, works: boolean) => write(admin, "set_developer", { player, works }),
    setRewards: (admin: Payer, rewards: bigint[]) => write(admin, "set_rewards", { rewards }),
  };
}
export type Griya = ReturnType<typeof createGriya>;
