// The player's saved game. It lives on chain, as an NFT in their own wallet, so signing in
// on any device brings back the character, the clothes and the places they have been to.
// This browser only holds what is not saved yet.
import { create } from "zustand";
import { type Character, chooseCharacter, useAccount } from "../account/account.ts";
import { describeError } from "../chain/calls.ts";
import { type Clothing, MAN, MAX_CLOTHES, type Memory, parseMemory, WOMAN } from "../chain/memori.ts";
import { memori } from "../config/memori.ts";
import { useWorld, whereabouts } from "../game/world.ts";
import { useShop } from "../shop/store.ts";
import { useToko } from "../shop/toko.ts";
import { sameGarment, useWardrobe } from "../shop/wardrobe.ts";
import { placesAt } from "./places.ts";

/** Changes tend to come together, so wait a moment and send them as one. */
const PAUSE = 4000;
const RETRY = 60_000;
/** Nobody waits longer than this for an answer before choosing a character. */
const PATIENCE = 6000;

interface MemoryState {
  /** The chain has answered, so it is known what a save would write over. */
  loaded: boolean;
  token: number | null;
  /** One bit each, see places.ts. */
  places: number;
  /** One bit for each finished mission. */
  missions: number;
  unsaved: boolean;
  saving: boolean;
  error: string | null;
}
export const useMemory = create<MemoryState>(() => ({ loaded: false, token: null, places: 0, missions: 0, unsaved: false, saving: false, error: null }));
const set = useMemory.setState;

const WHO: Record<Character, Memory["character"]> = { man: MAN, woman: WOMAN };
/** Bits joined as the contract counts them: JavaScript would make the last one negative. */
const either = (a: number, b: number) => (a | b) >>> 0;
const textOf = ({ character, clothes, worn, places, missions }: Memory) =>
  JSON.stringify([character, clothes.map(({ kind, rgb, size }) => [kind, rgb, size.name, size.around, size.length]), worn, places, missions]);

/** What was not saved, and what the chain said when it was written down. */
interface Unsaved {
  base: string | null;
  memory: Memory;
}
export function parseUnsaved(data: unknown): Unsaved | null {
  const { base, memory } = (data ?? {}) as { base?: unknown; memory?: unknown };
  const good = parseMemory(memory);
  return good && (base === null || typeof base === "string") ? { base, memory: good } : null;
}

/** The chain's memory with what this browser still had to save. */
export function merge(chain: Memory | null, unsaved: Unsaved | null): Memory | null {
  if (!chain || !unsaved) return chain ?? unsaved?.memory ?? null;
  const mine = unsaved.memory;
  const seen = { places: either(chain.places, mine.places), missions: either(chain.missions, mine.missions) };
  if (unsaved.base === textOf(chain)) return { ...mine, ...seen };
  // Played on another device since: that is newer, so only add to it.
  const more = mine.clothes.filter((garment) => !chain.clothes.some((other) => sameGarment(garment, other)));
  return { ...chain, ...seen, clothes: [...chain.clothes, ...more].slice(0, MAX_CLOTHES) };
}

const slotOf = (address: string) => `mampir.memory.${address}`;
function readUnsaved(address: string): Unsaved | null {
  try {
    return parseUnsaved(JSON.parse(localStorage.getItem(slotOf(address)) ?? "null"));
  } catch {
    return null;
  }
}

/** What the chain holds, as text to compare with. */
let saved: string | null = null;
/** What they wear of their own. Trying something on in the shop does not change it. */
let wearing: (Clothing | null)[] = [null, null];
/** Picked in this visit, before the chain had answered. */
let picked = false;
let applying = false;

function current(): Memory | null {
  const { character } = useAccount.getState();
  if (!character) return null;
  const { owned, top, bottom } = useWardrobe.getState();
  const own = (garment: Clothing | null) => owned.find((other) => garment && sameGarment(garment, other)) ?? null;
  wearing = [top, bottom].map((garment, i) => (garment ? (own(garment) ?? own(wearing[i]!)) : null));
  const worn = wearing.flatMap((garment) => (garment ? owned.indexOf(garment) : [])).filter((index) => index >= 0);
  const { places, missions } = useMemory.getState();
  return { character: WHO[character], clothes: owned, worn, places, missions };
}

/** Puts a memory into the game. */
function apply({ character, clothes, worn, places, missions }: Memory) {
  applying = true;
  const [top, bottom] = [false, true].map((trousers) => worn.map((index) => clothes[index]!).find(({ kind }) => (kind === 3) === trousers) ?? null);
  wearing = [top!, bottom!];
  const now = useWardrobe.getState();
  useWardrobe.setState({ owned: clothes, top: now.top ?? top!, bottom: now.bottom ?? bottom! });
  set({ places, missions });
  chooseCharacter(character === WOMAN ? "woman" : "man");
  applying = false;
}

