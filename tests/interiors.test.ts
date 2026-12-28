// Behind the front doors: who gets in, and that every room can be reached on foot and nobody gets out through a wall.
import { beforeEach, expect, it } from "vitest";
import { useAccount } from "../src/account/account.ts";
import { offerNow } from "../src/game/errands.ts";
import { atBed, atFrontDoor, entrance, type Inside, insideBoxes, insideFloor, insideOf, INSIDES, insideSeats, insideStorey, insideWalls, kindOf } from "../src/game/interiors.ts";
import { inMuseum } from "../src/game/museum.ts";
import { clearWay, place } from "../src/game/walk.ts";
import { live, useWorld } from "../src/game/world.ts";
import { doorOf, frontAt, goInside } from "../src/online/doors.ts";
import { HOMES, VILLA } from "../src/online/homes.ts";
import { usePurse } from "../src/online/purse.ts";

const [ME, OTHER] = ["GME", "GOTHER"];
beforeEach(() => {
  usePurse.setState({ deeds: new Map() });
  useAccount.setState({ address: ME, kind: "wallet" });
  useWorld.setState({ mode: "walking", away: false, inside: null, travelling: false });
});

const STEP = 0.2;
const RADIUS = 0.24;
/** Every spot one can walk to from the front door, on both floors. */
function reach(inside: Inside) {
  const start = { ...entrance(inside), storey: 0 };
  const free = (p: { x: number; z: number }, storey: number) =>
    !insideBoxes(inside, storey).some((b) => Math.abs(p.x - b.x) < b.halfWidth + RADIUS && Math.abs(p.z - b.z) < b.halfLength + RADIUS);
  const seen = new Set(["0,0,0"]);
  const spots = [start];
  const open: [number, number, number][] = [[0, 0, 0]];
  for (const [i, k, storey] of open) {
    const from = { x: start.x + i * STEP, z: start.z + k * STEP };
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const to = { x: from.x + di * STEP, z: from.z + dk * STEP };
      if (Math.abs(to.x - inside.x) > 12 || Math.abs(to.z - inside.z) > 12) return null;
      if (!free(to, storey) || clearWay(from, to, insideWalls(inside, storey), RADIUS) < 1) continue;
      const next = insideStorey(inside, { ...to, storey });
      const key = `${i + di},${k + dk},${next}`;
      if (seen.has(key)) continue;
      seen.add(key);
      spots.push({ ...to, heading: 0, storey: next });
      open.push([i + di, k + dk, next]);
    }
  }
  return spots;
}

it.each(INSIDES.map((inside) => [inside.kind, inside] as const))("lets the owner walk through the whole %s house and not out of it", (_, inside) => {
  const spots = reach(inside);
  expect(spots).not.toBeNull();
  expect(insideOf(inside)).toBe(inside);
  expect(inMuseum(inside)).toBe(false);
  expect(atFrontDoor(inside, spots![0]!)).toBe(true);
  for (const bed of inside.plan.beds) expect(spots!.some((p) => atBed({ ...inside, plan: { ...inside.plan, beds: [bed] } }, p)), `bed ${bed}`).toBe(true);
  const seats = insideSeats().filter((seat) => insideOf(seat) === inside);
  expect(seats).toHaveLength(inside.plan.seats.length);
  for (const seat of seats) expect(spots!.some((p) => p.storey === seat.storey && Math.hypot(p.x - seat.x, p.z - seat.z) < 1.25), `seat ${seat.x - inside.x} ${seat.z - inside.z}`).toBe(true);
  // Nearly all of the floor, so no room is cut off.
  for (const storey of inside.plan.stair ? [0, 1] : [0]) {
    const area = spots!.filter((p) => p.storey === storey).length * STEP * STEP;
    expect(area / (4 * inside.plan.half[0]! * inside.plan.half[1]!)).toBeGreaterThan(0.4);
  }
});

it("rises evenly on the stairs", () => {
  const inside = INSIDES[2]!;
  const [x0, top, x1, foot] = inside.plan.stair as [number, number, number, number];
  let [last, storey] = [insideFloor({ x: inside.x + (x0 + x1) / 2, z: inside.z + foot + 0.05, storey: 0 })!, 0];
  for (let z = foot; z > top - 0.3; z -= 0.05) {
    const p = { x: inside.x + (x0 + x1) / 2, z: inside.z + z, storey };
    storey = insideStorey(inside, p);
    const high = insideFloor({ ...p, storey })!;
    expect(Math.abs(high - last)).toBeLessThan(0.08);
    last = high;
  }
  expect(storey).toBe(1);
});

it("gives every house for sale a front door of its own and the right kind of rooms", () => {
  const kinds = new Set<string>();
  for (const home of HOMES) {
    if (home.id === VILLA) continue;
    expect(home.front, `${home.id}`).toBeDefined();
    const [a, b] = home.front!;
    const at = { x: (a.x + b.x) / 2 + Math.sin(home.heading) * 0.8, z: (a.z + b.z) / 2 + Math.cos(home.heading) * 0.8 };
    expect(frontAt(at)?.id).toBe(home.id);
    kinds.add(kindOf(home));
  }
  expect([...kinds].sort()).toEqual(["family", "small", "tall"]);
});

it("opens the front door for the wallet with the deed only", () => {
  const home = HOMES.find(({ id }) => id !== VILLA)!;
  const [a, b] = home.front!;
  place(live.walker, { x: (a.x + b.x) / 2 + Math.sin(home.heading) * 0.8, z: (a.z + b.z) / 2 + Math.cos(home.heading) * 0.8, heading: home.heading });
  expect(doorOf(live.walker)).toBeNull();
  expect(goInside(home.id)).toBe(false);
  usePurse.setState({ deeds: new Map([[home.id, { owner: OTHER, name: "Other" } as never]]) });
  expect(doorOf(live.walker)).toEqual({ id: "private", text: "This house is private" });
  expect(goInside(home.id)).toBe(false);
  usePurse.setState({ deeds: new Map([[home.id, { owner: ME, name: "Me" } as never]]) });
  expect(doorOf(live.walker)?.id).toBe("door");
  useAccount.setState({ kind: "guest" });
  expect(goInside(home.id)).toBe(false);
  useAccount.setState({ kind: "wallet" });
  expect(goInside(home.id)).toBe(true);
});

it("offers the way out at the door and sleep at the bed", () => {
  const inside = INSIDES[0]!;
  place(live.walker, entrance(inside));
  useWorld.setState({ away: true, inside: 1 });
  expect(offerNow()?.id).toBe("outside");
  const [x, z] = inside.plan.beds[0]!;
  place(live.walker, { x: inside.x + x! - 1.2, z: inside.z + z! + 1.3, heading: 0 });
  expect(offerNow()?.id).toBe("sleep");
});
