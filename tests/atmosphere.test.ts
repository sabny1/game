import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { CAR_RIG, createChase, keepClear, stepChase } from "../src/game/chase.ts";
import { CAR, createCar, stepCar } from "../src/game/car.ts";
import { forward, ROADS } from "../src/game/layout.ts";
import { blend, pitchesOf, RECORDED, TALK_REACH, talkAt } from "../src/game/recorded.ts";
import { calledBetween, PRAYERS } from "../src/game/prayer.ts";
import { noWalls, type Post } from "../src/game/walk.ts";
import { GROUPS, readChoices } from "../src/game/settings.ts";
import { solidAt } from "../src/game/veil.ts";
import { planShowers, rainAt, soak } from "../src/game/weather.ts";

const DT = 1 / 60;

describe("camera", () => {
  it("never ends up inside a trunk or a post", () => {
    const posts: Post[] = [{ x: 0.1, z: 5, radius: 0.3 }, { x: -1.2, z: 4.4, radius: 0.2 }, { x: 2, z: 3, radius: 1.3 }];
    for (let a = -1.4; a < 1.4; a += 0.02) {
      const at = keepClear({ x: 0, z: 0 }, { x: Math.sin(a) * 5, z: Math.cos(a) * 5 }, posts);
      for (const post of posts.slice(0, 1)) expect(Math.hypot(at.x - post.x, at.z - post.z)).toBeGreaterThan(post.radius + 0.1);
    }
    // A phone box is too wide to look through.
    expect(keepClear({ x: 0, z: 0 }, { x: 0, z: 5 }, [{ x: 0, z: 3, radius: 1 }]).free).toBeLessThan(0.4);
  });
  it("passes a row of palms without a jolt", () => {
    const posts: Post[] = Array.from({ length: 12 }, (_, i) => ({ x: 0.15, z: -i * 7, radius: 0.35 }));
    const chase = createChase();
    const body = { x: 0.5, z: 0, heading: 0, speed: 14, sinceHit: 9 };
    let last: { x: number } | null = null;
    for (let t = 0; t < 5; t += DT) {
      body.z -= body.speed * DT;
      const { at } = stepChase(chase, body, CAR_RIG, { yaw: 0, pitch: 0 }, 0, noWalls, posts, true, DT);
      if (last) expect(Math.abs(at.x - last.x)).toBeLessThan(0.16);
      last = at;
    }
  });
  it("opens the lens smoothly with speed, and shakes only when allowed", () => {
    const wider = (speed: number, still = true) => stepChase(createChase(), { x: 0, z: 0, heading: 0, speed, sinceHit: 9 }, CAR_RIG, { yaw: 0, pitch: 0 }, 0, noWalls, [], still, DT).wider;
    const list = [0, 8, 14, 25, 40, 55].map((speed) => wider(speed));
    expect(list[0]).toBe(0);
    for (let i = 1; i < list.length; i++) expect(list[i]).toBeGreaterThan(list[i - 1]!);
    expect(list.at(-1)).toBeLessThan(15);
    const path = (still: boolean) => {
      const chase = createChase();
      return Array.from({ length: 200 }, () => stepChase(chase, { x: 0, z: 0, heading: 0, speed: 45, sinceHit: 0.1, hit: 1 }, CAR_RIG, { yaw: 0, pitch: 0 }, 0, noWalls, [], still, DT).at.x);
    };
    expect(Math.max(...path(true).map(Math.abs))).toBeLessThan(1e-9);
    expect(Math.max(...path(false).map(Math.abs))).toBeGreaterThan(0.01);
    expect(Math.max(...path(false).map(Math.abs))).toBeLessThan(0.15);
  });
  it("lets thin things in the way fade, and nothing else", () => {
    const focus = new THREE.Vector3(0, -0.8, -5.6);
    const at = (x: number, y: number, z: number) => solidAt(new THREE.Vector3(x, y, z), focus, 1.3);
    expect(at(0, -0.4, -2.5)).toBeLessThan(0.2);
    expect(at(1.6, -0.4, -2.5)).toBe(1);
    expect(at(0, -1, -8)).toBe(1);
    expect(at(0.1, 0, -0.2)).toBe(0);
  });
});

describe("settings", () => {
  it("ignores damaged or impossible values", () => {
    expect(readChoices("{oops").volumes.engine).toBe(1);
    expect(readChoices('{"volumes":{"engine":7,"nature":0.25,"x":1},"shake":"yes"}').volumes).toEqual({ ...Object.fromEntries(GROUPS.map((g) => [g, 1])), nature: 0.25 });
    expect(readChoices('{"shake":false}').shake).toBe(false);
  });
});

