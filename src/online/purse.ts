// The player's coins and houses as the contracts on Stellar testnet have them, and every step
// that changes them. Nothing here is guessed: after each step the chain is asked again.
import { create } from "zustand";
import { approve, Cancelled, useAccount } from "../account/account.ts";
import type { Deed } from "../chain/akte.ts";
import { ContractError, describeError } from "../chain/calls.ts";
import type { Purse } from "../chain/griya.ts";
import { prepareWallet } from "../chain/wallet.ts";
import { akte, bpkb, griya, griyaDeployment } from "../config/griya.ts";
import { paysFor } from "../game/paying.ts";
import { isDeveloper, usePerks } from "../game/perks.ts";
import { bikeSpec, carSpec, changeTuning, fitPart, type Part, parseTuning, useTuning, withPart } from "../game/car-parts.ts";
import { recount, saleOf, takeOut, useFleet } from "../game/fleet.ts";
import type { Spot } from "../game/left.ts";
import type { VehicleId } from "../game/vehicles.ts";
import { live } from "../game/world.ts";
import { useMemory } from "../memory/memory.ts";
import { accountSlot, useShop } from "../shop/store.ts";
import type { Home } from "./homes.ts";
import { myName } from "./names.ts";
import type { PrizeWords, VerdictWords } from "./protocol.ts";
import { coins, EXTRA_COINS, REWARDS, RIDE_PAY, START_COINS } from "./rewards.ts";

export interface Stake {
  deal: string;
  /** Whole coins of each. */
  coins: number;
  name: string;
  /** Address of the other one. */
  who: string;
  first: boolean;
}
export interface Kept {
  deal: string;
  coins: number;
  /** Milliseconds since 1970. */
  since: number;
  verdict: VerdictWords | null;
  /** A fare and not a race. */
  ride?: true;
  /** The other one never put anything in, so it can be taken back at once. */
  open?: true;
}
interface PurseState {
  /** Null before the first coins were taken. */
  purse: Purse | null;
  /** Joined when everybody got fewer coins, and has not taken the rest yet. */
  extra: boolean;
  /** The chain was asked at least once. */
  known: boolean;
  deeds: ReadonlyMap<number, Deed>;
  /** The deeds above come from the chain. */
  town: boolean;
  /** Papers of the player's vehicles: the number of the NFT, and the vehicle's number in the showroom. */
  papers: ReadonlyMap<number, number>;
  /** Null until the chain was asked. */
  prices: ReadonlyMap<number, bigint> | null;
  /** Prizes of races that were not collected yet. */
  prizes: PrizeWords[];
  /** Coins put aside for races, until they are paid out or come back. */
  stakes: Kept[];
  busy: string | null;
  error: string | null;
  /** The last thing that went through. */
  done: { text: string; hash: string } | null;
}
export const usePurse = create<PurseState>(() => ({ purse: null, extra: false, known: false, deeds: new Map(), town: false, papers: new Map(), prices: null, prizes: [], stakes: [], busy: null, error: null, done: null }));
const set = usePurse.setState;

const prizeSlot = () => accountSlot("ngalamverse.prizes");
function keepPrizes(prizes: PrizeWords[]) {
  set({ prizes });
  try {
    localStorage.setItem(prizeSlot(), JSON.stringify(prizes));
  } catch {
    // Private windows may refuse; they still hold for this visit.
  }
}
export function parsePrizes(text: string | null): PrizeWords[] {
  try {
    const data = JSON.parse(text ?? "[]") as Partial<PrizeWords>[];
    if (!Array.isArray(data)) return [];
    return data.filter((p): p is PrizeWords => typeof p?.contract === "string" && Number.isSafeInteger(p.race) && Number.isSafeInteger(p.coins) && /^[0-9a-f]{128}$/.test(p.signature ?? ""));
  } catch {
    return [];
  }
}

