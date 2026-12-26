import { beforeAll, describe, expect, it } from "vitest";
import { planStreet, planWalks } from "../src/game/cityplan.ts";
import { clockText, dayNow, dayText, hourNow, marketDay, readMoment, setClock, startClock } from "../src/game/clock.ts";
import { type Around, createCrowd, type Crowd, joggers, LOOKS, taken, TWIN_GAP } from "../src/game/crowd.ts";
import { type Car, planCars, stepTraffic } from "../src/game/drive.ts";
import { layGround, packSolid, planTown, roadDistance, townGround } from "../src/game/layout.ts";
import { closing, createMarket } from "../src/game/market.ts";
import { COOLDOWN, createMoments, KINDS, type Kind, type Stage } from "../src/game/moments.ts";
import { inMarket, planSpots } from "../src/game/spots.ts";

const IJEN = { x: -497, z: 1372, heading: -1.9 };
const TUGU = { x: 64, z: 30, heading: 0 };
const KAYUTANGAN = { x: 120, z: 528, heading: 1.57 };
type Place = typeof IJEN;

let life: ReturnType<typeof planSpots>;
let walks: ReturnType<typeof planWalks>;
beforeAll(() => {
  const town = planTown();
  const street = planStreet(town);
  walks = planWalks(town);
  life = planSpots(town, walks, street.kayutangan.people, street.kayutangan.things, street.gardens.things, street.posts);
  layGround(JSON.parse(JSON.stringify(packSolid(town))));
}, 60_000);

const around = ({ x, z, heading }: Place, hour: number, more: Partial<Around> = {}): Around => {
  const look = { x: -Math.sin(heading), z: -Math.cos(heading) };
  return { x, z, eye: { x: x - look.x * 3, z: z - look.z * 3 }, look, hour, market: false, rain: 0, threat: null, avoid: [{ x, z }], cars: [], ...more };
};
const crowdAt = (seed = 3, size = 100): Crowd => {
  const crowd = createCrowd({ walks, spots: life.spots, zebras: life.zebras, marketWalks: life.market.walks }, (x, z, room) => !townGround().solid(x, z, room), seed);
  crowd.setSize(size);
  return crowd;
};
const active = (crowd: Crowd) => crowd.people.filter((p) => p.active);
const shares = (place: Place, hour: number) => {
  const crowd = crowdAt();
  const here = around(place, hour);
  for (let i = 0; i < 60; i++) crowd.step(here, 1 / 30);
  const people = active(crowd);
  const count = (doing: RegExp) => people.filter((p) => doing.test(p.doing)).length;
  return { all: people.length, sport: count(/jog|stretch|jacks/), sit: count(/^sit/), sweep: count(/sweep/), food: count(/eat|shop/) };
};

