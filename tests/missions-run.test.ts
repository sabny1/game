// The driving games, driven by a made-up driver in the real car: they have to be winnable, and not by standing still.
import { waterBarriers } from "../src/game/barriers.ts";
import { describe, expect, it } from "vitest";
import { type Car, createCar, rollCar, stepCar } from "../src/game/car.ts";
import { forward, type Point, roadDistance } from "../src/game/layout.ts";
import type { Obstacle } from "../src/game/ride.ts";
import {
  CATCH, chaseTrack, createChase, createDrift, createLoad, createPassing, createRace, createShutter, DRIFT, forkAt, gradeRace, type Help, nearestAlong, offBeat,
  placeRunner, pullShutter, raceOver, raceTrack, shortTrack, SHUTTER, stepChase, stepDrift, stepLoad, stepRace, stepShutter,
  FINISH,
} from "../src/missions/run.ts";
import { START } from "../src/missions/bengkel.ts";
import { limitAt, progressOn, type Track } from "../src/missions/track.ts";

const DT = 1 / 60;
/** Drives along a track, `skill` times as fast as its bends allow. */
function drive(car: Car, track: Track, d: number, skill: number, most = 99) {
  const v = Math.abs(car.speed);
  const aim = track.path.spot(d + 5 + v * 0.42);
  const want = Math.atan2(-(aim.x - car.x), -(aim.z - car.z));
  const off = Math.atan2(Math.sin(want - car.heading), Math.cos(want - car.heading));
  const goal = Math.min(most, limitAt(track, d + v * 0.12) * skill);
  stepCar(car, { steer: Math.max(-1, Math.min(1, -off * 3.2)), gas: v < goal, brake: v > goal + 1.5 }, [], DT);
}
const helpless: Help = { headStart: false, shortcut: false, losses: 0 };
function race(skill: number, help = helpless) {
  const track = help.shortcut ? shortTrack() : raceTrack();
  const run = createRace(help);
  const car = createCar(raceTrack().path.at(0));
  let [d, most] = [0, 0];
  while (!raceOver(run) && run.clock < 240) {
    if (run.clock > 0) {
      d = Math.max(d, progressOn(track, car, d).distance);
      drive(car, track, d, skill);
    }
    stepRace(run, car, [], DT);
    most = Math.max(most, Math.abs(run.me - run.rival.distance));
  }
  return { result: raceOver(run), seconds: run.clock, most, run };
}

describe("the race round Kayutangan", () => {
  it("runs on wide open streets and comes back to the workshop", () => {
    for (const track of [raceTrack(), shortTrack()]) {
      expect(track.length).toBeGreaterThan(1700);
      expect(track.length).toBeLessThan(2000);
      for (let d = 0; d < track.length; d += 3) {
        const p = track.path.spot(d);
        expect(roadDistance(p.x, p.z)).toBeLessThan(-1.9);
      }
      const end = track.path.spot(track.length - 0.1);
      expect(Math.hypot(end.x - FINISH.x, end.z - FINISH.z)).toBeLessThan(6);
    }
    // Up to the barrier both are the same way, and Jalan Arjuno is the shorter one home.
    for (let d = 0; d < forkAt() - 60; d += 25) {
      const [a, b] = [raceTrack().path.spot(d), shortTrack().path.spot(d)];
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(8);
    }
    expect(raceTrack().length - shortTrack().length).toBeGreaterThan(60);
    expect(forkAt()).toBeGreaterThan(1200);
    expect(forkAt()).toBeLessThan(1450);
  });

  it("is won by a good driver without any help, and not by a slow one", () => {
    const [good, slow] = [race(0.86), race(0.5)];
    expect(good.result).toBe("won");
    expect(slow.result).toBe("lost");
    expect(good.seconds).toBeGreaterThan(60);
    expect(good.seconds).toBeLessThan(110);
  });

  it("gets easier with every loss, until everybody who drives on wins", () => {
    expect(race(0.62, { headStart: true, shortcut: true, losses: 3 }).result).toBe("won");
    expect(race(0.7, { ...helpless, losses: 3 }).result).toBe("won");
  });

  it("stays close: nobody is ever out of sight for good", () => {
    for (const skill of [0.65, 0.8, 0.95]) expect(race(skill).most).toBeLessThan(190);
  });

  it("gives every part collected some use", () => {
    const gap = (help: Help) => {
      const { run } = race(0.72, help);
      return run.me - run.rival.distance;
    };
    expect(gap({ ...helpless, headStart: true })).toBeGreaterThan(gap(helpless));
    expect(gap({ ...helpless, shortcut: true })).toBeGreaterThan(gap(helpless));
  });

  it("cannot be won by turning round at the start or waiting on the line", () => {
    const run = createRace(helpless);
    const back = raceTrack().path.at(-30);
    while (!raceOver(run)) stepRace(run, run.clock < 5 ? START : back, [], DT);
    expect(raceOver(run)).toBe("lost");
  });

  it("sends the rival round whoever stands in the way", () => {
    const track = raceTrack();
    const at = track.path.at(200);
    const parked: Obstacle = { ...at, halfWidth: 1, halfLength: 2.3 };
    const run = createRace(helpless);
    let closest = Infinity;
    while (run.rival.distance < 260 && run.clock < 40) {
      stepRace(run, START, [parked], DT);
      const him = placeRunner(track, run.rival);
      const ahead = forward(at.heading);
      const [dx, dz] = [him.x - at.x, him.z - at.z];
      if (Math.abs(dx * ahead.x + dz * ahead.z) < 4) closest = Math.min(closest, Math.abs(dx * ahead.z - dz * ahead.x));
    }
    expect(run.rival.distance).toBeGreaterThan(260);
    expect(closest).toBeGreaterThan(1.95);
  });

  it("marks time and knocks", () => {
    expect(gradeRace(72, 1)).toBe("S");
    expect(gradeRace(90, 0)).toBe("A");
    expect(gradeRace(150, 9)).toBe("C");
  });
});

