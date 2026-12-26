import { describe, expect, it } from "vitest";
import { DISTRO_BOXES, distroFloor, doorSpot, fromDistro, inDistro, offerAt, RACKS, rugSpot, tillSpot, toDistro } from "../src/game/distro.ts";
import { createRoute, nearestRoad, ROADS } from "../src/game/layout.ts";
import { createWalker, place, planWalls, stepWalk } from "../src/game/walk.ts";

/** Forward is (-sin h, -cos h). */
const headingOf = (dx: number, dz: number) => Math.atan2(-dx, -dz);
const KEYS = { steer: 0, side: 0, gas: true, brake: false, run: false, jump: false };
/** Walks straight from one place to the next, as a player holding W does. */
function walk(stops: { x: number; z: number }[]) {
  const walker = createWalker();
  place(walker, { ...stops[0]!, heading: 0 });
  for (const stop of stops.slice(1)) {
    for (let i = 0; i < 600 && Math.hypot(stop.x - walker.x, stop.z - walker.z) > 0.25; i++) {
      walker.heading = headingOf(stop.x - walker.x, stop.z - walker.z);
      stepWalk(walker, KEYS, planWalls(), [], [], 1 / 60);
    }
  }
  return walker;
}

describe("clothes shop", () => {
  it("turns places into its own metres and back", () => {
    const at = toDistro(fromDistro(1.3, -7.7));
    expect(at.x).toBeCloseTo(1.3);
    expect(at.z).toBeCloseTo(-7.7);
  });
  it("can be entered through the door, up to the mirror and the till", () => {
    const inside = [fromDistro(0, 3), fromDistro(0, -2), fromDistro(-1.5, -5), fromDistro(-2, -8)];
    const mirror = walk([...inside, rugSpot()]);
    expect(offerAt(mirror)).toEqual({ at: "mirror" });
    const till = walk([fromDistro(0, 3), fromDistro(0, -2), fromDistro(1.5, -5), fromDistro(1.5, -8.8), tillSpot()]);
    expect(offerAt(till)).toEqual({ at: "till" });
  });
  it("cannot be entered through the glass or the walls", () => {
    for (const x of [-3, 3]) expect(inDistro(walk([fromDistro(x, 3), fromDistro(x, -4)]))).toBe(false);
    const back = walk([fromDistro(0, -9), fromDistro(0, -16)]);
    expect(inDistro(back)).toBe(true);
    expect(inDistro(walk([fromDistro(1.5, -9), fromDistro(8, -9)]))).toBe(true);
  });
  it("offers every rack to someone in front of it, and nothing outside", () => {
    RACKS.forEach(({ side, z0, z1 }, rack) => expect(offerAt(walk([fromDistro(side * 1.6, (z0 + z1) / 2), fromDistro(side * 4, (z0 + z1) / 2)]))).toEqual({ at: "rack", rack }));
    expect(offerAt(doorSpot())).toBeNull();
    expect(distroFloor(doorSpot())).toBe(0);
    for (const spot of [rugSpot(), tillSpot()]) expect(DISTRO_BOXES.some((box) => Math.hypot(box.x - spot.x, box.z - spot.z) < Math.min(box.halfWidth, box.halfLength))).toBe(false);
  });
  it("can be found from anywhere in town", () => {
    const route = createRoute(doorSpot());
    const goal = nearestRoad(doorSpot(), 1);
    const end = goal.road.path.at(goal.along);
    for (let i = 0; i < ROADS.length; i += 23) {
      const from = ROADS[i]!.path.at(ROADS[i]!.path.length / 3);
      for (const onFoot of [true, false]) {
        const way = route(from, onFoot);
        const last = way.at(-1)!;
        expect(Math.hypot(last.x - end.x, last.z - end.z)).toBeLessThan(0.1);
        // No leaps: every leg follows a street.
        for (let k = 1; k < way.length; k++) expect(nearestRoad({ x: (way[k]!.x + way[k - 1]!.x) / 2, z: (way[k]!.z + way[k - 1]!.z) / 2 }).away).toBeLessThan(3);
      }
    }
  });
});