describe("people on the street", () => {
  it("fills the streets as the hour asks", () => {
    const [morning, noon, afternoon] = [6.3, 13, 16.6].map((hour) => shares(IJEN, hour)) as [ReturnType<typeof shares>, ReturnType<typeof shares>, ReturnType<typeof shares>];
    expect(morning.sport).toBeGreaterThan(noon.sport * 2);
    expect(noon.all).toBeLessThan(afternoon.all * 0.75);
    expect(joggers(6.3, "ijen")).toBeGreaterThan(joggers(13, "ijen") * 3);
    // At night people eat out.
    expect(taken("eat", "kayutangan", 19.5)).toBeGreaterThan(taken("eat", "kayutangan", 10) * 1.5);
    expect(shares(KAYUTANGAN, 19.5).food).toBeGreaterThan(shares(KAYUTANGAN, 7).food);
  });

  it("gives each place its own life", () => {
    const [ijen, tugu, kayutangan] = [shares(IJEN, 6.3), shares(TUGU, 17), shares(KAYUTANGAN, 19.5)];
    expect(ijen.sport).toBeGreaterThan(kayutangan.sport + 5);
    expect(ijen.sweep).toBeGreaterThan(kayutangan.sweep);
    expect(tugu.sit).toBeGreaterThan(ijen.sit);
    expect(kayutangan.food).toBeGreaterThan(ijen.food);
  });

  it("keeps lookalikes apart, and varies height, pace and colour", () => {
    for (const [place, hour] of [[IJEN, 16.5], [KAYUTANGAN, 19.5], [TUGU, 17]] as const) {
      const crowd = crowdAt(8);
      const here = around(place, hour);
      crowd.step(here, 1 / 30);
      const people = active(crowd);
      for (const [i, a] of people.entries())
        for (const b of people.slice(i + 1)) if (a.model === b.model) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(TWIN_GAP - 1.5);
      const spread = (of: (p: (typeof people)[number]) => number) => Math.max(...people.map(of)) - Math.min(...people.map(of));
      expect(spread((p) => p.height)).toBeGreaterThan(0.1);
      expect(spread((p) => p.easy)).toBeGreaterThan(0.4);
      expect(new Set(people.map((p) => `${LOOKS[p.model]!.model} ${p.colour}`)).size).toBeGreaterThan(25);
    }
  });

  it("never makes more people than the pool holds", () => {
    const crowd = crowdAt(5, 55);
    const made = new Set(crowd.people);
    for (const place of [IJEN, TUGU, KAYUTANGAN]) for (let i = 0; i < 200; i++) crowd.step(around(place, 17), 1 / 30);
    expect(crowd.people.every((p) => made.has(p))).toBe(true);
    expect(active(crowd).length).toBeLessThanOrEqual(55 + 24);
  });

  /** Drives at somebody who stands on the pavement and tells the strongest reaction. */
  const driveAt = (speed: number, beside: number) => {
    const crowd = crowdAt(4);
    crowd.step(around(IJEN, 16.5), 1 / 30);
    const person = active(crowd).find((p) => p.job.kind === "spot" && p.doing === "chat" && Math.hypot(p.x - IJEN.x, p.z - IJEN.z) > 8)!;
    const from = { x: person.x, z: person.z };
    const moods = new Set<string>();
    let moved = 0;
    for (let t = -4; t < 1.5; t += 1 / 30) {
      const threat = { x: from.x + speed * t, z: from.z + beside, vx: speed, vz: 0, halfWidth: 0.95, halfLength: 2.2 };
      crowd.step(around(IJEN, 16.5, { threat }), 1 / 30);
      moods.add(person.mood);
      moved = Math.max(moved, Math.hypot(person.ox, person.oz));
    }
    return { moods, moved };
  };
  it("reacts to a car step by step: a glance, a step back, a jump", () => {
    const slow = driveAt(2.2, 0.8);
    expect(slow.moods.has("back") || slow.moods.has("dive")).toBe(false);
    const past = driveAt(12, 5);
    expect([...past.moods].filter((mood) => mood !== "calm")).toEqual(["look"]);
    const close = driveAt(12, 2.4);
    expect(close.moods.has("back")).toBe(true);
    expect(close.moods.has("dive")).toBe(false);
    const hit = driveAt(14, 0.3);
    expect(["look", "back", "dive", "glare"].every((mood) => hit.moods.has(mood))).toBe(true);
    expect(hit.moved).toBeGreaterThan(1.2);
  });

  it("lets people over the zebra and makes traffic wait for them", () => {
    const crowd = crowdAt(6);
    const cars = planCars(165);
    const here = around(KAYUTANGAN, 17, { cars });
    let [over, held, touched] = [0, 0, 0];
    const crossing = new Set<unknown>();
    for (let i = 0; i < 30 * 90; i++) {
      crowd.step(here, 1 / 30);
      const road = active(crowd).filter((p) => p.job.kind === "cross" && p.job.stage === "over");
      for (const p of road) if (!crossing.has(p.job)) crossing.add(p.job), over++;
      const bodies = road.map(({ x, z }) => ({ x, z, heading: 0, halfWidth: 0.3, halfLength: 0.3 }));
      stepTraffic(cars, bodies, i / 30, 1 / 30, { strips: crowd.strips, detours: [] });
      if (crowd.strips.some((strip) => cars.some((car) => car.speed < 0.3 && Math.hypot(car.body.x - strip.x, car.body.z - strip.z) < 14))) held++;
      for (const { x, z } of road) for (const car of cars) if (car.speed > 1 && Math.hypot(car.body.x - x, car.body.z - z) < 0.9) touched++;
    }
    expect(over).toBeGreaterThan(5);
    expect(held).toBeGreaterThan(30);
    expect(touched).toBe(0);
  }, 30_000);
});

