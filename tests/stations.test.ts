import { onApron, YARD_LAMP } from "../src/workshop/place.ts";
import { describe, expect, it } from "vitest";
import { GOODS, planSlots } from "../src/game/goods.ts";
import { consume, FILLERS, fillerOf, graspOf, hands, HOSE, HUNG, hangNozzle, nearestHung, plug, SLOTS, slotSpot, stepHands, takeGood, takeNozzle, type Nozzle, type Taken } from "../src/game/hands.ts";
import { onKayutangan } from "../src/game/kayutangan.ts";
import { nearestRoad, planTown, type Point, roadDistance } from "../src/game/layout.ts";
import { atEntrance, DOORS, fromStation, LOT, MART, martAt, STATIONS, toStation } from "../src/game/stations.ts";
import { createWalker, groundAt, place, planWalls, stepWalk, type Walker } from "../src/game/walk.ts";

const petrol = STATIONS.filter((s) => s.kind === "petrol");
const LED = { steer: 0, side: 0, gas: false, brake: false, run: false, jump: false, led: true };
/** Plays what the hands do until they are done, and returns the furthest a grip ever was from the shoulders. */
function play(walker: Walker, seconds = 15) {
  let far = 0;
  for (let t = 0; t < seconds && hands.act; t += 1 / 60) {
    stepHandsAnd(walker);
    const { holds } = graspOf({ x: walker.x, z: walker.z, yaw: walker.facing }, groundAt(walker));
    for (const [i, grip] of holds.entries()) if (grip && !hands.act?.stand && hands.act?.facing === null) far = Math.max(far, Math.hypot(grip.x - (i ? -0.18 : 0.18), (grip.y - 1.35) * 0.8, grip.z));
  }
  return far;
}
const stepHandsAnd = (walker: Walker) => {
  if (stepHands(walker, 1 / 60)) stepWalk(walker, LED, planWalls(), [], [], 1 / 60);
};
const reset = () => Object.assign(hands, { act: null, held: null, since: 9, look: -1, door: -1, gone: STATIONS.map(() => new Set<number>()) });

describe("petrol stations", () => {
  it("are three, far apart, on main streets and not in Kayutangan", () => {
    expect(petrol).toHaveLength(3);
    for (const a of petrol) {
      for (const b of petrol) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(800);
      for (const [x, z] of [[-12, 8], [12, 8], [12, -11], [-12, -11]] as const) expect(onKayutangan(fromStation(a, x, z), 60)).toBe(false);
      expect(nearestRoad(a).road.name).not.toBe("");
    }
  });
  it("stand beside the road, not on it", () => {
    for (const s of STATIONS) {
      const { w, d, back } = LOT[s.kind];
      for (let x = -w; x <= w; x += 2) for (let z = -back; z <= d - 2.4; z += 2) expect(roadDistance(fromStation(s, x, z).x, fromStation(s, x, z).z)).toBeGreaterThan(0);
      // The road begins right behind the pavement.
      expect(roadDistance(fromStation(s, 0, d + 2).x, fromStation(s, 0, d + 2).z)).toBeLessThan(0.5);
    }
  });
  it("have a free way in: no tree or lamp before them", () => {
    const { trees, lamps } = planTown();
    // The workshop's yard has one lamp on purpose, clear of the drive at its very edge.
    expect([...trees, ...lamps].filter((p) => p !== YARD_LAMP && atEntrance(p))).toEqual([]);
    expect(onApron(YARD_LAMP, -0.5)).toBe(false);
  });
  it("let people walk from the street into the shop and round its shelves", () => {
    for (const s of petrol) {
      const walker = createWalker();
      const start = fromStation(s, -4.6, 6.5);
      place(walker, { ...start, heading: 0 });
      // Round the island first, then through the door, down the aisle and to the till.
      for (const [x, z] of [[-4.6, 4.3], [-0.2, 3.4], [-0.2, -2.6], [-2.9, -3.2], [-2.9, -5.6], [-3.2, -9.45], [0.6, -9.45], [0.9, -7.3]] as const) {
        const goal = fromStation(s, x, z);
        for (let t = 0; t < 8 && Math.hypot(goal.x - walker.x, goal.z - walker.z) > 0.15; t += 1 / 60) {
          const far = Math.hypot(goal.x - walker.x, goal.z - walker.z);
          Object.assign(walker, { vx: ((goal.x - walker.x) / far) * 1.5, vz: ((goal.z - walker.z) / far) * 1.5 });
          stepWalk(walker, LED, planWalls(), [], [], 1 / 60);
        }
        const at = toStation(s, walker);
        expect(Math.hypot(at.x - x, at.z - z), `${x} ${z}, stopped at ${at.x.toFixed(2)} ${at.z.toFixed(2)}`).toBeLessThan(0.2);
      }
      expect(martAt(walker)).toBe(s);
    }
  });
});