/** Every deed and price. Public, so guests see them too. */
export async function refreshTown(): Promise<void> {
  const [deeds, prices] = await Promise.all([akte.deeds(), griya.prices()]);
  set({ deeds, prices, town: true });
}
/** Whoever is known to have had all of the first coins: that never changes again. */
let full: string | null = null;
export async function refreshPurse(): Promise<void> {
  const { address, kind } = useAccount.getState();
  if (!address || kind === "guest") return usePerks.setState({ developer: false });
  const [purse, developer, parts, papers, filled] = await Promise.all([griya.player(address), griya.isDeveloper(address), griya.partsOf(address), bpkb.vehicles(address), full === address || griya.isFull(address).catch(() => null)]);
  if (useAccount.getState().address !== address) return;
  if (filled) full = address;
  usePerks.setState({ developer });
  // What the chain says counts. A part that is not theirs comes off.
  if (parts !== useTuning.getState().owned) {
    changeTuning(parseTuning(JSON.stringify({ ...useTuning.getState(), owned: parts })));
    refit();
  }
  recount(true);
  if (!usePurse.getState().known) set({ prizes: parsePrizes(localStorage.getItem(prizeSlot())) });
  // What was collected already, or belongs to a contract that is no longer used, goes.
  const { prizes } = usePurse.getState();
  const left = prizes.filter(({ contract, race }) => contract === griyaDeployment.contractId && BigInt(race) > (purse?.race ?? 0n));
  if (left.length !== prizes.length) keepPrizes(left);
  set({ purse, papers, known: true, extra: purse !== null && filled === false });
}

/** One step at a time. Whoever plays as a guest is asked to sign in first. */
async function run(wish: string, text: string, action: () => Promise<{ hash: string }>): Promise<boolean> {
  if (usePurse.getState().busy || !paysFor(wish)) return false;
  set({ busy: text, error: null, done: null });
  try {
    // The first step may come before the wallet was filled.
    if (!usePurse.getState().purse) await ready();
    const { hash } = await action();
    set({ done: { text, hash } });
    await Promise.all([refreshPurse(), refreshTown()]).catch(() => {});
    return true;
  } catch (error) {
    if (!(error instanceof Cancelled)) set({ error: describeError(error) });
    return false;
  } finally {
    set({ busy: null });
  }
}
/** An account that the network has never seen cannot sign anything yet. */
async function ready() {
  await useShop.getState().setUpWallet();
  const { signer, kind } = useAccount.getState();
  if (signer && kind === "wallet" && useShop.getState().balance === 0n) await prepareWallet(signer, 0n);
}
const me = () => {
  const { signer } = useAccount.getState();
  if (!signer) throw new Error("Your wallet is not ready yet. Try again in a moment.");
  return signer;
};

export const join = () => run("get your first OJIR", `${START_COINS} OJIR to start with`, () => griya.join(me()));
export const takeExtra = () => run("collect OJIR", `${EXTRA_COINS} more OJIR to start with`, () => griya.topUp(me()));

/** Finished, but not paid out yet: numbers from MISSION_BITS. */
export function missionsToCollect(finished: number, purse: Purse | null): number[] {
  return REWARDS.flatMap((_, i) => (finished & (1 << i) && !((purse?.missions ?? 0) & (1 << i)) ? [i] : []));
}
export const collectMission = (mission: number) => run("collect OJIR", `${REWARDS[mission]} OJIR for a mission`, () => griya.claimMission(me(), mission));

export function addPrize(prize: PrizeWords) {
  // The contract takes them only in the order of the races.
  keepPrizes([...usePurse.getState().prizes, prize].sort((a, b) => a.race - b.race).slice(-20));
}
export async function collectPrize(): Promise<boolean> {
  const [prize] = usePurse.getState().prizes;
  if (!prize) return false;
  const signature = Uint8Array.from(prize.signature.match(/../g)!, (pair) => parseInt(pair, 16));
  return run("collect OJIR", `${prize.coins} OJIR from a race`, () => griya.claimRace(me(), { race: BigInt(prize.race), prize: coins(prize.coins), signature }));
}

// ---- Stakes ----

