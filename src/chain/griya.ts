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

/** Rides and deals of today. */
export interface Work {
  last: bigint;
  day: bigint;
  rides: number;
  deals: number;
}
/** Coins of two players that the contract holds until the referee says how it ended. */
export interface Deal {
  from: string;
  with: string;
  stake: bigint;
  race: boolean;
  on: boolean;
  since: bigint;
}
export interface Verdict {
  deal: bigint;
  /** Null: everything goes back. */
  to: string | null;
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
    partsOf: (player: string) => read<bigint>("parts_of", { player }).then(Number),
    rewards: () => read<bigint[]>("rewards"),
    join: (payer: Payer) => write<bigint>(payer, "join", of(payer)),
    /** The rest of the first coins, for whoever joined when they were fewer. */
    topUp: (payer: Payer) => write<bigint>(payer, "top_up", of(payer)),
    isFull: (player: string) => read<boolean>("is_full", { player }),
    claimMission: (payer: Payer, mission: number) => write<bigint>(payer, "claim_mission", { ...of(payer), mission }),
    claimRace: (payer: Payer, { race, prize, signature }: Prize) => write<bigint>(payer, "claim_race", { ...of(payer), race, prize, signature }),
    buy: (payer: Payer, house: number, maxPrice: bigint, name: number) => write<bigint>(payer, "buy", { ...of(payer), house, max_price: maxPrice, name }),
    buyPart: (payer: Payer, part: number, maxPrice: bigint) => write<bigint>(payer, "buy_part", { ...of(payer), part, max_price: maxPrice }),
    /** A little for each passenger of the town, seldom. */
    claimRide: (payer: Payer) => write<bigint>(payer, "claim_ride", of(payer)),
    work: (player: string) => read<Work>("work", { player }),
    deal: async (deal: bigint) => (await read<Deal | undefined>("deal", { deal })) ?? null,
    /** Coins put aside for a race against `other`, or as the fare for a ride with them. */
    openDeal: (payer: Payer, other: string, deal: bigint, stake: bigint, race: boolean) => write<bigint>(payer, "open_deal", { from: signerOf(payer).address, with: other, deal, stake, race }),
    acceptDeal: (payer: Payer, deal: bigint, stake: bigint) => write<bigint>(payer, "accept_deal", { ...of(payer), deal, stake }),
    /** Whoever brings the signature pays for the transaction; it says itself who gets the coins. */
    settleDeal: (payer: Payer, { deal, to, signature }: Verdict) => write(payer, "settle_deal", { deal, to: to ?? undefined, signature }),
    cancelDeal: (payer: Payer, deal: bigint) => write(payer, "cancel_deal", { ...of(payer), deal }),
    setAkte: (admin: Payer, akte: string) => write(admin, "set_akte", { akte }),
    setPrices: (admin: Payer, prices: Map<number, bigint>) => write(admin, "set_prices", { prices: [...prices].sort(([a], [b]) => a - b) }),
    setParts: (admin: Payer, prices: Map<number, bigint>) => write(admin, "set_parts", { prices: [...prices].sort(([a], [b]) => a - b) }),
    upgrade: (admin: Payer, wasm: Uint8Array) => write(admin, "upgrade", { wasm }),
    setBpkb: (admin: Payer, bpkb: string) => write(admin, "set_bpkb", { bpkb }),
    grantHouse: (admin: Payer, to: string, house: number, name: number) => write(admin, "grant_house", { to, house, name }),
    grantVehicles: (admin: Payer, to: string, vehicles: number[]) => write(admin, "grant_vehicles", { to, vehicles }),
    setDeveloper: (admin: Payer, player: string, works: boolean) => write(admin, "set_developer", { player, works }),
    setRewards: (admin: Payer, rewards: bigint[]) => write(admin, "set_rewards", { rewards }),
  };
}
export type Griya = ReturnType<typeof createGriya>;
