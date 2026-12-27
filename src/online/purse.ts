// The player's coins and houses as the contracts on Stellar testnet have them, and every step
// that changes them. Nothing here is guessed: after each step the chain is asked again.
import { create } from "zustand";
import { approve, Cancelled, useAccount } from "../account/account.ts";
import type { Deed } from "../chain/akte.ts";
import { describeError } from "../chain/calls.ts";
import type { Purse } from "../chain/griya.ts";
import { prepareWallet } from "../chain/wallet.ts";
import { akte, griya, griyaDeployment } from "../config/griya.ts";
import { paysFor } from "../game/paying.ts";
import { isDeveloper, usePerks } from "../game/perks.ts";
import { carSpec, changeTuning, fitPart, type Part, parseTuning, useTuning } from "../game/car-parts.ts";
import { live } from "../game/world.ts";
import { useMemory } from "../memory/memory.ts";
import { accountSlot, useShop } from "../shop/store.ts";
import type { Home } from "./homes.ts";
import { myName } from "./names.ts";
import type { PrizeWords } from "./protocol.ts";
import { coins, REWARDS } from "./rewards.ts";

interface PurseState {
  /** Null before the first 50 coins were taken. */
  purse: Purse | null;
  /** The chain was asked at least once. */
  known: boolean;
  deeds: ReadonlyMap<number, Deed>;
  /** Null until the chain was asked. */
  prices: ReadonlyMap<number, bigint> | null;
  /** Prizes of races that were not collected yet. */
  prizes: PrizeWords[];
  busy: string | null;
  error: string | null;
  /** The last thing that went through. */
  done: { text: string; hash: string } | null;
}
export const usePurse = create<PurseState>(() => ({ purse: null, known: false, deeds: new Map(), prices: null, prizes: [], busy: null, error: null, done: null }));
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
  set({ deeds, prices });
}
export async function refreshPurse(): Promise<void> {
  const { address, kind } = useAccount.getState();
  if (!address || kind === "guest") return usePerks.setState({ developer: false });
  const [purse, developer, parts] = await Promise.all([griya.player(address), griya.isDeveloper(address), griya.partsOf(address)]);
  if (useAccount.getState().address !== address) return;
  usePerks.setState({ developer });
  // What the chain says counts. A part that is not theirs comes off.
  if (parts !== useTuning.getState().owned) {
    changeTuning(parseTuning(JSON.stringify({ ...useTuning.getState(), owned: parts })));
    refit();
  }
  if (!usePurse.getState().known) set({ prizes: parsePrizes(localStorage.getItem(prizeSlot())) });
  // What was collected already, or belongs to a contract that is no longer used, goes.
  const { prizes } = usePurse.getState();
  const left = prizes.filter(({ contract, race }) => contract === griyaDeployment.contractId && BigInt(race) > (purse?.race ?? 0n));
  if (left.length !== prizes.length) keepPrizes(left);
  set({ purse, known: true });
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

export const join = () => run("get your first OJIR", "50 OJIR to start with", () => griya.join(me()));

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

export const buyHome = ({ id, title, price }: Home) =>
  run("buy a house", title, async () => {
    const asked = isDeveloper() ? 0n : (usePurse.getState().prices?.get(id) ?? coins(price));
    await approve(asked === 0n ? `get ${title} for free` : `buy ${title} for ${asked / coins(1)} OJIR`);
    return griya.buy(me(), id, asked, myName());
  });

/** Puts on the car what is fitted now. A race against another player goes on as it began. */
export function refit() {
  if (!live.clear) live.car.spec = carSpec(live.car.spec.id);
}
export const buyPart = ({ id, slot, name, price }: Part) =>
  run("work on the car", `${name}, fitted`, async () => {
    const asked = isDeveloper() ? 0n : coins(price);
    await approve(asked === 0n ? `get ${name} for free` : `buy ${name} for ${price} OJIR`);
    const done = await griya.buyPart(me(), id, asked);
    changeTuning({ owned: (useTuning.getState().owned | (1 << id)) >>> 0 });
    fitPart(slot, id);
    refit();
    return done;
  });

/** Houses of the player's own, oldest number first. */
export function homesOf(deeds: ReadonlyMap<number, Deed>, address: string | null): number[] {
  return address ? [...deeds].filter(([, { owner }]) => owner === address).map(([id]) => id).sort((a, b) => a - b) : [];
}
/** How much there is to collect, for the mark on the phone. */
export function useWaiting(): number {
  const { purse, known, prizes } = usePurse();
  const finished = useMemory((s) => s.missions);
  const guest = useAccount((s) => s.kind === "guest");
  if (guest || !known) return 0;
  return purse ? missionsToCollect(finished, purse).length + prizes.length : 1;
}