describe("small things that happen", () => {
  const play = (place: Place, hour: number, seconds: number, seed: number) => {
    const crowd = crowdAt(seed);
    const cars = planCars(165);
    const moments = createMoments(seed);
    const stage: Stage = { crowd, cars, bays: life.bays, around: around(place, hour, { cars }), closed: false, sky: 0, noise: () => {} };
    const started: { kind: Kind; from: number; to: number }[] = [];
    let longest = 0;
    const still = new Map<Car, number>();
    for (let t = 0; t < seconds; t += 1 / 20) {
      crowd.step(stage.around, 1 / 20);
      moments.step(stage, 1 / 20);
      stepTraffic(cars, [...moments.obstacles], t, 1 / 20, { strips: crowd.strips, detours: [...moments.detours] });
      for (const car of cars) {
        still.set(car, car.off || car.speed > 0.5 ? 0 : (still.get(car) ?? 0) + 1 / 20);
        longest = Math.max(longest, still.get(car)!);
      }
    }
    for (const { kind, from, to } of moments.history) started.push({ kind, from, to });
    for (const { kind, since } of moments.running) if (!started.some((s) => s.kind === kind && s.from === since)) started.push({ kind, from: since, to: Infinity });
    return { started: started.sort((a, b) => a.from - b.from), longest, moments };
  };

  it("offers at least eight kinds, and something within a minute anywhere", () => {
    expect(KINDS.length).toBeGreaterThanOrEqual(8);
    for (const [place, hour] of [[IJEN, 16.5], [TUGU, 9], [KAYUTANGAN, 19.5]] as const) expect(play(place, hour, 60, 2).started.length).toBeGreaterThanOrEqual(2);
  }, 30_000);

  it("does not repeat an event within five minutes, and leaves no traffic jam behind", () => {
    const { started, longest } = play(KAYUTANGAN, 16.5, 720, 11);
    expect(new Set(started.map(({ kind }) => kind)).size).toBeGreaterThanOrEqual(8);
    started.forEach((one, i) => {
      const again = started.slice(i + 1).find(({ kind }) => kind === one.kind);
      if (again) expect(again.from - one.to).toBeGreaterThanOrEqual(COOLDOWN);
    });
    expect(longest).toBeLessThan(90);
  }, 90_000);

  it("clears up when it is stopped", () => {
    const { moments } = play(IJEN, 16.5, 40, 5);
    moments.stop();
    expect([moments.things.size, moments.vehicles.size, moments.detours.size, moments.obstacles.size, moments.running.length]).toEqual([0, 0, 0, 0, 0]);
  }, 30_000);
});

describe("the Sunday market on Ijen", () => {
  it("knows the day of the week", () => {
    startClock(0);
    expect(`${dayText(dayNow(0))} ${clockText(hourNow(0))}`).toBe("Sat 16.00");
    const later = 15 * 15 * 60 * 1000;
    expect(`${dayText(dayNow(later))} ${clockText(hourNow(later))}`).toBe("Sun 07.00");
    expect(marketDay(dayNow(later), hourNow(later))).toBe(true);
    expect([marketDay(0, 5.9), marketDay(0, 10), marketDay(6, 7), marketDay(1, 7)]).toEqual([false, false, false, false]);
    expect(readMoment("sun-07")).toMatchObject({ day: 0, hour: 7 });
    expect(readMoment("nonsense")).toBeNull();
    setClock(16, performance.now(), 6);
  });

  it("closes the road for cars, and gives it back afterwards", () => {
    const cars = planCars(165);
    const market = createMarket(life.market);
    // The player is in another part of town, so nothing has to be hidden.
    const here = around(TUGU, 6);
    const run = (day: number, from: number, seconds: number) => {
      for (let t = 0; t < seconds; t += 1 / 10) {
        market.step(day, from, cars, here, () => false, false);
        stepTraffic(cars, [], t, 1 / 10);
      }
    };
    expect(cars.some(({ off, body }) => !off && inMarket(body))).toBe(true);
    run(0, 5.8, 5);
    expect(closing(0, 5.8)).toBe(true);
    expect(cars.some(({ off, body }) => !off && inMarket(body))).toBe(false);
    expect(market.open).toBe(false);
    run(0, 7, 5);
    expect(market.up.every(Boolean)).toBe(true);
    expect(market.shut.every(Boolean)).toBe(true);
    run(0, 10.1, 40);
    expect(market.open).toBe(false);
    expect(market.barriers).toHaveLength(0);
    expect(cars.filter(({ off }) => off).length).toBeLessThan(3);
  }, 30_000);

  it("does nothing in plain sight", () => {
    const cars = planCars(165);
    const market = createMarket(life.market);
    for (let i = 0; i < 100; i++) market.step(0, 7, cars, around(IJEN, 7), () => true, false);
    expect(market.open).toBe(false);
  });

  it("puts the stalls on the road, with room to walk", () => {
    expect(life.market.stalls.length).toBeGreaterThan(60);
    for (const { x, z } of life.market.stalls) expect(roadDistance(x, z)).toBeLessThan(0);
  });
});