/** Until then the contract gives nothing back without the referee: HOLD in contracts/griya, and a little. */
const HOLD_MS = 1200_000 + 30_000;
export const canTakeBack = ({ since, verdict, open }: Kept) => verdict === null && (open === true || Date.now() > since + HOLD_MS);
const stakeSlot = () => accountSlot("ngalamverse.stakes");
function keepStakes(stakes: Kept[]) {
  set({ stakes });
  try {
    localStorage.setItem(stakeSlot(), JSON.stringify(stakes));
  } catch {
    // They still hold for this visit, and the contract knows them anyway.
  }
}
export function openStakes() {
  let stakes: Kept[] = [];
  try {
    const data = JSON.parse(localStorage.getItem(stakeSlot()) ?? "[]") as Partial<Kept>[];
    if (Array.isArray(data)) stakes = data.filter((s): s is Kept => /^\d{1,19}$/.test(s?.deal ?? "") && Number.isSafeInteger(s.coins) && Number.isFinite(s.since)).map((s) => ({ ...s, verdict: s.verdict?.contract === griyaDeployment.contractId ? s.verdict : null }));
  } catch {
    // Nothing that makes sense.
  }
  set({ stakes });
}
/** Milliseconds after which a transaction that was sent cannot go through any more. */
const TOO_OLD = 330_000;
/** Whether the contract holds anything of this player's under that number. Without an answer the note stays. */
export async function compare(deal: string): Promise<void> {
  const { address } = useAccount.getState();
  const held = await griya.deal(BigInt(deal)).catch(() => undefined);
  if (held === undefined || held?.on) return;
  if (held?.from !== address) return forgetStake(deal);
  keepStakes(usePurse.getState().stakes.map((s) => (s.deal === deal ? { ...s, open: true as const } : s)));
}
/** Writes the stake down before it is sent: the page may be closed, or the answer lost, while the coins are on their way. */
async function noted<T>(stake: Kept, send: () => Promise<T>): Promise<T> {
  keepStakes([...usePurse.getState().stakes.filter(({ deal }) => deal !== stake.deal), stake].slice(-20));
  try {
    return await send();
  } catch (error) {
    // Refused by the contract or by the player: the chain knows now. Otherwise it may still go through.
    if (error instanceof ContractError || error instanceof Cancelled) await compare(stake.deal);
    else setTimeout(() => void compare(stake.deal), TOO_OLD);
    throw error;
  }
}
/** Puts the stake aside with the contract. Neither of the two can touch it until the race is over. */
export const putAside = ({ deal, coins: whole, name, who, first }: Stake) =>
  run("race for OJIR", `${whole} OJIR put aside`, async () => {
    // The second one looks whether the first one's part is really there.
    const held = first ? null : await griya.deal(BigInt(deal));
    if (!first && (held?.from !== who || held.stake !== coins(whole))) throw new Error(`${name} has not put anything aside. Nothing was taken from you.`);
    await approve(`put ${whole} OJIR aside for the race`);
    return noted({ deal, coins: whole, since: Date.now(), verdict: null }, () => (first ? griya.openDeal(me(), who, BigInt(deal), coins(whole), true) : griya.acceptDeal(me(), BigInt(deal), coins(whole))));
  });
/** The same for a ride: the passenger's fare, and the driver's yes to it, which costs them nothing. */
export const putFareAside = ({ deal, coins: whole, name, who, first }: Stake) =>
  run("ride for OJIR", first ? `${whole} OJIR put aside for the ride` : "You take the ride", async () => {
    const held = first ? null : await griya.deal(BigInt(deal));
    if (!first && (held?.from !== who || held.stake !== coins(whole))) throw new Error(`${name} has not put the fare aside`);
    await approve(first ? `put ${whole} OJIR aside for the ride` : `take ${name} along for ${whole} OJIR`);
    if (!first) return griya.acceptDeal(me(), BigInt(deal), coins(whole));
    return noted({ deal, coins: whole, since: Date.now(), verdict: null, ride: true }, () => griya.openDeal(me(), who, BigInt(deal), coins(whole), false));
  });
