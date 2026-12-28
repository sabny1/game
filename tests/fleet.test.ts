import { beforeEach, expect, it } from "vitest";
import { changeTuning, PARTS } from "../src/game/car-parts.ts";
import { BASES } from "../src/game/bases.ts";
import { carOut, bikeOut, giveBack, has, isHere, lend, mine, NOWHERE, openFleet, parseFleet, recount, SALE, settle, takeOut, useFleet } from "../src/game/fleet.ts";
import { FILLERS } from "../src/game/hands.ts";
import { roadDistance } from "../src/game/layout.ts";
import { usePerks } from "../src/game/perks.ts";
import { restingOn, stageAt } from "../src/game/stage.ts";
import { BIKES, CARS } from "../src/game/vehicles.ts";
import { live, useWorld } from "../src/game/world.ts";

beforeEach(() => {
  usePerks.setState({ developer: false });
  changeTuning({ owned: 0, fit: {} });
  useFleet.setState({ bike: null, car: null, lentBike: null, lentCar: null });
  useWorld.setState({ mode: "walking" });
  live.duty = false;
  live.board = null;
  settle();
});

it("sells every vehicle once, under a number that no part of a car has", () => {
  expect(SALE.map(({ id }) => id).sort()).toEqual([...Object.keys(BIKES), ...Object.keys(CARS)].sort());
  const numbers = [...SALE.map(({ part }) => part), ...PARTS.map(({ id }) => id)];
  expect(new Set(numbers).size).toBe(numbers.length);
  for (const n of numbers) expect(n >= 0 && n < 52).toBe(true);
  for (const { id } of SALE) expect(FILLERS[id]).toBeDefined();
});

it("starts with nothing, and brings out what was bought", () => {
  expect(mine("bike").length + mine("car").length).toBe(0);
  expect(isHere(live.ride) || isHere(live.car)).toBe(false);
  expect(takeOut("sport")).toBe(false);
  changeTuning({ owned: (1 << 21) | (1 << 24) });
  recount(true);
  expect([bikeOut(), carOut()]).toEqual(["sport", "hatch"]);
  expect([live.ride.spec.id, live.car.spec.id]).toEqual(["sport", "hatch"]);
  expect(isHere(live.ride) && isHere(live.car)).toBe(true);
  // The chain knows better than the browser.
  changeTuning({ owned: 0 });
  recount(true);
  expect(isHere(live.ride) || isHere(live.car)).toBe(false);
});

it("lends a car for a mission, and the own one is where it was", () => {
  changeTuning({ owned: 1 << 27 });
  takeOut("sedan", { x: 100, z: 200, heading: 1 });
  expect(lend("coupe", { x: 10, z: 20, heading: 0 })).toBe(true);
  expect(live.car).toMatchObject({ x: 10, z: 20, spec: { id: "coupe" } });
  useWorld.setState({ mode: "driving" });
  expect(giveBack("car")).toBe(false);
  useWorld.setState({ mode: "walking" });
  expect(giveBack("car")).toBe(true);
  expect(live.car).toMatchObject({ x: 100, z: 200, spec: { id: "sedan" } });
  lend("bebek", { x: 1, z: 2, heading: 0 });
  giveBack("bike");
  expect(live.ride.x).toBe(NOWHERE.x);
});

it("gives a developer everything, and a new player nothing", () => {
  openFleet("GNEW");
  settle();
  expect([mine("bike"), mine("car"), bikeOut(), carOut(), isHere(live.ride), isHere(live.car)]).toEqual([[], [], null, null, false, false]);
  usePerks.setState({ developer: true });
  expect(SALE.every(({ id }) => has(id))).toBe(true);
  expect([bikeOut(), carOut()]).toEqual(["twin", "coupe"]);
});

it("reads only what makes sense", () => {
  for (const text of [null, "", "{", "3"]) expect(parseFleet(text)).toBeNull();
  expect(parseFleet('{"legacy":1,"bike":"tank","car":"volt","lentBike":"bebek"}')).toEqual({ bike: null, car: "volt", lentBike: "bebek" });
});

it("has its bases where wheels can go", () => {
  expect(new Set(BASES.map(({ bike }) => `${Math.round(bike.x)},${Math.round(bike.z)}`)).size).toBe(BASES.length);
  for (const { bike, name } of BASES) expect(roadDistance(bike.x, bike.z), name).toBeLessThan(0.1);
});

it("seats the rider on every motorbike", () => {
  for (const bike of Object.keys(BIKES) as (keyof typeof BIKES)[]) {
    const s = stageAt("ride", 1, false, { ground: 0, bike });
    expect(s.hip).toBeGreaterThan(0.7);
    expect(s.hip).toBeLessThan(1.02);
    expect(Math.abs(s.hands[0]!.z)).toBeGreaterThan(0.15);
    expect(restingOn(bike)[1]).toBeGreaterThan(0.7);
  }
});
