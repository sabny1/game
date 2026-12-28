import { describe, expect, it } from "vitest";
import { createCar, rollCar } from "../src/game/car.ts";
import { bikeSpec, changeTuning, type Fit, owns, parseTuning, partOf, PARTS, SLOTS, tuned, withPart } from "../src/game/car-parts.ts";
import { BIKES, COUPE, KELUD, KUTILANG, VOLT } from "../src/game/vehicles.ts";

const press = (gas: boolean, brake = false, steer = 0) => ({ gas, brake, steer, stick: null, sprint: false, jump: false }) as never;
/** Speed after so many seconds on the gas, and metres to stop from 30 m/s. */
function drive(fit: Fit, spec = COUPE) {
  const car = createCar({ x: 0, z: 0, heading: 0, spec: tuned(spec, fit) });
  for (let t = 0; t < 40; t += 0.008) rollCar(car, press(true), 0.008);
  const top = car.speed;
  Object.assign(car, { x: 0, z: 0, speed: 30, slide: 0, spin: 0 });
  for (let t = 0; t < 10 && car.speed > 0.2; t += 0.008) rollCar(car, press(false, true), 0.008);
  return { top, stop: Math.hypot(car.x, car.z) };
}

describe("parts for the car", () => {
  it("each have a number of their own that the contract can hold, and a place", () => {
    expect(new Set(PARTS.map((p) => p.id)).size).toBe(PARTS.length);
    for (const { id, slot, price } of PARTS) expect(id < 52 && price > 0 && SLOTS.some((s) => s.slot === slot)).toBe(true);
  });
  it("do what the shelf says", () => {
    for (const spec of [COUPE, VOLT]) {
      const plain = drive({}, spec);
      const [sport, race] = [drive({ engine: 0 }, spec), drive({ engine: 1 }, spec)];
      expect(sport.top).toBeGreaterThan(plain.top * 1.03);
      expect(race.top).toBeGreaterThan(sport.top * 1.03);
      expect(drive({ brakes: 5, tyres: 3 }, spec).stop).toBeLessThan(plain.stop * 0.95);
    }
    expect(tuned(COUPE, { tyres: 4 }).grip[1]).toBeLessThan(COUPE.grip[1]);
    expect(tuned(COUPE, {})).toEqual(COUPE);
  });
  it("bore an engine out for more pull and more thirst, but never a battery", () => {
    const [plain, wide] = [COUPE, tuned(COUPE, { bore: 33 })];
    expect(wide.pull).toBeCloseTo(plain.pull * 1.32);
    expect(wide.tank.perKm).toBeGreaterThan(plain.tank.perKm * 1.4);
    expect(drive({ bore: 33 }).top).toBeGreaterThan(drive({}).top * 1.04);
    expect(tuned(VOLT, { bore: 33 })).toEqual(VOLT);
    changeTuning({ owned: withPart(0, 35), fit: { bikeBore: 35 } });
    expect(bikeSpec("bebek").top).toBeCloseTo(BIKES.bebek.top * 1.08);
    changeTuning({ owned: 0, fit: {} });
  });
  it("counts more than thirty-two of them", () => {
    expect(owns(withPart(withPart(0, 42), 3), 42)).toBe(true);
    expect(owns(withPart(0, 42), 10)).toBe(false);
    expect(withPart(withPart(0, 42), 42)).toBe(2 ** 42);
  });
  it("leave each sports car its own strength", () => {
    expect(drive({}, KELUD).top).toBeGreaterThan(drive({}).top * 1.1);
    expect(KUTILANG.grip[0]).toBeGreaterThan(KELUD.grip[0]);
    expect(drive({}, KUTILANG).stop).toBeLessThan(drive({}).stop);
  });
  it("only come from the shelf, in their own place, and paid", () => {
    const read = (fit: object, owned: unknown) => parseTuning(JSON.stringify({ fit, owned }));
    expect(read({ engine: 1, tyres: 2 }, 0b110)).toEqual({ fit: { engine: 1, tyres: 2 }, owned: 0b110 });
    expect(read({ engine: 1, tyres: 1, brakes: 99 }, 0b1).fit).toEqual({});
    expect(parseTuning("nonsense")).toEqual({ fit: {}, owned: 0 });
    expect(partOf(undefined)).toBeNull();
  });
});