describe("the chase", () => {
  const sari: Point = { x: 111.6, z: -311.4 };
  function chase(skill: number, most: number) {
    const track = chaseTrack();
    const run = createChase(sari);
    let d = nearestAlong(track, sari);
    const car = createCar(track.path.at(d));
    while (run.phase === "run" && run.time < 200) {
      d = progressOn(track, car, d).distance;
      drive(car, track, d, skill, most);
      stepChase(run, car, true, [], DT);
    }
    return run;
  }
  it("starts near Mbak Sari, waits for wheels, and never leaves the road", () => {
    const track = chaseTrack();
    const at = track.path.spot(nearestAlong(track, sari));
    expect(Math.hypot(at.x - sari.x, at.z - sari.z)).toBeLessThan(12);
    for (let d = 0; d < track.length; d += 5) {
      const p = track.path.spot(d);
      expect(roadDistance(p.x, p.z)).toBeLessThan(-0.9);
    }
    const run = createChase(sari);
    for (let i = 0; i < 300; i++) stepChase(run, { ...sari, speed: 0 }, false, [], DT);
    expect(run.time).toBe(0);
  });
  it("is caught by whoever keeps up, and takes a while", () => {
    const run = chase(1, 20);
    expect(run.phase).toBe("caught");
    expect(run.spurts).toBe(2);
    expect(run.time).toBeGreaterThan(CATCH.seconds + 5);
    expect(run.time).toBeLessThan(100);
  });
  it("waits until somebody is right behind him, and lets himself be caught by whoever only cruises", () => {
    const run = createChase(sari);
    for (let i = 0; i < 300; i++) stepChase(run, { ...sari, speed: 9 }, true, [], DT);
    expect(run.going).toBe(false);
    for (const most of [8, 12, 16]) {
      const slow = chase(0.8, most);
      expect(slow.phase, `${most} m/s`).toBe("caught");
      expect(slow.time, `${most} m/s`).toBeLessThan(130);
    }
  });
  it("is lost by whoever stays behind", () => {
    const run = createChase(sari);
    stepChase(run, { ...chaseTrack().path.spot(run.runner.distance - 15), speed: 5 }, true, [], DT);
    for (let i = 0; i < 6000 && run.phase === "run"; i++) stepChase(run, { ...sari, speed: 0 }, true, [], DT);
    expect(run.phase).toBe("lost");
  });
});

