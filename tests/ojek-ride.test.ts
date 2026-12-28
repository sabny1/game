import { afterEach, describe, expect, it, vi } from "vitest";
import { bikeOut, carOut, isHere, useFleet } from "../src/game/fleet.ts";
import { createRandom, roadDistance, townGround } from "../src/game/layout.ts";
import { live, useWorld } from "../src/game/world.ts";
import { borrow, fitToRace, hasBike, hasCar, lentBy, stepLoans } from "../src/missions/loan.ts";
import { createRunner, placeRunner } from "../src/missions/run.ts";
import { PLACES, standNear, startFor } from "../src/ojek/places.ts";
import { besideBike, createFigure, drive, getOffBike, getOnBike, SEAT, wayTo } from "../src/ojek/play.ts";

describe("the driver of the town", () => {
  it("finds its places quickly once the town is there", () => {
    townGround();
    const began = performance.now();
    expect(PLACES()).toHaveLength(12);
    expect(performance.now() - began).toBeLessThan(2000);
  });
  it("comes to the pickup point and stops within reach, on the street all the way", () => {
    const random = createRandom(5);
    for (const to of PLACES().slice(0, 7)) {
      const from = startFor(to, random)!;
      expect(from, to.name).toBeTruthy();
      const way = wayTo(from, to);
      const runner = createRunner();
      let [time, last] = [0, placeRunner(way.track, runner)];
      let off = 0;
      while (!drive(way, runner, [], 1 / 30) && time < 120) {
        time += 1 / 30;
        const at = placeRunner(way.track, runner);
        expect(Math.hypot(at.x - last.x, at.z - last.z), to.name).toBeLessThan(0.75);
        if (roadDistance(at.x, at.z) > 0.1) off++;
        last = at;
      }
      expect(time, to.name).toBeLessThan(75);
      expect(off, to.name).toBe(0);
      // On the widest streets it stops a few steps away.
      expect(Math.hypot(last.x - to.x, last.z - to.z), to.name).toBeLessThan(8);
      expect(runner.speed).toBe(0);
    }
  });
  it("brakes for somebody who stands in the way", () => {
    const to = PLACES()[0]!;
    const way = wayTo(startFor(to, createRandom(9))!, to);
    const runner = createRunner();
    const middle = way.track.path.at(way.track.length / 2);
    const wall = { x: middle.x, z: middle.z, heading: middle.heading, halfWidth: 9, halfLength: 0.5 };
    for (let t = 0; t < 20; t += 1 / 30) drive(way, runner, [wall], 1 / 30);
    expect(runner.distance).toBeLessThan(way.track.length / 2 + 0.5);
  });
});

describe("getting on and off", () => {
  const bike = { x: 10, z: 20, heading: 0.7 };
  it("walks up from either side, sits, and gets off beside it", () => {
    for (const [x, z] of [[12, 22], [8, 18], [9, 23], [13, 17]] as const) {
      const f = createFigure({ x, z, heading: 0 });
      let time = 0;
      while (!getOnBike(f, bike, SEAT, 1 / 30) && time < 15) time += 1 / 30;
      expect(f.stage, `${x} ${z}`).toBe("sits");
      expect(time).toBeLessThan(9);
      while (!getOffBike(f, bike, SEAT, 1 / 30) && time < 25) time += 1 / 30;
      expect(f.stage).toBe("leaves");
      const spot = besideBike(bike, SEAT, f.side);
      expect(Math.hypot(f.x - spot.x, f.z - spot.z)).toBeLessThan(0.01);
    }
  });
});

describe("a vehicle on loan", () => {
  afterEach(() => vi.restoreAllMocks());
  it("is there for whoever has none, and goes back once they are on foot and done", () => {
    let now = 10_000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    useFleet.setState({ bike: null, car: null, lentBike: null, lentCar: null });
    Object.assign(live.ride, { x: 4000, z: 4000 });
    Object.assign(live.car, { x: 4000, z: 4000 });
    useWorld.setState({ mode: "walking" });
    const spot = standNear({ x: 111.6, z: -311.4 })!;
    Object.assign(live.walker, { x: spot.x, z: spot.z });
    expect(hasBike() || hasCar() || fitToRace()).toBe(false);
    expect(borrow("matic", "Mbak Sari", spot)).toBe(true);
    expect(borrow("coupe", "Budi", spot)).toBe(true);
    expect(hasBike() && hasCar() && fitToRace()).toBe(true);
    expect(roadDistance(live.ride.x, live.ride.z)).toBeLessThan(0);
    expect(lentBy("bike")).toBe("Mbak Sari");
    // Not while the mission runs, and not from under them.
    now += 60_000;
    expect(stepLoans(true)).toBeNull();
    useWorld.setState({ mode: "driving" });
    now += 60_000;
    // The scooter stays as well, as long as they are on their way somewhere.
    expect(stepLoans(false)).toBeNull();
    expect(carOut()).toBe("coupe");
    useWorld.setState({ mode: "walking" });
    now += 7_000;
    expect([stepLoans(false)?.from, stepLoans(false)?.from].sort()).toEqual(["Budi", "Mbak Sari"]);
    expect(bikeOut() ?? carOut()).toBeNull();
    expect(isHere(live.ride) || isHere(live.car)).toBe(false);
  });
});
