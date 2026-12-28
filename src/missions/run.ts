// The driving games inside the missions: a race, a chase, a drift contest and a fragile load.
// Only rules and numbers. RunWorld.tsx feeds them the town, and tests feed them a made-up driver.
import { createPath, createRoute, forward, planRoutes, type Point, roadDistance } from "../game/layout.ts";
import type { Obstacle } from "../game/ride.ts";
import { START } from "./bengkel.ts";
import { createTrack, limitAt, progressOn, type Track } from "./track.ts";

const { abs, exp, hypot, max, min, sign, sqrt } = Math;
const clamp = (v: number, a: number, b: number) => max(a, min(b, v));
const ramp = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

// ---- Whoever drives by themselves ----

export interface Runner {
  distance: number;
  speed: number;
  /** Metres to the left of the line, and how fast it moves over. */
  side: number;
  drift: number;
  /** Stuck behind something, seconds. */
  blocked: number;
}
export const createRunner = (distance = 0, side = 0): Runner => ({ distance, speed: 0, side, drift: 0, blocked: 0 });

/** Where a runner is in the town. The nose follows the way it really moves. */
export function placeRunner(track: Track, r: Runner): Point & { heading: number } {
  const at = track.path.at(r.distance);
  const left = forward(at.heading + Math.PI / 2);
  return { x: at.x + left.x * r.side, z: at.z + left.z * r.side, heading: at.heading + clamp(r.drift / max(4, r.speed), -0.35, 0.35) };
}

const LANES = [0, -1.6, 1.6, -3, 3, -4.4, 4.4];
/**
 * One step along the track at `pace` times what the bends allow, round whatever is in the way.
 * `wide` is half the width of the vehicle. `away` pulls it back to a lane of its own.
 */
export function stepRunner(track: Track, r: Runner, pace: number, others: readonly Obstacle[], dt: number, { wide = 1, away = 0, pull = 9, stop = 9 } = {}) {
  const here = placeRunner(track, r);
  const ahead = forward(here.heading);
  const reach = 9 + r.speed * 1.1;
  let goal = limitAt(track, r.distance + r.speed * 0.2) * pace;
  const near = others.filter((o) => {
    const [dx, dz] = [o.x - here.x, o.z - here.z];
    const along = dx * ahead.x + dz * ahead.z;
    return along > -3 && along < reach + o.halfLength && abs(dx * ahead.z - dz * ahead.x) < 9;
  });
  let want = away;
  if (near.length) {
    let best = Infinity;
    for (const lane of LANES) {
      const side = away + lane;
      let cost = abs(side - r.side) * 0.6 + abs(lane) * 0.35;
      for (const at of [4, reach * 0.5, reach]) {
        const p = placeRunner(track, { ...r, distance: r.distance + at, side });
        if (roadDistance(p.x, p.z) > -(wide + 0.25)) cost += 14;
      }
      for (const o of near) {
        // How far off the line this one stands, measured where it stands.
        const seen = progressOn(track, o, r.distance + 8, 12, reach + 4);
        const spot = track.path.at(seen.distance);
        const left = forward(spot.heading + Math.PI / 2);
        const off = (o.x - spot.x) * left.x + (o.z - spot.z) * left.z;
        const room = abs(off - side) - o.halfWidth - wide;
        if (room < 0.45) cost += 22 - (seen.distance - r.distance) * 0.35 - room * 2;
      }
      if (cost < best) [best, want] = [cost, side];
    }
    // No way round in time: brake for it.
    for (const o of near) {
      const [dx, dz] = [o.x - here.x, o.z - here.z];
      const along = dx * ahead.x + dz * ahead.z - o.halfLength - 2.4;
      if (along > -1.5 && abs(dx * ahead.z - dz * ahead.x) < o.halfWidth + wide + 0.15) goal = min(goal, sqrt(max(0, 2 * stop * 0.7 * (along - 1))));
    }
  }
  r.blocked = goal < 1 ? r.blocked + dt : 0;
  if (r.blocked > 2.5) goal = 4;
  r.speed += clamp(goal - r.speed, -stop * dt, pull * (1 - (r.speed / 62) ** 1.4) * dt);
  r.speed = max(0, r.speed);
  // Moves over like a car does: gently, and not at all while it stands.
  const most = min(4.5, r.speed * 0.28);
  const wish = clamp((want - r.side) * 1.9, -most, most);
  r.drift += (wish - r.drift) * (1 - exp(-dt * 5));
  r.side += r.drift * dt;
  r.distance += r.speed * dt;
}

