import { RIYADI } from "../src/game/avenue.ts";
import { WATER_BARRIERS, waterBarriers } from "../src/game/barriers.ts";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  contains,
  createBarriers,
  createPath,
  createRandom,
  forward,
  guide,
  isGreen,
  KEDAI,
  keepOnRoad,
  LANDMARKS,
  nearestOn,
  PARKING,
  planRoutes,
  planTown,
  type Point,
  roadDistance,
  ROADS,
  SIGNALS,
  SPAWN,
  townGround,
} from "../src/game/layout.ts";
import { stepCar } from "../src/game/car.ts";
import { createRide, type Obstacle, RIDER_RADIUS, stepRide } from "../src/game/ride.ts";
import { overlap, planCars, stepTraffic } from "../src/game/drive.ts";
import { createPace, firstLevel, LEVELS } from "../src/game/pace.ts";
import { fromPark, PARKS } from "../src/game/parks.ts";
import { inChannel } from "../src/game/river.ts";
import { canReach, clearWay, createWalker, curbside, groundAt, noWalls, place, planWalls, type Steps, stepWalk, stroll as turn } from "../src/game/walk.ts";
import { arrival, atCounter, cafeWalls, carBay, freeBay, fromCafe, inHall, inYard, MOST_ARRIVALS, onPlot, orderSpot } from "../src/game/cafe.ts";
import { clockText, hourNow, setClock, startClock, sunAt } from "../src/game/clock.ts";
import { fromHome, garageSpot, homeWalls, indoors, onDrive } from "../src/game/home.ts";
import { reachable, wayToGoal } from "../src/ui/way.ts";
import { atBase, BASES } from "../src/game/bases.ts";
import { giveBack, isHere, useFleet } from "../src/game/fleet.ts";
import { usePerks } from "../src/game/perks.ts";
import { canEnter, closeMap, getOff, goToCounter, leaveCounter, live, openMap, setPin, startOut, useWorld } from "../src/game/world.ts";

import { TUNE } from "../src/game/tuning.ts";

const DT = 1 / 60;
/** As the owner of the villa, with a motorbike and a car of their own in the garage. */
function startAtVilla() {
  usePerks.setState({ developer: true });
  useFleet.setState({ bike: "twin", car: "coupe" });
  startOut("villa");
  // The streets around it are there at once here.
  useWorld.setState({ travelling: false });
}
const idle = { steer: 0, side: 0, gas: false, brake: false, run: false, jump: false };
const onRoad = (p: { x: number; z: number }) => roadDistance(p.x, p.z) <= 0.01;
/** A point every few metres along every street. */
const everywhere = (step: number) =>
  ROADS.flatMap(({ path }) => Array.from({ length: Math.floor(path.length / step) + 1 }, (_, i) => path.at(i * step)));
const town = planTown();
const walls = planWalls();
/** Metres to the nearest wall around a point. */
const wallGap = ({ x, z }: { x: number; z: number }) =>
  Math.min(...walls.near(x, z).map((wall) => {
    const p = nearestOn(wall, x, z);
    return Math.hypot(p.x - x, p.z - z);
  }));