let timer: ReturnType<typeof setTimeout> | undefined;
function later(wait: number, action: () => Promise<void>) {
  clearTimeout(timer);
  timer = setTimeout(() => void action(), wait);
}

/** Something may have changed: keep it here, and send it soon. */
function note() {
  const { address, kind } = useAccount.getState();
  if (applying || !address || !useMemory.getState().loaded) return;
  const memory = current();
  if (!memory) return;
  const unsaved = textOf(memory) !== saved;
  try {
    if (unsaved) localStorage.setItem(slotOf(address), JSON.stringify({ base: saved, memory } satisfies Unsaved));
    else localStorage.removeItem(slotOf(address));
  } catch {
    // Private windows may refuse. The chain is what counts.
  }
  if (unsaved !== useMemory.getState().unsaved) set({ unsaved });
  // Their own wallet app would ask them every time, so they save when they like.
  if (unsaved && kind !== "wallet") later(PAUSE, saveWhenQuiet);
}

async function saveWhenQuiet() {
  // Paying goes first, and a new wallet needs its test money before it can send anything.
  if (useShop.getState().busy || useToko.getState().busy || useShop.getState().balance === null) return later(PAUSE, saveWhenQuiet);
  await save();
}

export async function save(): Promise<void> {
  const { signer, kind } = useAccount.getState();
  const memory = current();
  if (!signer || !memory || !useMemory.getState().loaded || useMemory.getState().saving) return;
  set({ saving: true, error: null });
  try {
    const { value: token } = await memori.save(signer, memory);
    saved = textOf(memory);
    set({ token });
  } catch (error) {
    set({ error: describeError(error) });
  }
  set({ saving: false });
  note();
  if (useMemory.getState().error && kind !== "wallet") later(RETRY, saveWhenQuiet);
}

async function load(address: string) {
  const enough = setTimeout(() => useAccount.setState({ remembered: true }), PATIENCE);
  try {
    const [chain, token] = await Promise.all([memori.memoryOf(address), memori.tokenOf(address)]);
    if (useAccount.getState().address !== address) return;
    saved = chain && textOf(chain);
    const known = merge(chain, readUnsaved(address));
    // What happened while the chain was thinking counts too.
    const { character } = useAccount.getState();
    const { places, missions } = useMemory.getState();
    const { owned, own } = useWardrobe.getState();
    if (known) {
      const mine = picked && character ? { character: WHO[character] } : {};
      apply({ ...known, ...mine, places: either(known.places, places), missions: either(known.missions, missions) });
      own(owned);
    }
    set({ loaded: true, token });
    note();
    // The shop's own books: something may have been paid for just before a tab closed.
    void useToko.getState().refreshPieces().catch(() => {});
  } catch {
    // Without knowing what is there, nothing is written over it. Ask again.
    later(10_000, () => load(address));
  } finally {
    clearTimeout(enough);
    if (useAccount.getState().address === address) useAccount.setState({ remembered: true });
  }
}

/** Looks around for a place they have not been to yet. */
function lookAround() {
  const { mode, away } = useWorld.getState();
  if (mode === "title" || away) return;
  const { places } = useMemory.getState();
  const seen = placesAt(whereabouts(), places);
  if (seen === places) return;
  set({ places: seen });
  note();
}

/** For the missions: each has a number from 0 to 31 that never changes, listed in docs/login-and-characters.md. */
export function finishMission(number: number) {
  set({ missions: either(useMemory.getState().missions, 1 << number) });
  note();
}

/** For whoever works on the game: every mission can be played again. Their places and clothes stay. */
export async function forgetMissions(): Promise<void> {
  set({ missions: 0 });
  note();
  // Written down at once: the two memories are joined when the game opens, and the old one would win.
  await save();
}

/** Runs while the game is open. */
export function watchMemory(): () => void {
  let asked: string | null = null;
  const signedIn = () => {
    const { signer, address } = useAccount.getState();
    if (!signer || !address || asked === address) return;
    asked = address;
    void load(address);
  };
  const stops = [
    useAccount.subscribe((now, before) => {
      if (now.character !== before.character && !applying) picked = true;
      signedIn();
      if (now.character !== before.character) note();
    }),
    useWardrobe.subscribe(note),
  ];
  const looking = setInterval(lookAround, 1500);
  signedIn();
  return () => {
    for (const stop of stops) stop();
    clearInterval(looking);
    clearTimeout(timer);
  };
}