// ---- The race round Kayutangan ----

const CORNER = { x: 453, z: 483 };
export const SEMERU: Point = { x: -125, z: 679 };
/** Where Jalan Kawi begins, a little way past the workshop. Both ways home meet there. */
export const FINISH: Point = { x: 230.03, z: 915.43 };
const RACER = { grip: 8, brakes: 8, top: 36 };
const loopWay = (onFoot: boolean) => {
  const way: Point[] = [START];
  for (const place of [CORNER, SEMERU, FINISH]) way.push(...createRoute(place, 1)(way[way.length - 1]!, onFoot));
  return way;
};
let loop: Track | undefined;
/** Kawi, Arif Rahman Hakim, all of Kayutangan, Semeru, Bromo and Kawi again: 1.9 km of closed streets. */
export const raceTrack = () => (loop ??= createTrack(loopWay(false), RACER));
let cut: Track | undefined;
/** The same, but home over Jalan Arjuno. Budi has the key to that barrier. */
export const shortTrack = () => (cut ??= createTrack(loopWay(true), RACER));
let fork = 0;
/** Metres along both tracks at which Jalan Arjuno begins. The barrier stands just behind it. */
export function forkAt(): number {
  const [a, b] = [raceTrack(), shortTrack()];
  if (!fork) for (fork = 600; fork < b.length && progressOn(a, b.path.spot(fork), fork).away < 7; ) fork += 3;
  return fork;
}

export interface Help {
  /** Mbak Sari's manifold: the rival waits this many seconds longer. */
  headStart: boolean;
  /** Budi's key: Jalan Arjuno is open. */
  shortcut: boolean;
  /** Races lost so far. */
  losses: number;
}
export const COUNTDOWN = 3.4;
export interface Race {
  /** Seconds since the start. Below zero the lights are still counting. */
  clock: number;
  me: number;
  /** Metres the player still has to go, and how far they are off the track. */
  left: number;
  away: number;
  lostFor: number;
  onShort: boolean;
  rival: Runner;
  rivalTime: number | null;
  myTime: number | null;
  hits: number;
  help: Help;
}
export const createRace = (help: Help): Race => ({
  clock: -COUNTDOWN, me: 0, left: raceTrack().length, away: 0, lostFor: 0, onShort: false,
  rival: createRunner(0, 2.3), rivalTime: null, myTime: null, hits: 0, help,
});

/** How close to the limit Galang drives. He is good, and he likes company. */
export function rivalPace({ me, rival, help }: Race): number {
  const { length } = raceTrack();
  const share = clamp(me / length, 0, 1);
  const skill = 0.77 - 0.05 * min(4, help.losses);
  // Through most of the race he lets nobody get away, and does not get away himself. The last
  // stretch is honest: whoever is faster there wins.
  const kind = 1 - ramp(0.68, 0.86, share);
  const wished = 16 * (1 - ramp(0.15, 0.7, share)) - (help.headStart ? 24 : 0);
  return skill + kind * clamp((wished - (rival.distance - me)) / 150, -0.2, 0.2);
}

