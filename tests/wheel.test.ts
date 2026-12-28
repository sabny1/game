import { describe, expect, it } from "vitest";
import { angleOn, LOCK, steerOf, turnWheel } from "../src/ui/wheel.ts";

describe("the steering wheel on phones", () => {
  it("turns right when the thumb goes clockwise, wherever it holds the wheel", () => {
    // The top of the wheel to the right, and the bottom of the wheel to the left.
    expect(turnWheel(0, angleOn(0, -60, 70)!, angleOn(30, -52, 70)!)).toBeCloseTo(30, 0);
    expect(turnWheel(0, angleOn(0, 60, 70)!, angleOn(-30, 52, 70)!)).toBeCloseTo(30, 0);
  });

  it("does not jump where the angles start over", () => {
    expect(turnWheel(0, 175, -175)).toBeCloseTo(10);
    expect(turnWheel(0, -175, 175)).toBeCloseTo(-10);
  });

  it("stops at the lock and comes back at once", () => {
    let turn = 0;
    for (let at = 0; at < 300; at += 20) turn = turnWheel(turn, at, at + 20);
    expect(turn).toBe(LOCK);
    expect(turnWheel(turn, 0, -20)).toBe(LOCK - 20);
  });

  it("has no direction over the hub", () => expect(angleOn(5, 5, 70)).toBeNull());

  it("steers fully at the lock, and not at all for a resting thumb", () => {
    expect(steerOf(LOCK)).toBeCloseTo(1);
    expect(steerOf(-LOCK)).toBeCloseTo(-1);
    expect(steerOf(2)).toBe(0);
    expect(steerOf(30)).toBeGreaterThan(0.15);
    expect(steerOf(30)).toBeLessThan(0.3);
  });
});
