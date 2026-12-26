import { Keypair } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type Clothing, MAN, type Memory, parseMemory, WOMAN } from "../src/chain/memori.ts";
import { keySigner } from "../src/chain/signer.ts";
import { inTurn } from "../src/chain/turns.ts";

const data = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => void data.set(k, v),
  removeItem: (k: string) => void data.delete(k),
});

/** Stands in for the contract, so these tests need no network. */
const chain = { memory: null as Memory | null, saves: [] as Memory[], fails: false };
vi.mock("../src/config/memori.ts", () => ({
  memoriDeployment: { contractId: "C" },
  memori: {
    memoryOf: async () => {
      if (chain.fails) throw new Error("fetch failed");
      return chain.memory;
    },
    tokenOf: async () => (chain.memory ? 7 : null),
    save: async (_: unknown, memory: Memory) => {
      if (chain.fails) throw new Error("fetch failed");
      chain.memory = structuredClone(memory);
      chain.saves.push(chain.memory);
      return { hash: "h", value: 7 };
    },
  },
}));

// Nothing bought for the game only.
vi.mock("../src/config/lemari.ts", () => ({ lemariDeployment: { tokoId: "" }, lemari: {} }));

const size = { name: "L", around: 118, length: 72 };
const tee: Clothing = { kind: 0, rgb: 0xe5dcc6, size };
const shirt: Clothing = { kind: 1, rgb: 0x5b6d86, size };
const jeans: Clothing = { kind: 3, rgb: 0x4b5320, size };
const nadia: Memory = { character: WOMAN, clothes: [tee, jeans], worn: [0, 1], places: 0b11, missions: 0 };

/** The game as a browser opens it. */
async function open(kind: "guest" | "google" | "wallet" = "guest") {
  vi.resetModules();
  const { enter, useAccount, chooseCharacter } = await import("../src/account/account.ts");
  const { useWardrobe } = await import("../src/shop/wardrobe.ts");
  const { useShop } = await import("../src/shop/store.ts");
  const { useMemory, watchMemory, save, finishMission } = await import("../src/memory/memory.ts");
  useShop.setState({ balance: 1n });
  const close = watchMemory();
  enter(kind, keySigner(key));
  await vi.advanceTimersByTimeAsync(10);
  return { useAccount, chooseCharacter, useWardrobe, useShop, useMemory, save, finishMission, close };
}
let key = Keypair.random();
beforeEach(() => {
  vi.useFakeTimers();
  data.clear();
  key = Keypair.random();
  Object.assign(chain, { memory: null, saves: [], fails: false });
});