/** One step. `at` is the player, `others` what the rival has to get round. */
export function stepRace(race: Race, at: Point, others: readonly Obstacle[], dt: number) {
  race.clock += dt;
  const track = raceTrack();
  if (race.clock > 0) {
    const main = progressOn(track, at, race.me, 12, 45);
    let [distance, away] = [main.distance, main.away];
    if (race.help.shortcut && race.me > forkAt() - 40) {
      const short = shortTrack();
      const other = progressOn(short, at, race.onShort ? race.me - (track.length - short.length) : race.me, 12, 45);
      // Both are counted by what is left to drive.
      if (race.onShort || other.away < away - 6) {
        if (!race.onShort && other.distance > forkAt()) race.onShort = true;
        if (race.onShort) [distance, away] = [other.distance + track.length - short.length, other.away];
      }
    }
    race.away = away;
    if (away < 24) race.me = clamp(distance, race.me - 12, race.me + 45);
    race.lostFor = away > 30 ? race.lostFor + dt : 0;
    race.left = max(0, track.length - race.me);
    if (race.left < 4 && race.myTime === null) race.myTime = race.clock;
  }
  if (race.clock > (race.help.headStart ? 2 : 0)) {
    // Past the line he rolls out.
    const over = race.rival.distance > track.length;
    stepRunner(track, race.rival, over ? 0.35 : rivalPace(race), others, dt, { away: 1.2, pull: 9.4 });
    if (over && race.rivalTime === null) race.rivalTime = race.clock;
  }
}
export const raceOver = (race: Race) => (race.rivalTime !== null && (race.myTime === null || race.myTime > race.rivalTime) ? "lost" : race.myTime !== null ? "won" : null);
/** Seconds ahead (positive) or behind. */
export const gapOf = (race: Race) => (race.me - race.rival.distance) / max(8, race.rival.speed);

export type Grade = "S" | "A" | "B" | "C";
export const gradeRace = (seconds: number, hits: number): Grade => {
  const all = seconds + hits * 2;
  return all <= 80 ? "S" : all <= 95 ? "A" : all <= 115 ? "B" : "C";
};

// ---- The chase ----

const COURIER = { grip: 6.5, brakes: 7, top: 21 };
/** In front of Mbak Sari's. */
const DOOR: Point = { x: 111.6, z: -311.4 };
let round: Track | undefined;
/** Round and round past her door, as the traffic there goes: whichever trip comes closest, since a new map plans them anew. */
export function chaseTrack(): Track {
  if (round) return round;
  let [best, away] = [planRoutes()[0]!.path, Infinity];
  for (const { path } of planRoutes())
    for (let d = 0; d < path.length; d += 4) {
      const p = path.spot(d);
      const far = hypot(p.x - DOOR.x, p.z - DOOR.z);
      if (far < away - 0.5) [best, away] = [path, far];
    }
  return (round = createTrack(best.points, COURIER, { closed: true, margin: 1.4, rounds: 24 }));
}

export const CATCH = { start: 24, near: 14, seconds: 4.5, far: 170, patience: 6, spurts: [0.34, 0.68], spurt: 3.2 };
export interface Chase {
  runner: Runner;
  /** 0 to 1. */
  caught: number;
  gap: number;
  farFor: number;
  time: number;
  going: boolean;
  /** Times he has got away with a spurt, and seconds of it left. */
  spurts: number;
  spurt: number;
  phase: "run" | "caught" | "lost";
}
/** Metres along the chase track closest to a place. */
export function nearestAlong(track: Track, at: Point) {
  let [best, away] = [0, Infinity];
  for (let d = 0; d < track.length; d += 6) {
    const p = track.path.spot(d);
    const far = hypot(p.x - at.x, p.z - at.z);
    if (far < away) [best, away] = [d, far];
  }
  return best;
}
/** He waits a little way ahead with the engine running, until somebody on wheels is right behind him. */
export const createChase = (from: Point, ahead = 40): Chase => ({ runner: createRunner(nearestAlong(chaseTrack(), from) + ahead), caught: 0, gap: ahead, farFor: 0, time: 0, going: false, spurts: 0, spurt: 0, phase: "run" });