describe("drifting", () => {
  it("counts slides, banks them, and loses only what is at risk in a crash", () => {
    const drift = createDrift();
    const slide = { speed: 10, slide: 6 };
    for (let i = 0; i < 120; i++) stepDrift(drift, slide, 0, DT);
    expect(drift.chain).toBeGreaterThan(80);
    expect(stepDrift(drift, slide, 0.5, DT)).toBe("broken");
    expect(drift.score + drift.chain).toBe(0);
    for (let i = 0; i < 120; i++) stepDrift(drift, slide, 0, DT);
    let banked = false;
    for (let i = 0; i < 80; i++) banked ||= stepDrift(drift, { speed: 10, slide: 0 }, 0, DT) === "banked";
    expect(banked).toBe(true);
    expect(drift.score).toBeGreaterThan(80);
  });
  it("can be won in the real car by going round in a slide, and not by just driving", () => {
    const [round, straight] = [createDrift(), createDrift()];
    // On an endless plain, on and off the throttle like a person.
    for (const [drift, wild] of [[round, true], [straight, false]] as const) {
      const c = createCar({ x: 0, z: 0, heading: 0 });
      let t = 0;
      while (drift.phase === "run" && t < 90) {
        t += DT;
        const part = t % 7;
        c.x = c.z = 0;
        slideOn(c, { steer: wild && part > 1.2 && part < 5.6 ? 0.8 : 0, gas: wild ? true : t % 3 < 2, brake: false, jump: wild && part > 1.2 && part < 1.8 });
        stepDrift(drift, c, 0, DT);
      }
    }
    expect(round.phase).toBe("won");
    expect(round.left).toBeGreaterThan(5);
    expect(straight.phase).toBe("lost");
    expect(DRIFT.seconds).toBe(60);
  });
});
function slideOn(car: Car, controls: Parameters<typeof rollCar>[1]) {
  for (let i = 0; i < 2; i++) rollCar(car, controls, DT / 2);
}

describe("a fragile load", () => {
  const [from, to] = [{ x: -432.5, z: 1036.6 }, { x: 219.9, z: 912.6 }];
  it("breaks by knocks, runs out by time, and close calls buy seconds", () => {
    const load = createLoad(from, to);
    expect(load.left).toBeGreaterThan(50);
    expect(load.left).toBeLessThan(170);
    stepLoad(load, { hit: 0.5, slide: 0, passed: false }, DT);
    expect(load.state).toBeCloseTo(0.7, 1);
    const before = load.left;
    stepLoad(load, { hit: 0, slide: 0, passed: true }, DT);
    expect(load.left).toBeGreaterThan(before + 1.5);
    stepLoad(load, { hit: 1, slide: 0, passed: false }, DT);
    stepLoad(load, { hit: 1, slide: 0, passed: false }, DT);
    expect(load).toMatchObject({ phase: "lost", why: "broken" });
    const late = createLoad(from, to);
    for (let i = 0; i < 200 * 60; i++) stepLoad(late, { hit: 0, slide: 0, passed: false }, DT);
    expect(late).toMatchObject({ phase: "lost", why: "time" });
  });
  it("counts each vehicle passed closely once", () => {
    const passing = createPassing();
    const other: Obstacle = { x: 2.6, z: 0, heading: 0, halfWidth: 0.9, halfLength: 2 };
    let count = 0;
    for (let z = 20; z > -20; z -= 0.3) if (passing({ x: 0, z, heading: 0, speed: 14 }, 0.99, [other], false)) count++;
    expect(count).toBe(1);
  });
});

describe("the stuck shutter", () => {
  it("opens for five pulls in time, and forgives a wrong one", () => {
    const s = createShutter();
    let pulls = 0;
    while (!s.done && s.clock < 30) {
      stepShutter(s, DT);
      if (Math.abs(offBeat(s.clock)) < 0.02 && s.clock > 0.5) {
        if (pullShutter(s) === "good") pulls++;
        if (pulls === 2) s.pulls = Math.max(s.pulls, 2);
      }
    }
    expect(s.done).toBe(true);
    expect(pulls).toBe(SHUTTER.needed);
    const wrong = createShutter();
    wrong.clock = SHUTTER.beat * 1.5;
    expect(pullShutter(wrong)).toBe("miss");
    expect(wrong.done).toBe(false);
  });
});

describe("the ways", () => {
  it("keep clear of the plastic barriers that stand in the street for good", () => {
    for (const track of [raceTrack(), shortTrack(), chaseTrack()]) {
      for (let d = 0; d < track.length; d += 1) {
        const p = track.path.at(d);
        for (const { ax, az, bx, bz } of waterBarriers()) {
          const [dx, dz] = [bx - ax, bz - az];
          const t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz)));
          expect(Math.hypot(p.x - ax - dx * t, p.z - az - dz * t), `at ${d} m`).toBeGreaterThan(2.2);
        }
      }
    }
  });
});