describe("saved game", () => {
  it("brings everything back in a browser that never saw this player", async () => {
    chain.memory = nadia;
    const { useAccount, useWardrobe, useMemory, close } = await open();
    expect(useAccount.getState()).toMatchObject({ character: "woman", remembered: true });
    expect(useWardrobe.getState()).toMatchObject({ owned: [tee, jeans], top: tee, bottom: jeans });
    expect(useMemory.getState()).toMatchObject({ places: 0b11, token: 7, unsaved: false });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(chain.saves).toHaveLength(0);
    close();
  });

  it("saves a new player by itself, several changes at once", async () => {
    const { chooseCharacter, useWardrobe, useMemory, finishMission, close } = await open();
    chooseCharacter("man");
    useWardrobe.getState().own([shirt]);
    useWardrobe.getState().putOn(shirt);
    finishMission(31);
    expect(useMemory.getState().unsaved).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(chain.saves).toEqual([{ character: MAN, clothes: [shirt], worn: [0], places: 0, missions: 0x80000000 }]);
    expect(useMemory.getState()).toMatchObject({ unsaved: false, token: 7 });
    expect([...data.keys()].some((name) => name.startsWith("mampir.memory."))).toBe(false);
    close();
  });

  it("does not save what is only tried on, and lets go of what came back", async () => {
    chain.memory = nadia;
    const { useWardrobe, close } = await open();
    useWardrobe.getState().putOn(shirt);
    await vi.advanceTimersByTimeAsync(6000);
    expect(chain.saves).toHaveLength(0);
    useWardrobe.getState().disown([tee]);
    await vi.advanceTimersByTimeAsync(6000);
    expect(chain.memory).toMatchObject({ clothes: [jeans], worn: [0] });
    close();
  });

  it("waits while something is being paid", async () => {
    const { chooseCharacter, useShop, close } = await open();
    useShop.setState({ busy: "paying" });
    chooseCharacter("man");
    await vi.advanceTimersByTimeAsync(20_000);
    expect(chain.saves).toHaveLength(0);
    useShop.setState({ busy: null });
    await vi.advanceTimersByTimeAsync(5000);
    expect(chain.saves).toHaveLength(1);
    close();
  });

  it("leaves saving to someone with their own wallet", async () => {
    const { chooseCharacter, save, close } = await open("wallet");
    chooseCharacter("woman");
    await vi.advanceTimersByTimeAsync(120_000);
    expect(chain.saves).toHaveLength(0);
    await save();
    expect(chain.saves).toHaveLength(1);
    close();
  });

  it("never writes before it knows what is there", async () => {
    Object.assign(chain, { memory: nadia, fails: true });
    const { useAccount, chooseCharacter, useMemory, close } = await open();
    expect(useAccount.getState().remembered).toBe(true);
    chooseCharacter("man");
    await vi.advanceTimersByTimeAsync(9000);
    expect(useMemory.getState().loaded).toBe(false);
    chain.fails = false;
    await vi.advanceTimersByTimeAsync(10_000);
    // The choice made meanwhile holds, and nothing else is lost.
    expect(chain.saves).toEqual([{ ...nadia, character: MAN }]);
    close();
  });

  it("keeps what could not be sent for the next visit", async () => {
    chain.memory = nadia;
    const first = await open();
    chain.fails = true;
    first.useWardrobe.getState().own([shirt]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(first.useMemory.getState().error).toMatch(/Cannot reach/);
    first.close();
    chain.fails = false;
    const second = await open();
    await vi.advanceTimersByTimeAsync(5000);
    expect(chain.memory!.clothes).toEqual([tee, jeans, shirt]);
    second.close();
  });

  it("only adds to what another device saved since", async () => {
    const { merge } = await import("../src/memory/memory.ts");
    const memory: Memory = { ...nadia, character: MAN, clothes: [shirt], worn: [0], places: 0b100 };
    const mine = { base: "older", memory };
    expect(merge(nadia, mine)).toEqual({ ...nadia, clothes: [tee, jeans, shirt], places: 0b111 });
    expect(merge(null, mine)).toMatchObject({ character: MAN });
  });

  it("reads only what it can use", () => {
    expect(parseMemory(nadia)).toEqual(nadia);
    expect(parseMemory({ ...nadia, worn: [0, 9] })!.worn).toEqual([0]);
    for (const bad of [null, 3, {}, { ...nadia, character: 2 }, { ...nadia, places: -1 }, { ...nadia, clothes: [{ ...tee, kind: 9 }] }, { ...nadia, clothes: "x" }]) expect(parseMemory(bad)).toBeNull();
  });
});

describe("places", () => {
  it("knows each by where you stand", async () => {
    const { PLACES, placesAt, countBits } = await import("../src/memory/places.ts");
    const { LANDMARKS } = await import("../src/game/layout.ts");
    const { KEDAI } = await import("../src/game/cafe.ts");
    const { DISTRO } = await import("../src/game/distro.ts");
    const { HOME } = await import("../src/game/home.ts");
    const at = (point: { x: number; z: number }) => PLACES.filter((_, bit) => placesAt(point, 0) & (1 << bit)).map(({ name }) => name);
    expect(at(LANDMARKS.tugu)).toContain("Tugu Monument");
    expect(at(KEDAI)).toContain("Coffee shop");
    expect(at(DISTRO)).toContain("Clothes shop");
    expect(at(HOME)).toContain("Your house");
    expect(at({ x: 120, z: 600 })).toContain("Kampung Kajoetangan");
    expect(at({ x: 5000, z: 5000 })).toEqual([]);
    expect(placesAt({ x: 5000, z: 5000 }, 0b101)).toBe(0b101);
    expect([countBits(0b1011), countBits(0xffffffff), PLACES.length <= 32]).toEqual([3, 32, true]);
  });
});

it("sends one transaction of an account at a time", async () => {
  vi.useRealTimers();
  const log: string[] = [];
  const task = (name: string, fails = false) => async () => {
    log.push(`${name} starts`);
    await new Promise((done) => setTimeout(done, 5));
    log.push(`${name} ends`);
    if (fails) throw new Error(name);
    return name;
  };
  const results = await Promise.allSettled([inTurn("a", task("one", true)), inTurn("a", task("two")), inTurn("b", task("other"))]);
  expect(results.map(({ status }) => status)).toEqual(["rejected", "fulfilled", "fulfilled"]);
  expect(log.indexOf("two starts")).toBeGreaterThan(log.indexOf("one ends"));
  expect(log.indexOf("other starts")).toBeLessThan(log.indexOf("one ends"));
});