describe("the shelves", () => {
  it("are full, the same every time, and nothing sticks out", () => {
    expect(SLOTS.length).toBeGreaterThan(300);
    expect(planSlots()).toEqual(SLOTS);
    for (const id of Object.keys(GOODS)) expect(SLOTS.filter(({ good }) => good === id).length, id).toBeGreaterThan(5);
    for (const { x, z, door, good } of SLOTS) {
      expect(x > MART.x0 && x < MART.x1 && z > MART.z0 - 0.5 && z < MART.z1).toBe(true);
      expect(door >= 0).toBe(GOODS[good].zone === "drink");
      if (door >= 0) expect(x).toBeGreaterThan(DOORS[door]![0]);
    }
  });
  it("give up whatever one takes, from top to bottom, and take it back", () => {
    const station = STATIONS.indexOf(petrol[0]!);
    const seen = new Set<string>();
    SLOTS.forEach((slot, index) => {
      const key = `${slot.good} ${slot.y}`;
      if (seen.has(key)) return;
      seen.add(key);
      reset();
      const walker = createWalker();
      const front = fromStation(petrol[0]!, slot.x + slot.outX * 0.95, slot.z + slot.outZ * 0.95);
      place(walker, { ...front, heading: 0 });
      takeGood(station, index);
      const far = play(walker);
      expect(hands.act, key).toBeNull();
      expect(hands.held, key).toMatchObject({ what: "good", id: slot.good, paid: false });
      expect(hands.gone[station]!.has(index)).toBe(true);
      expect(Math.hypot(walker.x - slotSpot(station, slot)[0], walker.z - slotSpot(station, slot)[2]), key).toBeLessThan(0.95);
      expect(far, key).toBeLessThan(1.35);
      takeGood(station, index, true);
      play(walker);
      expect(hands.held).toBeNull();
      expect(hands.gone[station]!.size).toBe(0);
    });
  });
  it("are eaten and drunk in two goes, and then the pack is gone", () => {
    for (const id of Object.keys(GOODS) as (keyof typeof GOODS)[]) {
      reset();
      const good: Taken = { what: "good", id, station: 0, slot: 0, paid: true, opened: false, left: 1, bite: false };
      hands.held = good;
      let eaten = 0;
      for (const left of [0.5, 0]) {
        consume(good, (part) => (eaten += part));
        const far = play(createWalker(), 20);
        expect(good.left, id).toBeCloseTo(left);
        expect(far, id).toBeLessThan(0.8);
      }
      expect(eaten, id).toBeCloseTo(1);
      expect(hands.held, id).toBeNull();
    }
  });
});

describe("a nozzle", () => {
  it("goes from its holder into the tank and back, within reach of its hose", () => {
    for (const vehicle of ["coupe", "volt", "twin"] as const) {
      const kind = vehicle === "volt" ? "battery" : "petrol";
      const s = STATIONS.find((station) => station.kind === kind)!;
      const [out, z] = kind === "petrol" ? [-3.6, 2.9] : [-2.6, 0.4];
      reset();
      // Parked beside the pump the way one drives in, with the filler to it.
      const spot = fromStation(s, out, z);
      const heading = s.facing + (kind === "petrol" ? -Math.PI / 2 : 0);
      const at = { ...spot, heading };
      const filler = fillerOf(vehicle, at, groundAt(at));
      const near = nearestHung({ x: filler.spot[0], z: filler.spot[2] }, kind)!;
      expect(near.far, vehicle).toBeLessThan(HOSE[kind] - 0.9);
      const walker = createWalker();
      place(walker, { x: near.hung.at[0] + near.hung.out.x * 1.0, z: near.hung.at[2] + near.hung.out.z * 1.0, heading: 0 });
      takeNozzle(near.hung, vehicle);
      expect(play(walker), vehicle).toBeLessThan(1.35);
      expect(hands.held).toMatchObject({ what: "nozzle", vehicle, plugged: false });
      const beside: Point = { x: filler.fist[0] - filler.along[0] * 0.7, z: filler.fist[2] - filler.along[2] * 0.7 };
      if (vehicle === "twin") Object.assign(beside, { x: filler.fist[0] + 0.7 });
      place(walker, { ...beside, heading: 0 });
      let filling = false;
      plug(hands.held as Nozzle, at, groundAt(at), walker, () => (filling = true));
      expect(play(walker), vehicle).toBeLessThan(1.35);
      expect(filling).toBe(true);
      expect(hands.held).toMatchObject({ plugged: true });
      plug(hands.held as Nozzle, at, groundAt(at), walker, () => {});
      play(walker);
      expect(hands.held).toMatchObject({ plugged: false });
      place(walker, { x: near.hung.at[0] + near.hung.out.x, z: near.hung.at[2] + near.hung.out.z, heading: 0 });
      hangNozzle(HUNG.find((h) => h === near.hung)!);
      play(walker);
      expect(hands.held).toBeNull();
    }
  });
  it("points into the vehicle", () => {
    for (const [id, { at, out }] of Object.entries(FILLERS)) {
      const { fist, spot, along } = fillerOf(id as keyof typeof FILLERS, { x: 0, z: 0, heading: 0 }, 0);
      expect(spot).toEqual(at.map((v) => expect.closeTo(v)));
      expect(Math.hypot(...out)).toBeCloseTo(1, 1);
      expect((spot[0] - fist[0]) * along[0] + (spot[1] - fist[1]) * along[1] + (spot[2] - fist[2]) * along[2]).toBeGreaterThan(0.1);
    }
  });
});