describe("map of Malang", () => {
  it("is at full scale: distances match the real ones", () => {
    // Measured on the map between the Tugu and each building, in metres.
    const { tugu, station, church, cityHall } = LANDMARKS;
    const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
    expect(gap(tugu, station)).toBeGreaterThan(310);
    expect(gap(tugu, station)).toBeLessThan(350);
    expect(gap(tugu, church)).toBeGreaterThan(500);
    expect(gap(tugu, church)).toBeLessThan(550);
    expect(gap(tugu, cityHall)).toBeLessThan(130);
  });

  it("leaves no building standing in the middle of a road", () => {
    for (const b of town.buildings) expect(roadDistance(b.x, b.z)).toBeGreaterThan(-0.6);
  });

  it("keeps garden walls off the road", () => {
    for (const { ax, az, bx, bz } of town.fences) expect(roadDistance((ax + bx) / 2, (az + bz) / 2)).toBeGreaterThan(1);
  });

  it("keeps the coffee shop's plot free", () => {
    for (const b of town.buildings) {
      if (Math.hypot(b.x - KEDAI.x, b.z - KEDAI.z) > 150) continue;
      for (let x = -12; x <= 18; x += 3) for (let z = -33; z <= 6; z += 3) if (contains(b.points, KEDAI.x + x, KEDAI.z + z)) throw new Error(`a ${b.style} stands on the plot`);
    }
    expect([...town.trees, ...town.shrubs, ...town.lamps].filter((spot) => onPlot(spot))).toEqual([]);
  });

  // The raw extract is not in the repository; npm run map:fetch downloads it.
  it.skipIf(!existsSync("assets/source/osm/malang.json"))("carries no business names", () => {
    // Whatever is called something on the map without being a street, river or public landmark.
    const { elements } = JSON.parse(readFileSync("assets/source/osm/malang.json", "utf8")) as { elements: { tags?: Record<string, string> }[] };
    const businesses = elements.flatMap(({ tags }) =>
      tags?.name && (tags.shop || tags.amenity || tags.tourism || tags.office || tags.building) && !tags.highway ? [tags.name] : [],
    );
    expect(businesses.length).toBeGreaterThan(300);
    const written = new Set(readFileSync("src/game/malang-map.json", "utf8").match(/"[^"]*"/g)!.map((text) => text.slice(1, -1)));
    expect(businesses.filter((name) => written.has(name))).toEqual([]);
  });

  it("keeps traffic on the road", () => {
    const routes = planRoutes();
    expect(routes.length).toBeGreaterThan(8);
    for (const { path } of routes) for (let d = 0; d < path.length; d += 2) expect(onRoad(path.at(d))).toBe(true);
  });

  it("never lets cars drive through each other for long, nor get stuck", () => {
    const cars = planCars(165);
    const from = cars.map(({ distance }) => distance);
    let time = 0;
    let looks = 0;
    let hits = 0;
    for (let i = 0; i < 30 * 90; i++) {
      stepTraffic(cars, [], (time += 1 / 30), 1 / 30);
      if (i % 15 || time < 10) continue;
      looks++;
      cars.forEach((a, k) => {
        for (const b of cars.slice(k + 1)) if (Math.abs(a.body.x - b.body.x) < 9 && Math.abs(a.body.z - b.body.z) < 9 && overlap(a.body, b.body)) hits++;
      });
    }
    // Over two hundred cars. On a tight merge two of them may still brush for a moment.
    expect(hits / looks).toBeLessThan(0.05);
    expect(cars.filter(({ waited }) => waited > 40)).toHaveLength(0);
    expect(cars.reduce((sum, car, i) => sum + car.distance - from[i]!, 0) / cars.length / 90).toBeGreaterThan(4);
  });

  it("lets queues dissolve again, also after many minutes", () => {
    // At the Tugu a scooter and a car once waited for each other, with thirty cars behind them.
    const cars = planCars(165);
    const still = cars.map(() => 0);
    let longest = 0;
    for (let i = 0; i < 12 * 60 * 9; i++) {
      stepTraffic(cars, [], i / 12, 1 / 12);
      cars.forEach((car, k) => {
        still[k] = car.speed > 1 ? 0 : still[k]! + 1 / 12;
        longest = Math.max(longest, still[k]!);
      });
    }
    expect(longest).toBeLessThan(90);
  }, 60_000);

  it("makes drivers stop for someone standing in the road", () => {
    const cars = planCars(165).slice(0, 1);
    const [car] = cars;
    const at = car!.route.path.at(car!.distance + 25);
    const person = { ...at, halfWidth: 0.4, halfLength: 0.4 };
    let time = 0;
    for (let i = 0; i < 30 * 30; i++) {
      stepTraffic(cars, [person], (time += 1 / 30), 1 / 30);
      expect(overlap(car!.body, person)).toBe(false);
    }
  });

  it("never gives two crossing directions a green light together", () => {
    for (const junction of new Set(SIGNALS.map((s) => s.junction))) {
      const lights = SIGNALS.filter((s) => s.junction === junction);
      const seen = new Set<number>();
      for (let t = 0; t < 120; t += 0.25) {
        const phases = new Set(lights.filter((s) => isGreen(s, t)).map((s) => s.phase));
        expect(phases.size).toBeLessThanOrEqual(1);
        phases.forEach((phase) => seen.add(phase));
      }
      expect(seen.size).toBe(new Set(lights.map((s) => s.phase)).size);
    }
  });
});

describe("road sign", () => {
  it("leads a driver who follows it to the shop, from every part of town", () => {
    const starts = everywhere(60).filter((_, i) => i % 110 === 0);
    for (const start of starts) {
      const p = keepOnRoad(start, RIDER_RADIUS);
      for (let steps = 0; steps < 4000; steps++) {
        const { distance, heading } = guide(p, false, 5);
        if (distance < 6) break;
        const ahead = forward(heading);
        Object.assign(p, keepOnRoad({ x: p.x + ahead.x, z: p.z + ahead.z }, RIDER_RADIUS));
      }
      expect(Math.hypot(p.x - PARKING.x, p.z - PARKING.z), `from ${start.x.toFixed()},${start.z.toFixed()}`).toBeLessThan(10);
    }
  });
});

describe("riding", () => {
  it("never leaves the road, however wildly it is driven", () => {
    const ride = createRide();
    let off = -Infinity;
    for (let i = 0; i < 20_000; i++) {
      stepRide(ride, { steer: Math.sin(i / 37) * 1.4, gas: i % 900 < 800, brake: i % 900 > 850 }, [], DT);
      off = Math.max(off, roadDistance(ride.x, ride.z));
    }
    expect(off).toBeLessThan(0);
    expect(Number.isFinite(ride.speed)).toBe(true);
  });

  it("stops at a parked car instead of passing through", () => {
    const ride = createRide();
    const ahead = forward(ride.heading);
    const car: Obstacle = { x: ride.x + ahead.x * 20, z: ride.z + ahead.z * 20, heading: ride.heading, halfWidth: 1, halfLength: 2 };
    for (let i = 0; i < 300; i++) stepRide(ride, { steer: 0, gas: true, brake: false }, [car], DT);
    expect((car.x - ride.x) * ahead.x + (car.z - ride.z) * ahead.z).toBeGreaterThan(2);
  });
});

describe("getting off", () => {
  it("works anywhere on the road and never puts you inside a wall", () => {
    let [tried, pavement] = [0, 0];
    for (const [i, at] of everywhere(9).entries()) {
      if (i % 5 !== 0 || !onRoad(at)) continue;
      const { scooter, person } = curbside({ ...at, heading: 1 });
      tried++;
      if (groundAt(person) > 0) pavement++;
      if (roadDistance(scooter.x, scooter.z) > 0.01) throw new Error(`scooter off the road at ${at.x},${at.z}`);
      if (town.buildings.some((b) => Math.hypot(b.x - person.x, b.z - person.z) < 40 && contains(b.points, person.x, person.z))) {
        throw new Error(`inside a building at ${at.x},${at.z}`);
      }
    }
    // Some lanes are so tight that you can only stand on the lane itself.
    expect(pavement / tried).toBeGreaterThan(0.8);
  });

  it("starts the game on the yard of the coffee shop, within reach of both vehicles", () => {
    const walls = planWalls();
    for (let n = 0; n < MOST_ARRIVALS; n++) {
      const at = arrival(n);
      expect(inYard(at)).toBe(true);
      // Straight to the motorbike and to the door of the car.
      for (const goal of [freeBay(), { x: carBay().x + 0.4, z: carBay().z + 1.6 }]) expect(clearWay(at, goal, walls, 0.3)).toBe(1);
    }
    usePerks.setState({ developer: false });
    startOut();
    // Nobody is given a vehicle.
    expect(inYard(live.walker) && !isHere(live.ride) && !isHere(live.car)).toBe(true);
    expect(canEnter(live.walker) || canReach(live.walker, live.ride)).toBe(false);
    // Those who drive for Kera Ride may borrow a motorbike, somewhere else in town.
    const { bike } = BASES[0]!;
    expect(Math.hypot(bike.x - live.walker.x, bike.z - live.walker.z)).toBeGreaterThan(50);
    Object.assign(live.walker, { x: bike.x, z: bike.z + 1 });
    expect(atBase()).toBeNull();
    usePerks.setState({ driver: true });
    expect(atBase()?.id).toBe("borrow");
    atBase()!.run();
    expect(isHere(live.ride) && canReach(live.walker, live.ride)).toBe(true);
    expect(live.ride.spec.id).toBe("bebek");
    expect(giveBack("bike")).toBe(true);
    expect(isHere(live.ride)).toBe(false);
    usePerks.setState({ driver: false });
  });

  it("can start at the villa, with the scooter in the garage", () => {
    startAtVilla();
    expect(indoors(live.walker)).toBe(true);
    expect(onDrive(live.ride)).toBe(true);
    expect(wallGap(live.walker)).toBeGreaterThan(0.3);
    // The scooter is behind a wall until you walk through the garage door.
    expect(canReach(live.walker, live.ride)).toBe(false);
  });

  /** Walks towards each spot in the house in turn; false when something is in the way. */
  const follow = (spots: [number, number][]) =>
    spots.every(([x, z]) => {
      const goal = fromHome(x, z);
      for (let i = 0; i < 900; i++) {
        const [dx, dz] = [goal.x - live.walker.x, goal.z - live.walker.z];
        if (Math.hypot(dx, dz) < 0.2) return true;
        live.walker.heading = Math.atan2(-dx, -dz);
        stepWalk(live.walker, { ...idle, gas: true }, walls, [], [], DT);
      }
      return false;
    });

  it("lets you walk to the garage through the kitchen, out of the front door, and to the pool", () => {
    startAtVilla();
    expect(follow([[-3.4, -0.4], [4.2, -2.4], [6.2, -1.2], [10.1, -0.8], [10.1, 1.9], [8, 2.2]])).toBe(true);
    expect(canReach(live.walker, live.ride)).toBe(true);
    expect(canEnter(live.walker)).toBe(true);
    startAtVilla();
    expect(follow([[-3.4, 0], [1.6, 2], [1.7, 7.5], [1.8, 16], [2, 19]])).toBe(true);
    startAtVilla();
    expect(follow([[-3.5, 0], [-3.5, -4.7], [-5.9, -4.9], [-5.9, -9.2]])).toBe(true);
    // Nobody walks into the water, or through the wall between hall and garage.
    expect(follow([[-5.9, -12]])).toBe(false);
    startAtVilla();
    expect(follow([[-3.4, 0], [2.6, 0.2], [6.5, 3]])).toBe(false);
  });

  it("climbs the stairs, keeps to the upper floor, and comes down again", () => {
    startAtVilla();
    const ground = groundAt(live.walker);
    expect(follow([[-3.4, 0], [3, 3], [3, 4.9], [4.3, 4.8], [4.3, -1.2]])).toBe(true);
    expect(live.walker.storey).toBe(1);
    expect(groundAt(live.walker) - ground).toBeCloseTo(3.3, 1);
    // Into the bedroom, bath, studio and guest room, and out to the balcony.
    expect(follow([[1.5, -4.9], [1.5, -7.2], [-7.1, -7.2], [-7.1, -4.6], [-4.2, -3.4], [-3.6, -0.4], [-3.9, -0.1], [-3.9, 2.6]])).toBe(true);
    expect(follow([[-3.9, -0.2], [-3.5, -1.5], [-2.6, -2.7], [-1, -2.7], [2, -2.9], [6.4, -2.9], [6.6, -4.2]])).toBe(true);
    expect(follow([[6.4, -2.9], [4.2, -2.8], [4.2, -1.1], [6, -1.1], [6.2, 1]])).toBe(true);
    // The garage below is out of reach, and the balustrade holds.
    expect(canEnter(live.walker) || canReach(live.walker, live.ride)).toBe(false);
    expect(follow([[6.6, -1.1], [4.3, -1.1], [4.3, 4.9]])).toBe(true);
    expect(live.walker.storey).toBe(0);
    expect(groundAt(live.walker)).toBeCloseTo(ground, 2);
  });

  it("cannot walk through a wall or an open door, however hard one tries", () => {
    const random = createRandom(7);
    const crosses = (p: Point, q: Point, w: { ax: number; az: number; bx: number; bz: number }) => {
      const side = (a: Point, b: Point, c: Point) => Math.sign((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
      const [a, b] = [{ x: w.ax, z: w.az }, { x: w.bx, z: w.bz }];
      return side(p, q, a) !== side(p, q, b) && side(a, b, p) !== side(a, b, q);
    };
    for (const [walls, start] of [[homeWalls(), fromHome(1.4, -1)], [cafeWalls(), fromCafe(0, 2)]] as const) {
      const walker = place(createWalker(), { ...start, heading: 0 });
      for (let i = 0; i < 60 * 60; i++) {
        // A new direction every half second, always running and often jumping; back inside every ten.
        if (i % 600 === 0) place(walker, { ...start, heading: 0 });
        if (i % 30 === 0) walker.heading = random() * Math.PI * 2;
        const before = { x: walker.x, z: walker.z };
        stepWalk(walker, { ...idle, gas: true, run: true, jump: i % 50 < 5 }, planWalls(), [], [], DT);
        expect(walls.some((wall) => crosses(before, walker, wall))).toBe(false);
      }
    }
  });

  it("rides out of the garage onto the lane, and no further than the street", () => {
    startAtVilla();
    let reached = false;
    for (let i = 0; i < 1200; i++) {
      stepRide(live.ride, { steer: 0, gas: live.ride.speed < 3, brake: false }, [], DT);
      reached ||= onRoad(live.ride);
      if (!onRoad(live.ride) && !onDrive(live.ride)) throw new Error(`off the drive at ${live.ride.x},${live.ride.z}`);
    }
    expect(reached).toBe(true);
  });

  it("drives the car out of the garage as well", () => {
    startAtVilla();
    let reached = false;
    for (let i = 0; i < 900; i++) {
      stepCar(live.car, { steer: 0, gas: live.car.speed < 4, brake: false }, [], DT);
      reached ||= onRoad(live.car);
      if (!onRoad(live.car) && !onDrive(live.car)) throw new Error(`off the drive at ${live.car.x},${live.car.z}`);
    }
    expect(reached).toBe(true);
  });

  it("leaves the way from house to shop open", () => {
    planTown();
    const { distance } = guide(garageSpot());
    expect(distance).toBeGreaterThan(900);
    expect(distance).toBeLessThan(2600);
  });
});

describe("walking", () => {
  it("never walks into a building, from anywhere in town", () => {
    const starts = everywhere(100).filter((_, i) => i % 30 === 0);
    let travelled = 0;
    for (const [n, start] of starts.entries()) {
      const walker = Object.assign(createWalker(), curbside(start).person);
      for (let i = 0; i < 900; i++) {
        stepWalk(walker, { ...idle, steer: Math.sin(i / 90 + n) * 0.8, gas: true, run: i % 500 > 250 }, walls, [], [], DT);
        if (i % 10 !== 0) continue;
        const inside = town.buildings.find(
          (b) => b.style !== "canopy" && Math.abs(b.x - walker.x) < 60 && Math.abs(b.z - walker.z) < 60 && contains(b.points, walker.x, walker.z),
        );
        if (inside) throw new Error(`walked into a ${inside.style} at ${walker.x.toFixed(1)},${walker.z.toFixed(1)} from ${start.x.toFixed()},${start.z.toFixed()}`);
      }
      travelled += walker.travelled;
    }
    expect(travelled / starts.length).toBeGreaterThan(15);
  });

  /** Walks from place to place on the coffee shop's plot. */
  const stroll = (walker: ReturnType<typeof createWalker>, spots: [number, number][]) =>
    spots.every(([x, z]) => {
      const goal = fromCafe(x, z);
      for (let i = 0; i < 1500; i++) {
        const [dx, dz] = [goal.x - walker.x, goal.z - walker.z];
        if (Math.hypot(dx, dz) < 0.25) return true;
        walker.heading = Math.atan2(-dx, -dz);
        stepWalk(walker, { ...idle, gas: true }, walls, [], [], DT);
      }
      return false;
    });

  it("steps sideways, faces the way it goes, and runs faster than it walks", () => {
    const go = (keys: Partial<Steps>) => {
      const walker = createWalker();
      for (let i = 0; i < 60; i++) stepWalk(walker, { ...idle, ...keys }, noWalls, [], [], DT);
      return walker;
    };
    const right = go({ side: 1 });
    expect(right.x).toBeGreaterThan(TUNE.walk * 0.8);
    expect(right.heading).toBe(0);
    expect(right.facing).toBeCloseTo(-Math.PI / 2);
    expect(go({ gas: true }).z).toBeLessThan(-TUNE.walk * 0.8);
    expect(go({ gas: true, run: true }).z).toBeLessThan(go({ gas: true }).z * 1.8);
  });

  it("speeds up and slows down by degrees, and never goes faster in a bend", () => {
    const walker = createWalker();
    const speeds: number[] = [];
    for (let i = 0; i < 240; i++) {
      stepWalk(walker, { ...idle, gas: i < 180, side: i > 90 && i < 180 && i % 40 < 20 ? 1 : 0, run: true }, noWalls, [], [], DT);
      speeds.push(Math.hypot(walker.vx, walker.vz));
    }
    expect(Math.max(...speeds)).toBeLessThanOrEqual(TUNE.run + 0.001);
    expect(speeds[80]).toBeGreaterThan(TUNE.run * 0.95);
    speeds.slice(1).forEach((speed, i) => expect(Math.abs(speed - speeds[i]!)).toBeLessThan(1));
    expect(speeds.at(-1)).toBeLessThan(0.1);
  });

  it("goes round the free end of a wall without being thrown about", () => {
    const barriers = createBarriers();
    barriers.add({ ax: 0, az: 0, bx: 1, bz: 0 });
    for (let from = -0.4; from < 1.8; from += 0.05) {
      const walker = place(createWalker(), { x: from, z: -1.5, heading: 0 });
      for (let i = 0; i < 400; i++) {
        const [x, z] = [walker.x, walker.z];
        walker.heading = Math.atan2(-(1.2 - x), -(1.5 - z));
        stepWalk(walker, { ...idle, gas: true, run: i % 100 > 50 }, barriers, [], [], DT);
        expect(Math.hypot(walker.x - x, walker.z - z)).toBeLessThan(0.12);
        if (Math.hypot(1.2 - walker.x, 1.5 - walker.z) < 0.2) break;
      }
      expect(Math.hypot(1.2 - walker.x, 1.5 - walker.z)).toBeLessThan(0.25);
    }
  });

  it("jumps over half a metre high and lands again", () => {
    const walker = createWalker();
    let top = 0;
    for (let i = 0; i < 70; i++) {
      stepWalk(walker, { ...idle, jump: i < 3 }, noWalls, [], [], DT);
      top = Math.max(top, walker.lift);
    }
    expect(top).toBeGreaterThan(0.5);
    expect(top).toBeLessThan(0.8);
    expect(walker.lift).toBe(0);
  });

  it("keeps rivers off the roads, and people out of the water", () => {
    const { rivers } = planTown();
    expect(rivers.length).toBeGreaterThan(5);
    for (const river of rivers) for (const { x, z } of river.bank) expect(roadDistance(x, z)).toBeGreaterThan(2.5);
    const wet = (p: { x: number; z: number }) => rivers.some((river) => inChannel(river, p.x, p.z));
    for (const { bank } of rivers) {
      const [a, b] = [bank[0]!, bank[1]!];
      // Head for the water from both sides of the wall; the wrong side does not count.
      for (const side of [-1, 1]) {
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        const out = { x: (-(b.z - a.z) / length) * side, z: ((b.x - a.x) / length) * side };
        const start = { x: (a.x + b.x) / 2 + out.x * 1.2, z: (a.z + b.z) / 2 + out.z * 1.2 };
        if (wet(start)) continue;
        const walker = place(createWalker(), { ...start, heading: Math.atan2(out.x, out.z) });
        for (let i = 0; i < 90; i++) stepWalk(walker, { ...idle, gas: true, run: true }, planWalls(), [], [], DT);
        expect(wet(walker)).toBe(false);
      }
    }
  });

  it("keeps every street in town clear to ride", () => {
    const { walls, trees, shrubs, lamps, benches } = planTown();
    const things = [...trees, ...shrubs, ...lamps, ...benches];
    expect(things.filter(({ x, z }) => roadDistance(x, z) < 0.3)).toHaveLength(0);
    const blocked = new Set<string>();
    // Barriers stand in the middle of the road on purpose; the test after this one looks beside them.
    const wallKey = ({ ax, az, bx, bz }: { ax: number; az: number; bx: number; bz: number }) => [ax, az, bx, bz].join();
    const dividers = new Set(
      [...waterBarriers(), ...RIYADI.plastic.flatMap((row) => row.slice(1).map((b, i) => ({ ax: row[i]!.x, az: row[i]!.z, bx: b.x, bz: b.z })))].map(wallKey),
    );
    for (const [index, { path, name }] of ROADS.entries()) {
      for (let d = 0; d < path.length; d += 3) {
        const at = path.at(d);
        const hits = walls.near(at.x, at.z).filter((wall) => {
          const p = nearestOn(wall, at.x, at.z);
          return Math.hypot(p.x - at.x, p.z - at.z) < 0.7 && !dividers.has(wallKey(wall));
        });
        if (hits.length) blocked.add(`${index} ${name}`);
      }
    }
    // The path that ends at the back of the city hall.
    expect([...blocked].filter((street) => !street.startsWith("1688"))).toEqual([]);
  });

  it("leaves both halves of a divided road open beside its barriers", () => {
    const { solid } = planTown();
    for (const line of [...WATER_BARRIERS, ...RIYADI.plastic]) {
      const row = createPath([...line]);
      for (let d = 0; d <= row.length; d += 1.5) {
        const at = row.at(d);
        const right = { x: Math.cos(at.heading), z: -Math.sin(at.heading) };
        expect(solid(at.x, at.z, 0.3)).toBe(true);
        const sides = [-2.6, 2.6].map((s) => ({ x: at.x + right.x * s, z: at.z + right.z * s }));
        // A row along the kerb has its road on one side only.
        const lanes = sides.filter(({ x, z }) => roadDistance(x, z) < -0.8);
        expect(lanes.length).toBeGreaterThan(0);
        for (const { x, z } of lanes) expect(solid(x, z, 0.9)).toBe(false);
      }
    }
  });

  it("starts simple on weak graphics only", () => {
    expect(firstLevel("ANGLE (Intel, Intel(R) UHD Graphics (0x00004688) Direct3D11 vs_5_0 ps_5_0, D3D11)")).toBe(3);
    expect(firstLevel("Mali-G57 MC2")).toBe(3);
    expect(firstLevel("Adreno (TM) 619")).toBe(3);
    expect(firstLevel("ANGLE (NVIDIA, NVIDIA GeForce RTX 3050 6GB Laptop GPU Direct3D11)")).toBe(0);
    expect(firstLevel("Adreno (TM) 740")).toBe(0);
    expect(firstLevel("Apple GPU")).toBe(0);
  });

  it("trades picture for speed on slow machines, and takes it back on quick ones", () => {
    const pace = createPace(0);
    const run = (fps: number, seconds: number) => {
      for (let i = 0; i < fps * seconds; i++) pace.step(1 / fps);
      return pace.level;
    };
    expect(run(12, 10)).toBe(LEVELS.length - 1);
    expect(run(50, 60)).toBe(LEVELS.length - 1);
    expect(run(100, 200)).toBe(0);
    expect(run(30, 2)).toBe(1);
    // What was too much a moment ago is not tried again at once.
    expect(run(70, 30)).toBe(1);
  });

  it("has parks on the empty land, each with a way in from the street", () => {
    const { buildings, rivers, blocked } = planTown();
    const open = PARKS.filter((park) => park.kind !== "grove");
    expect(open.length).toBeGreaterThan(100);
    for (const park of open) {
      expect(buildings.some((b) => b.points.some((p) => Math.hypot(p.x - park.x, p.z - park.z) < park.radius))).toBe(false);
      expect(rivers.some((river) => river.bank.some((p) => Math.hypot(p.x - park.x, p.z - park.z) < park.radius))).toBe(false);
      for (let out = park.radius; out < park.path; out += 0.5) {
        const p = fromPark(park, 0, out);
        expect(blocked(p.x, p.z, 0.6)).toBe(false);
      }
      const gate = fromPark(park, 0, park.path);
      expect(roadDistance(gate.x, gate.z)).toBeLessThan(4.5);
    }
  });

  it("turns people round once at the end of the pavement", () => {
    const person = { distance: 9.9, speed: 1.2, facing: 1, loop: { length: 10 } };
    let turns = 0;
    for (let i = 0; i < 200; i++) {
      const before = person.speed;
      // Uneven frames are what used to trap them there.
      turn(person, i % 2 ? 0.05 : 0.008);
      if (before * person.speed < 0) turns++;
    }
    expect(turns).toBe(1);
    expect(person.distance).toBeLessThan(5);
    expect(person.facing).toBe(-1);
  });

  it("walks from the street to the till, but not behind the bar", () => {
    const walker = Object.assign(createWalker(), curbside({ ...PARKING, heading: Math.PI / 2 }).person);
    expect(atCounter(walker)).toBe(false);
    expect(stroll(walker, [[-4, 4], [-4, -4], [-3.5, -9.4]])).toBe(true);
    expect(atCounter(walker)).toBe(true);
    expect(stroll(walker, [[-3.5, -12]])).toBe(false);
  });

  it("walks from the parking yard through the side door, and on to the garden", () => {
    const walker = Object.assign(createWalker(), fromCafe(12, -3));
    expect(stroll(walker, [[6, -4.45], [2.4, -4.45], [-4, -8.6], [-9.3, -9.6], [-9.2, -16], [-9.6, -21]])).toBe(true);
  });

  it("parks in a free bay and gets off beside the scooter", () => {
    startAtVilla();
    useWorld.setState({ mode: "riding" });
    goToCounter();
    expect(inYard(live.ride)).toBe(true);
    expect(live.walker).toMatchObject(orderSpot());
    expect(canReach(live.walker, live.ride)).toBe(false);
    leaveCounter();
    Object.assign(live.ride, freeBay());
    getOff();
    expect(inHall(live.walker)).toBe(false);
    expect(canReach(live.walker, live.ride)).toBe(true);
  });

  it("rides from the road into the yard and no further than its walls", () => {
    const ride = Object.assign(createRide(), fromCafe(12.5, 9), { heading: 0 });
    let deepest = 0;
    for (let i = 0; i < 900; i++) {
      stepRide(ride, { steer: 0, gas: ride.speed < 4, brake: false }, [], DT);
      deepest = Math.min(deepest, ride.z - KEDAI.z);
      expect(inHall(ride)).toBe(false);
    }
    expect(deepest).toBeLessThan(-18);
    expect(deepest).toBeGreaterThan(-22);
  });

  it("draws the way from home to the shop's door", () => {
    startAtVilla();
    const { points, distance } = wayToGoal();
    expect(points[0]).toMatchObject({ x: live.walker.x, z: live.walker.z });
    expect(points.at(-1)).toEqual(fromCafe(-4, 0.5));
    expect(distance).toBeGreaterThan(900);
    expect(distance).toBeLessThan(2600);
    // Between leaving the house and the last few steps, it keeps to the streets.
    for (const { x, z } of points.slice(1, -1)) expect(roadDistance(x, z)).toBeLessThan(0.5);
  });

  it("opens the map only while moving about", () => {
    startAtVilla();
    live.controls.gas = true;
    openMap();
    expect(useWorld.getState().mapOpen).toBe(true);
    expect(live.controls.gas).toBe(false);
    closeMap();
    goToCounter();
    openMap();
    expect(useWorld.getState().mapOpen).toBe(false);
    leaveCounter();
  });

  it("goes around posts", () => {
    const walker = createWalker();
    Object.assign(walker, { x: 0, z: 0 });
    const post = { x: 0.05, z: -3, radius: 0.3 };
    for (let i = 0; i < 300; i++) {
      stepWalk(walker, { ...idle, gas: true }, createBarriers(), [], [post], DT);
      expect(Math.hypot(walker.x - post.x, walker.z - post.z)).toBeGreaterThan(0.6);
    }
  });

  it("finds the way on foot from the station", () => {
    expect(guide(SPAWN, true).distance).toBeGreaterThan(700);
    expect(guide(SPAWN, true).distance).toBeLessThan(1500);
  });
});

describe("time of day", () => {
  it("runs one hour of the game in fifteen minutes", () => {
    setClock(16, 0);
    startClock(0);
    expect(hourNow(15 * 60 * 1000)).toBeCloseTo(17);
    expect(hourNow(6 * 60 * 60 * 1000)).toBeCloseTo(16);
    expect(clockText(16.5)).toBe("16.30");
  });

  it("puts the sun where Malang sees it in late June", () => {
    // Almanac for Malang, 21 June: sunrise 05:41, sunset 17:22, highest 58.6 degrees.
    const height = (hour: number) => (Math.asin(sunAt(hour).up) * 180) / Math.PI;
    expect(Math.abs(height(5.75))).toBeLessThan(3);
    expect(Math.abs(height(17.3))).toBeLessThan(3);
    expect(height(11.5)).toBeCloseTo(58.6, 0);
    expect(sunAt(16).east).toBeLessThan(0);
    expect(sunAt(16).north).toBeGreaterThan(0);
  });
});

describe("a place picked on the map", () => {
  const stand = (x: number, z: number) => {
    Object.assign(live.walker, { x, z });
    useWorld.setState({ mode: "walking" });
  };
  it("leads to any street in town, and further along gets nearer", () => {
    stand(SPAWN.x, SPAWN.z);
    const shop = wayToGoal().distance;
    for (let i = 5; i < ROADS.length; i += 41) {
      const at = reachable(ROADS[i]!.path.at(ROADS[i]!.path.length / 2));
      setPin({ ...at, name: "Test" });
      const { points, distance } = wayToGoal();
      expect(Number.isFinite(distance)).toBe(true);
      expect(points.at(-1)!.x).toBeCloseTo(at.x);
      expect(points.at(-1)!.z).toBeCloseTo(at.z);
      if (Math.hypot(at.x - SPAWN.x, at.z - SPAWN.z) < 60) continue;
      const halfway = points[Math.floor(points.length / 2)]!;
      stand(halfway.x, halfway.z);
      if (points.length > 4) expect(wayToGoal().distance).toBeLessThan(distance + 5);
      stand(SPAWN.x, SPAWN.z);
    }
    setPin(null);
    expect(wayToGoal().distance).toBe(shop);
  });
  it("never ends inside a house, and follows a car that is fetched", () => {
    const { houses } = townGround();
    for (let i = 0; i < houses.length; i += 97) {
      const middle = houses[i]!.reduce((sum, p) => ({ x: sum.x + p.x / houses[i]!.length, z: sum.z + p.z / houses[i]!.length }), { x: 0, z: 0 });
      const at = reachable(middle);
      expect(houses.some((outline) => contains(outline, at.x, at.z))).toBe(false);
    }
    stand(SPAWN.x, SPAWN.z);
    setPin({ x: 0, z: 0, name: "Your car", follow: "car" });
    expect(wayToGoal().points.at(-1)!.x).toBeCloseTo(live.car.x);
    setPin(null);
  });
});
