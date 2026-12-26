import { describe, expect, it } from "vitest";
import { changeFloor, EXHIBITS, exhibitNear, floorOf, MUSEUM, MUSEUM_BOXES, museumGate, museumGround, museumWalls } from "../src/game/museum.ts";
import { createWalker, place, stepWalk } from "../src/game/walk.ts";

const HOLD = { steer: 0, side: 0, jump: false, gas: true, brake: false, run: false };
/** Walks straight towards each spot in turn. */
function walk(from: { x: number; z: number }, stops: [number, number][]) {
  const walker = createWalker();
  place(walker, { ...from, heading: 0 });
  for (const [x, z] of stops) {
    for (let i = 0; i < 1500; i++) {
      const [dx, dz] = [MUSEUM.x + floorOf(walker) * 80 + x - walker.x, MUSEUM.z + z - walker.z];
      if (Math.hypot(dx, dz) < 0.25) break;
      walker.heading = Math.atan2(-dx, -dz);
      stepWalk(walker, HOLD, museumWalls(), [], [], 1 / 60);
      changeFloor(walker);
    }
  }
  return walker;
}
const IN: [number, number][] = [[-2.9, 9.5], [-2.9, -2]];
const UP_ONE: [number, number][] = [...IN, [5.5, -4.2], [7.8, -4.2], [7.8, -9.2], [9.3, -9.2], [9.3, -4.2], [5.5, -4.2]];
const UP_TWO: [number, number][] = [[3, -2.2], [-9.5, -4.2], [-11.9, -4.2], [-11.9, -9.2], [-13.2, -9.2], [-13.2, -4.2], [-9.6, -4.2]];

describe("the museum", () => {
  it("can be walked from the gate up to the second and third floor", () => {
    const second = walk(museumGate(), UP_ONE);
    expect(floorOf(second)).toBe(1);
    expect(museumGround(second)).toBeCloseTo(0.27);
    const third = walk(second, UP_TWO);
    expect(floorOf(third)).toBe(2);
    expect(third.x - MUSEUM.x - 160).toBeGreaterThan(-10.9);
  });
  it("leads back down the same way", () => {
    const top = walk(walk(museumGate(), UP_ONE), UP_TWO);
    const down = walk(top, [[-13.2, -4.2], [-13.2, -9.2], [-11.9, -9.2], [-11.9, -4.2], [-9.5, -4.2], [3, -2.2], [5.5, -4.2], [9.3, -4.2], [9.3, -9.2], [7.8, -9.2], [7.8, -4.2], [5.5, -4.2]]);
    expect(floorOf(down)).toBe(0);
  });
  it("keeps the height the same when it moves someone to the next floor", () => {
    const at = { x: MUSEUM.x + 8.6, z: MUSEUM.z - 9 };
    const before = museumGround(at);
    const hop = changeFloor(at)!;
    expect(at.x).toBe(MUSEUM.x + 88.6);
    expect(museumGround(at)).toBeCloseTo(before + hop.y);
    expect(changeFloor(at)).toBeNull();
  });
  it("lets a visitor stand where every exhibit is used", () => {
    for (const item of EXHIBITS) {
      const free = [0, 0.4, 0.8, 1.2].some((r) =>
        [0, 1, 2, 3, 4, 5, 6, 7].some((k) => {
          const p = { x: item.x + r * item.reach * 0.6 * Math.cos((k * Math.PI) / 4), z: item.z + r * item.reach * 0.6 * Math.sin((k * Math.PI) / 4) };
          return MUSEUM_BOXES.every((b) => Math.abs(p.x - b.x) > b.halfWidth + 0.32 || Math.abs(p.z - b.z) > b.halfLength + 0.32) && exhibitNear(p) === item;
        }),
      );
      expect(free, item.id).toBe(true);
    }
  });
});
