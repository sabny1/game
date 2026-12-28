import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type Desk, serve } from "../src/shop/counter.ts";

const HOUR = 3_600_000;
beforeEach(() => void vi.useFakeTimers({ now: 1_800_000_000_000 }));
afterEach(() => void vi.useRealTimers());

function shop(states: [number, number][], fails: number[] = []) {
  const orders = states.map(([number, status]) => ({ number, status, total: 25_000_000n, deadline: BigInt((Date.now() + HOUR) / 1000) }));
  const steps: string[] = [];
  const step = (name: string, to: number) => async (number: number) => {
    if (fails.includes(number)) throw new Error("no");
    steps.push(`${name} ${number}`);
    orders.find((order) => order.number === number)!.status = to;
    return { hash: "h", value: undefined };
  };
  const desk: Desk = {
    orders: async () => orders.map((order) => ({ ...order })).reverse(),
    first: { at: 0, go: step("accept", 1), done: "accepted" },
    second: { at: 1, go: step("ready", 2), done: "ready" },
    pause: 15_000,
  };
  return { desk, steps, orders, begun: new Map<number, number>() };
}
const quiet = () => {};

it("accepts an order, waits, makes it ready and then rests", async () => {
  const { desk, steps, begun } = shop([[1, 0]]);
  expect(await serve(desk, begun, quiet)).toBe(true);
  vi.advanceTimersByTime(10_000);
  expect(await serve(desk, begun, quiet)).toBe(true);
  expect(steps).toEqual(["accept 1"]);
  vi.advanceTimersByTime(6_000);
  expect(await serve(desk, begun, quiet)).toBe(false);
  expect(steps).toEqual(["accept 1", "ready 1"]);
  await serve(desk, begun, quiet);
  expect(begun.size).toBe(0);
});

it("goes on with an order that somebody else began", async () => {
  const { desk, steps, begun } = shop([[4, 1]]);
  expect(await serve(desk, begun, quiet)).toBe(false);
  expect(steps).toEqual(["ready 4"]);
});

it("takes the oldest first and no more than it may in one round", async () => {
  const { desk, steps, begun } = shop([[1, 0], [2, 0], [3, 0]]);
  expect(await serve(desk, begun, quiet, 2)).toBe(true);
  expect(steps).toEqual(["accept 1", "accept 2"]);
});

it("leaves an order alone once the buyer can take a refund", async () => {
  const { desk, steps, begun } = shop([[1, 0]]);
  vi.advanceTimersByTime(HOUR + 2_000);
  expect(await serve(desk, begun, quiet)).toBe(false);
  expect(steps).toEqual([]);
});

it("does not let one order that fails hold up the others", async () => {
  const { desk, steps, begun } = shop([[1, 0], [2, 0]], [1]);
  expect(await serve(desk, begun, quiet)).toBe(true);
  expect(steps).toEqual(["accept 2"]);
});
