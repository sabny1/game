import { describe, expect, it } from "vitest";
import { createDial } from "../src/game/dial.ts";

function setup(fine?: number) {
  const orders: [value: number, at: number][] = [];
  const clock = { currentTime: 0, state: "running" };
  const dial = createDial({ setTargetAtTime: (value: number, at: number) => (orders.push([value, at]), undefined as never) }, clock, fine);
  return { orders, clock, dial };
}

describe("a dial of the sound", () => {
  it("says a steady value once, however many frames go by", () => {
    const { orders, clock, dial } = setup();
    for (let frame = 0; frame < 600; frame++) {
      clock.currentTime = frame / 60;
      dial(0.4, 0.05);
    }
    expect(orders).toEqual([[0.4, 0]]);
  });

  it("follows a moving value at no more than twenty orders a second, and closely", () => {
    const { orders, clock, dial } = setup();
    for (let frame = 0; frame <= 600; frame++) {
      clock.currentTime = frame / 60;
      const value = 0.5 + 0.4 * Math.sin(frame / 30);
      dial(value, 0.05);
      if (frame > 0) expect(Math.abs(orders.at(-1)![0] - value)).toBeLessThan(0.08);
    }
    expect(orders.length).toBeLessThanOrEqual(201);
    expect(orders.length).toBeGreaterThan(50);
  });

  it("always goes all the way to silence", () => {
    const { orders, clock, dial } = setup();
    dial(0.0004, 0.05);
    clock.currentTime = 0.06;
    dial(0, 0.05);
    expect(orders.at(-1)![0]).toBe(0);
  });

  it("orders nothing while the sound is asleep, and catches up afterwards", () => {
    const { orders, clock, dial } = setup();
    clock.state = "suspended";
    for (let i = 0; i < 100; i++) dial(i, 0.05);
    expect(orders).toEqual([]);
    clock.state = "running";
    dial(7, 0.05);
    expect(orders).toEqual([[7, 0]]);
  });
});