export function stepChase(chase: Chase, at: Point & { speed: number }, onWheels: boolean, others: readonly Obstacle[], dt: number) {
  if (chase.phase !== "run") return;
  const track = chaseTrack();
  const here = placeRunner(track, chase.runner);
  chase.gap = hypot(here.x - at.x, here.z - at.z);
  if (!chase.going) {
    if (onWheels && chase.gap < CATCH.start) chase.going = true;
    else return;
  }
  chase.time += dt;
  // He looks over his shoulder: flat out when somebody is close, dawdling when nobody is, so that
  // whoever only cruises along keeps him in sight. In the end he tires, and they catch him too.
  const tired = 0.56 * ramp(25, 85, chase.time);
  chase.spurt = max(0, chase.spurt - dt);
  const pace = max(0.2, (chase.spurt > 0 ? 0.45 : 0) + 0.3 + 0.62 * (1 - ramp(14, 60, chase.gap)) - tired);
  stepRunner(track, chase.runner, pace, others, dt, { wide: 0.42, pull: chase.spurt > 0 ? 9 : 5.5, stop: 8 });
  const close = chase.gap < CATCH.near && chase.spurt <= 0 && chase.time > 2;
  chase.caught = clamp(chase.caught + (close ? dt / CATCH.seconds : chase.gap > 30 ? -dt * 0.05 : 0), 0, 1);
  if (chase.spurts < CATCH.spurts.length && chase.caught >= CATCH.spurts[chase.spurts]!) {
    chase.spurts++;
    chase.spurt = CATCH.spurt;
  }
  chase.farFor = chase.gap > CATCH.far ? chase.farFor + dt : 0;
  if (chase.caught >= 1) chase.phase = "caught";
  else if (chase.farFor > CATCH.patience) chase.phase = "lost";
}

// ---- Drifting for Budi ----

export const DRIFT = { seconds: 60, goal: 3000, slip: 0.2, pace: 5 };
export interface Drift {
  left: number;
  going: boolean;
  /** What is safe, what is still at risk, and what each metre counts. */
  score: number;
  chain: number;
  times: number;
  held: number;
  loose: number;
  best: number;
  phase: "run" | "won" | "lost";
}
export const createDrift = (): Drift => ({ left: DRIFT.seconds, going: false, score: 0, chain: 0, times: 1, held: 0, loose: 0, best: 0, phase: "run" });
export const slipOf = ({ speed, slide }: { speed: number; slide: number }) => (hypot(speed, slide) > 3 ? abs(Math.atan2(slide, abs(speed))) : 0);

/** One step. Tells what just happened, for the sign on screen. */
export function stepDrift(drift: Drift, car: { speed: number; slide: number }, hard: number, dt: number): "banked" | "broken" | null {
  if (drift.phase !== "run") return null;
  const pace = hypot(car.speed, car.slide);
  if (!drift.going) {
    if (pace > 3) drift.going = true;
    else return null;
  }
  drift.left = max(0, drift.left - dt);
  let event: "banked" | "broken" | null = null;
  const slip = slipOf(car);
  const sliding = slip > DRIFT.slip && pace > DRIFT.pace && slip < 2;
  if (hard > 0.25 && drift.chain > 0) {
    Object.assign(drift, { chain: 0, times: 1, held: 0, loose: 0 });
    event = "broken";
  } else if (sliding) {
    drift.held += dt;
    drift.loose = 0;
    drift.times = min(5, 1 + Math.floor(drift.held / 1.4));
    drift.chain += min(0.9, slip) * min(18, pace) * 9 * drift.times * dt;
  } else if (drift.chain > 0 && (drift.loose += dt) > 0.9) {
    drift.score += Math.round(drift.chain);
    drift.best = max(drift.best, Math.round(drift.chain));
    Object.assign(drift, { chain: 0, times: 1, held: 0, loose: 0 });
    event = "banked";
  }
  // The last slide counts in full when the clock runs out in the middle of it.
  if (drift.score + drift.chain >= DRIFT.goal && (!sliding || drift.left <= 0)) {
    drift.score += Math.round(drift.chain);
    drift.chain = 0;
    drift.phase = "won";
  } else if (drift.left <= 0) drift.phase = "lost";
  return event;
}

// ---- Something fragile, against the clock ----