/** What the chain said last is about something else. */
export const forgetOutcome = () => void (usePurse.getState().busy || set({ done: null, error: null }));
/** The referee has spoken. */
export function addVerdict(verdict: VerdictWords, stake: number, ride = false) {
  const { stakes } = usePurse.getState();
  keepStakes([...stakes.filter(({ deal }) => deal !== verdict.deal), { deal: verdict.deal, coins: stake, since: Date.now(), verdict, ...(ride && { ride: true as const }) }]);
}
const forgetStake = (deal: string) => keepStakes(usePurse.getState().stakes.filter((s) => s.deal !== deal));
/** The race went to somebody else, and the stake with it, unless the winner never put anything in: then it can be taken back at once. */
export async function loseStake(deal: string): Promise<void> {
  const held = await griya.deal(BigInt(deal)).catch(() => undefined);
  // Without an answer it stays on the list, and goes when the contract says that it is settled.
  if (held === undefined) return;
  if (held === null || held.on) return forgetStake(deal);
  keepStakes(usePurse.getState().stakes.map((s) => (s.deal === deal ? { ...s, open: true as const } : s)));
}
/** Whether the other one's stake is with the contract too. The server only has their word for it. Null when the chain does not answer. */
export async function bothPutIn(deal: string): Promise<boolean | null> {
  for (let tries = 0; ; tries++) {
    const held = await griya.deal(BigInt(deal)).catch(() => undefined);
    if (held?.on) return true;
    // A node may be a few seconds behind.
    if (tries === 3) return held === undefined ? null : false;
    await new Promise((resolve) => setTimeout(resolve, 4000));
  }
}
export async function collectStake(stake: Kept): Promise<boolean> {
  const { deal, verdict, coins: whole } = stake;
  // Somebody else may have brought the same signature already.
  const held = await griya.deal(BigInt(deal)).catch(() => undefined);
  if (held === null) return forgetStake(deal), void refreshPurse(), true;
  // Won against somebody who never put anything in: there is nothing to win, but the own coins come back.
  const alone = held !== undefined && !held.on && Boolean(verdict?.to);
  const signature = verdict && Uint8Array.from(verdict.signature.match(/../g)!, (pair) => parseInt(pair, 16));
  const done = await run("collect OJIR", verdict?.to && !alone ? (stake.ride ? "Your fare" : "The stakes are yours") : `${whole} OJIR back`, () => (verdict && !alone ? griya.settleDeal(me(), { deal: BigInt(deal), to: verdict.to, signature: signature! }) : griya.cancelDeal(me(), BigInt(deal))));
  if (done) forgetStake(deal);
  return done;
}

export const buyHome = ({ id, title, price }: Home) =>
  run("buy a house", title, async () => {
    const asked = isDeveloper() ? 0n : (usePurse.getState().prices?.get(id) ?? coins(price));
    await approve(asked === 0n ? `get ${title} for free` : `buy ${title} for ${asked / coins(1)} OJIR`);
    return griya.buy(me(), id, asked, myName());
  });

/** Puts on the car what is fitted now. A race against another player goes on as it began. */
export function refit() {
  if (live.clear) return;
  const { lentBike, lentCar } = useFleet.getState();
  if (!lentCar) live.car.spec = carSpec(live.car.spec.id);
  if (!lentBike) live.ride.spec = bikeSpec(live.ride.spec.id);
}
export const buyPart = ({ id, slot, name, price }: Part) =>
  run("work on the car", `${name}, fitted`, async () => {
    const asked = isDeveloper() ? 0n : coins(price);
    await approve(asked === 0n ? `get ${name} for free` : `buy ${name} for ${price} OJIR`);
    const done = await griya.buyPart(me(), id, asked);
    changeTuning({ owned: withPart(useTuning.getState().owned, id) });
    fitPart(slot, id);
    refit();
    return done;
  });

/** From the showroom. It waits at `at`, or at the kerb. */
export const buyVehicle = (id: VehicleId, at?: Spot) => {
  const { part, name, price } = saleOf(id);
  return run("buy a vehicle", `${name}, yours`, async () => {
    const asked = isDeveloper() ? 0n : coins(price);
    await approve(asked === 0n ? `get the ${name} for free` : `buy the ${name} for ${price} OJIR`);
    const done = await griya.buyPart(me(), part, asked);
    changeTuning({ owned: withPart(useTuning.getState().owned, part) });
    takeOut(id, at);
    return done;
  });
};
/** For a passenger of the town who was brought where they wanted to go. */
export const claimRide = () => run("collect your fare", `${RIDE_PAY} OJIR for a ride`, () => griya.claimRide(me()));

/** Houses of the player's own, oldest number first. */
export function homesOf(deeds: ReadonlyMap<number, Deed>, address: string | null): number[] {
  return address ? [...deeds].filter(([, { owner }]) => owner === address).map(([id]) => id).sort((a, b) => a - b) : [];
}
/** How much there is to collect, for the mark on the phone. */
export function useWaiting(): number {
  const { purse, extra, known, prizes } = usePurse();
  const finished = useMemory((s) => s.missions);
  const guest = useAccount((s) => s.kind === "guest");
  if (guest || !known) return 0;
  return purse ? missionsToCollect(finished, purse).length + prizes.length + Number(extra) : 1;
}