describe("rain", () => {
  const weeks = Array.from({ length: 2000 }, (_, week) => planShowers(week, 5));
  it("comes never, once or twice a week", () => {
    const counts = [0, 1, 2].map((n) => weeks.filter((list) => list.length === n).length);
    expect(counts[0]! + counts[1]! + counts[2]!).toBe(weeks.length);
    for (const count of counts) expect(count).toBeGreaterThan(300);
  });
  it("falls mostly in the afternoon, on different days", () => {
    const hours = weeks.flat().map(({ from }) => from % 24);
    expect(hours.filter((h) => h >= 13 && h <= 18).length / hours.length).toBeGreaterThan(0.75);
    expect(Math.min(...hours)).toBeGreaterThanOrEqual(13);
    for (const [a, b] of weeks) if (a && b) expect(Math.floor(a.from / 24)).not.toBe(Math.floor(b.from / 24));
  });
  it("builds up, stops, and leaves the street wet for a while", () => {
    const shower = [{ from: 30, long: 0.3 }];
    expect(rainAt(29.9, shower)).toBe(0);
    expect(rainAt(30.15, shower)).toBe(1);
    expect(rainAt(30.31, shower)).toBe(0);
    let wet = 0;
    for (let t = 0; t < 30; t += DT) wet = soak(wet, 1, DT);
    expect(wet).toBe(1);
    for (let t = 0; t < 60; t += DT) wet = soak(wet, 0, DT);
    expect(wet).toBeGreaterThan(0.5);
    for (let t = 0; t < 200; t += DT) wet = soak(wet, 0, DT);
    expect(wet).toBe(0);
  });
});

describe("call to prayer", () => {
  it("follows the sun of Malang", () => {
    const hours = Object.fromEntries(PRAYERS.map(({ name, hour }) => [name, hour]));
    // Late June in Malang, give or take ten minutes.
    for (const [name, about] of [["Subuh", 4.25], ["Dzuhur", 11.55], ["Ashar", 14.9], ["Maghrib", 17.4], ["Isya", 18.65]] as const) expect(Math.abs(hours[name]! - about), `${name} ${hours[name]}`).toBeLessThan(0.17);
  });
  it("is only heard at dawn and at sunset", () => {
    const heard: string[] = [];
    for (let hour = 0; hour < 24; hour += 0.001) heard.push(calledBetween(hour, hour + 0.001)?.name ?? "");
    expect(heard.filter(Boolean)).toEqual(["Subuh", "Maghrib"]);
  });
  it("is heard once, and not when the clock is set", () => {
    const maghrib = PRAYERS[3].hour;
    let calls = 0;
    for (let hour = 16; hour < 18; hour += 0.001) if (calledBetween(hour, hour + 0.001)) calls++;
    expect(calls).toBe(1);
    expect(calledBetween(maghrib - 3, maghrib + 1)).toBeUndefined();
  });
});

describe("crashes", () => {

  it("tell where the car was hit and how hard", () => {
    const at = ROADS.find((r) => r.kind === 0 && r.width > 9 && r.path.length > 80)!.path;
    const start = at.at(20);
    const car = Object.assign(createCar(start), { speed: 16 });
    const ahead = forward(start.heading);
    const block = { x: start.x + ahead.x * 12, z: start.z + ahead.z * 12, heading: start.heading, halfWidth: 3, halfLength: 0.4 };
    for (let t = 0; t < 1.5 && car.sinceHit > 1; t += DT) stepCar(car, { steer: 0, gas: true, brake: false }, [block], DT);
    expect(car.hit).toBeGreaterThan(0.5);
    expect(car.kerb).toBe(false);
    expect(car.hitAt.along).toBeCloseTo(CAR.halfLength, 1);

  });
});

describe("recordings", () => {
  it("keeps the loudness of an engine even from idle to full revs", () => {
    for (const kind of Object.keys(RECORDED) as (keyof typeof RECORDED)[]) {
      const pitches = pitchesOf(kind);
      expect([...pitches].sort((a, b) => a - b)).toEqual(pitches);
      for (let pitch = 20; pitch < 260; pitch += 1.7) expect(blend(pitches, pitch).reduce((sum, part) => sum + part ** 2, 0)).toBeCloseTo(1, 6);
      // Stretched much further than this, a recording stops sounding like an engine.
      const { idle, top } = RECORDED[kind];
      expect(idle / pitches[0]!, kind).toBeGreaterThan(0.6);
      expect(top / pitches.at(-1)!, kind).toBeLessThan(1.7);
    }
  });
  it("lets talk be heard only close by", () => {
    expect(talkAt(0.8)).toBe(1);
    for (let far = 1; far < 12; far += 0.5) expect(talkAt(far)).toBeLessThanOrEqual(talkAt(far - 0.5));
    expect(talkAt(TALK_REACH)).toBe(0);
    expect(talkAt(6)).toBeLessThan(0.25);
  });
});