export interface Load {
  left: number;
  whole: number;
  /** 1 is whole, 0 is broken. */
  state: number;
  near: number;
  phase: "run" | "won" | "lost";
  why: "time" | "broken" | null;
}
/** Enough for somebody who keeps moving at `pace` metres a second, and a bit. */
export function createLoad(from: Point, to: Point, pace = 12.5, way = [from, ...createRoute(to, 1)(from)]): Load {
  const seconds = Math.round(createPath(way).length / pace + 14);
  return { left: seconds, whole: seconds, state: 1, near: 0, phase: "run", why: null };
}
export interface Bumps {
  /** How hard the last knock was, only in the moment of it. */
  hit: number;
  /** Metres per second sideways. */
  slide: number;
  passed: boolean;
}
export const CLOSE_CALL = 2;
export function stepLoad(load: Load, { hit, slide, passed }: Bumps, dt: number, tough = 1) {
  if (load.phase !== "run") return;
  load.left = max(0, load.left - dt);
  load.state = max(0, load.state - (hit * 0.6 + max(0, abs(slide) - 3.5) * 0.035 * dt) / tough);
  if (passed) {
    load.near++;
    load.left += CLOSE_CALL;
  }
  if (load.state <= 0) Object.assign(load, { phase: "lost", why: "broken" });
  else if (load.left <= 0) Object.assign(load, { phase: "lost", why: "time" });
}

/** Watches for vehicles passed closely and fast. Each counts once until it is well away again. */
export function createPassing() {
  const close = new Set<Obstacle>();
  return (at: Point & { heading: number; speed: number }, wide: number, others: readonly Obstacle[], bumped: boolean): boolean => {
    let passed = false;
    const ahead = forward(at.heading);
    for (const o of others) {
      const [dx, dz] = [o.x - at.x, o.z - at.z];
      if (abs(dx) > 12 || abs(dz) > 12) {
        close.delete(o);
        continue;
      }
      const along = dx * ahead.x + dz * ahead.z;
      const room = abs(dx * ahead.z - dz * ahead.x) - o.halfWidth - wide;
      if (abs(along) < o.halfLength + 1 && room < 1.2 && abs(at.speed) > 9 && !close.has(o)) {
        close.add(o);
        if (!bumped) passed = true;
      }
    }
    return passed;
  };
}

// ---- The stuck shutter ----

/** The shutter gives way when it is pulled in time: once every `beat` seconds. */
export const SHUTTER = { beat: 1.05, needed: 5, good: 0.24 };
export interface Shutter {
  clock: number;
  /** Good pulls so far, and how high it hangs: it sags between them. */
  pulls: number;
  high: number;
  last: number;
  done: boolean;
}
export const createShutter = (): Shutter => ({ clock: 0, pulls: 0, high: 0, last: -9, done: false });
/** How far the moment is from the beat, in seconds. Below zero is early. */
export const offBeat = (clock: number) => {
  const part = ((clock % SHUTTER.beat) + SHUTTER.beat) % SHUTTER.beat;
  return part > SHUTTER.beat / 2 ? part - SHUTTER.beat : part;
};
export function pullShutter(s: Shutter): "good" | "miss" {
  if (s.done || s.clock - s.last < 0.35) return "miss";
  s.last = s.clock;
  if (abs(offBeat(s.clock)) > SHUTTER.good) {
    // A wrong pull costs a little, never everything.
    s.pulls = max(0, s.pulls - 0.5);
    return "miss";
  }
  s.pulls = min(SHUTTER.needed, s.pulls + 1);
  if (s.pulls >= SHUTTER.needed) s.done = true;
  return "good";
}
export function stepShutter(s: Shutter, dt: number) {
  s.clock += dt;
  const goal = s.pulls / SHUTTER.needed;
  s.high += (goal - s.high) * (1 - exp(-dt * (goal > s.high ? 9 : 2.5)));
  if (!s.done) s.high = max(0, s.high - 0.02 * dt * sign(s.high));
}

/** What the signs lead to on the way round, and metres from where each counts. */
let gates: { at: Point; from: number; name: string }[] | undefined;
export const raceGates = () => (gates ??= [
  { at: CORNER, from: 0, name: "Kayutangan" },
  { at: SEMERU, from: nearestAlong(raceTrack(), CORNER) - 25, name: "Jl. Semeru" },
  { at: FINISH, from: nearestAlong(raceTrack(), SEMERU) - 25, name: "Finish" },
]);
