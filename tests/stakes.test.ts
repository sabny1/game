// Coins that are with the contract must never be missing from the player's list.
import { beforeEach, expect, it, vi } from "vitest";

const chain = vi.hoisted(() => ({ held: null as null | undefined | { from: string; stake: bigint; on: boolean }, open: null as null | (() => Promise<{ hash: string }>) }));
vi.mock("../src/config/griya.ts", async (original) => {
  const real = await original<typeof import("../src/config/griya.ts")>();
  const deal = async () => {
    if (chain.held === undefined) throw new Error("no answer");
    return chain.held;
  };
  return { ...real, griya: { ...real.griya, deal, openDeal: () => chain.open!(), acceptDeal: () => chain.open!(), player: async () => null, isDeveloper: async () => false, partsOf: async () => 0, prices: async () => new Map() }, akte: { ...real.akte, deeds: async () => new Map() }, bpkb: { ...real.bpkb, vehicles: async () => new Map() } };
});
vi.mock("../src/game/paying.ts", () => ({ paysFor: () => true }));
vi.mock("../src/account/account.ts", async (original) => ({ ...(await original<typeof import("../src/account/account.ts")>()), approve: async () => {} }));

const { useAccount } = await import("../src/account/account.ts");
const { ContractError } = await import("../src/chain/calls.ts");
const { canTakeBack, compare, loseStake, putAside, usePurse } = await import("../src/online/purse.ts");

const ME = "GME";
const stake = { deal: "7", coins: 10, name: "Budi", who: "GBUDI", first: true };
const noted = () => usePurse.getState().stakes;
beforeEach(() => {
  vi.useFakeTimers();
  useAccount.setState({ kind: "wallet", address: ME, signer: { address: ME } as never });
  usePurse.setState({ purse: { coins: 500n } as never, stakes: [], busy: null });
  chain.held = null;
});

it("writes a stake down before it is sent", async () => {
  let during = 0;
  chain.open = async () => ((during = noted().length), { hash: "ab" });
  expect(await putAside(stake)).toBe(true);
  expect(during).toBe(1);
  expect(noted()).toHaveLength(1);
});
it("forgets it when the contract refused", async () => {
  chain.open = async () => { throw new ContractError("no"); };
  expect(await putAside(stake)).toBe(false);
  expect(noted()).toEqual([]);
});
it("keeps it when the answer was lost, and gives it back once the chain knows", async () => {
  chain.open = async () => { throw new Error("connection lost"); };
  expect(await putAside(stake)).toBe(false);
  expect(noted()).toHaveLength(1);
  chain.held = { from: ME, stake: 100_000_000n, on: false };
  await vi.advanceTimersByTimeAsync(331_000);
  expect(canTakeBack(noted()[0]!)).toBe(true);
});
it("loses a stake only to somebody who put theirs in", async () => {
  const kept = { deal: "7", coins: 10, since: Date.now(), verdict: null };
  usePurse.setState({ stakes: [kept] });
  chain.held = undefined;
  await loseStake("7");
  expect(noted()).toHaveLength(1);
  chain.held = { from: ME, stake: 100_000_000n, on: false };
  await loseStake("7");
  expect(canTakeBack(noted()[0]!)).toBe(true);
  chain.held = { from: ME, stake: 100_000_000n, on: true };
  await loseStake("7");
  expect(noted()).toEqual([]);
});
it("opens a fare that the driver never took, and keeps one that they did", async () => {
  const fare = { deal: "7", coins: 10, since: Date.now(), verdict: null, ride: true as const };
  usePurse.setState({ stakes: [fare] });
  chain.held = { from: ME, stake: 100_000_000n, on: true };
  await compare("7");
  expect(noted()).toEqual([fare]);
  expect(canTakeBack(noted()[0]!)).toBe(false);
  chain.held = { from: ME, stake: 100_000_000n, on: false };
  await compare("7");
  expect(canTakeBack(noted()[0]!)).toBe(true);
  chain.held = null;
  await compare("7");
  expect(noted()).toEqual([]);
});
