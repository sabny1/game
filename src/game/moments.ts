// Small things that happen around the player without needing them: a motorbike breaks
// down, a cat crosses, it starts to rain. A director starts one every so often. Each
// event is a generator that is resumed every frame and cleans up after itself.
// Plain data and maths; Life.tsx draws what is in `things` and `vehicles`.
import type { Around, Crowd, Person } from "./crowd.ts";
import { type Car, MODELS, park, unpark } from "./drive.ts";
import { createRandom, CURB_HEIGHT, forward, type Path, planRoutes, type Point, roadDistance } from "./layout.ts";
import { type Doing, turnTo } from "./poses.ts";
import type { Obstacle } from "./ride.ts";
import { BACKING, type Bay, inMarket, type PlaceKind } from "./spots.ts";
import type { Noise } from "./world.ts";

export const KINDS = ["breakdown", "pedlar", "honking", "parking", "rain", "busker", "cat", "roadworks", "football", "pickup", "pigeons", "photo"] as const;
export type Kind = (typeof KINDS)[number];

/** The same thing does not happen again for this many seconds. */
export const COOLDOWN = 300;
const MOST = 3;

export interface Thing extends Point {
  /** A shape in life.glb. "cart" is the snack cart from the street. */
  shape: string;
  y: number;
  heading: number;
  tilt?: number;
  size?: number;
  colour?: string;
}
export interface Vehicle extends Point {
  /** A shape in vehicles.glb. */
  shape: string;
  heading: number;
  colour: string;
  rolled: number;
  lean?: number;
}
export interface Stage {
  crowd: Crowd;
  cars: readonly Car[];
  bays: readonly Bay[];
  around: Around;
  /** The Sunday market is about to begin, or on. */
  closed: boolean;
  /** How hard it rains by the calendar. */
  sky: number;
  noise(kind: Noise["kind"], at: Point, tone?: number): void;
}
type Act = Generator<void, void, Stage>;
interface Running {
  kind: Kind;
  act: Act;
  /** Roughly where it happens. */
  at: Point;
  since: number;
}

const daylight = (hour: number) => hour > 5.6 && hour < 17.9;
/** How likely each event is, by the place and the hour. 0 rules it out. */
export function likely(kind: Kind, place: PlaceKind, hour: number): number {
  const evening = hour > 17.5 || hour < 1;
  const night = hour >= 22.5 || hour < 5;
  switch (kind) {
    case "breakdown":
      return 1;
    case "pedlar":
      return night ? 0.2 : place === "ijen" ? 1.6 : 1;
    case "honking":
      return night ? 0.2 : place === "kayutangan" ? 1.8 : 1;
    case "parking":
      return night ? 0 : place === "kayutangan" || evening ? 1.8 : 1;
    // Rain has its own calendar, in weather.ts.
    case "rain":
      return 0;
    case "busker":
      return night || hour < 10 ? 0 : (evening ? 2.6 : 0.8) * (place === "kayutangan" ? 2 : place === "ijen" ? 0.3 : 0.7);
    case "cat":
      return evening ? 1.6 : 1;
    case "roadworks":
      return daylight(hour) ? (place === "ijen" ? 1.5 : 0.8) : 0.3;
    case "football":
      return hour > 14.5 && hour < 17.8 ? (place === "park" ? 3 : 1) : 0;
    case "pickup":
      return night ? 0 : 1.4;
    case "pigeons":
      return daylight(hour) ? (place === "park" ? 3 : place === "ijen" ? 1.5 : 0.5) : 0;
    case "photo":
      return night ? 0 : place === "kayutangan" || place === "park" ? 1.8 : 0.9;
  }
}

// ---- Where the lanes are ----

interface Lane {
  route: number;
  distance: number;
  x: number;
  z: number;
  heading: number;
}
let lanes: Map<number, Lane[]> | undefined;
const CELL = 40;
const keyOf = (x: number, z: number) => (Math.floor(x / CELL) + 500) * 1000 + Math.floor(z / CELL) + 500;
function lanesNear({ x, z }: Point, reach: number): Lane[] {
  if (!lanes) {
    lanes = new Map();
    planRoutes().forEach(({ path }, route) => {
      for (let d = 0; d < path.length; d += 4) {
        const at = path.at(d);
        const key = keyOf(at.x, at.z);
        const cell = lanes!.get(key);
        const lane = { route, distance: d, ...at };
        if (cell) cell.push(lane);
        else lanes!.set(key, [lane]);
      }
    });
  }
  const out: Lane[] = [];
  for (let i = Math.floor((x - reach) / CELL); i <= Math.floor((x + reach) / CELL); i++)
    for (let j = Math.floor((z - reach) / CELL); j <= Math.floor((z + reach) / CELL); j++) for (const lane of lanes.get((i + 500) * 1000 + j + 500) ?? []) if (Math.hypot(lane.x - x, lane.z - z) < reach) out.push(lane);
  return out;
}
const leftOf = (heading: number) => forward(heading + Math.PI / 2);
const beside = (at: Point & { heading: number }, left: number, ahead = 0) => {
  const [l, f] = [leftOf(at.heading), forward(at.heading)];
  return { x: at.x + l.x * left + f.x * ahead, z: at.z + l.z * left + f.z * ahead };
};
/** Metres from the lane to the kerb on the left, up to `most`. */
export function kerbAt(at: Point & { heading: number }, most = 7): number {
  for (let v = 0; v < most; v += 0.2) {
    const p = beside(at, v);
    if (roadDistance(p.x, p.z) > 0) return v;
  }
  return most;
}
/** Can cars go round something in their lane here, `over` metres to the right, with nobody coming the other way? */
export function roomToPass(path: Path, distance: number, over: number, long: number): boolean {
  for (let d = distance - 14; d <= distance + long + 12; d += 4) {
    const at = path.at(d);
    const p = beside(at, -over);
    const edge = beside(at, -over - 1.3);
    if (roadDistance(p.x, p.z) > -0.4 || roadDistance(edge.x, edge.z) > 0) return false;
    for (const other of lanesNear(p, 9)) {
      const across = Math.abs((other.x - p.x) * leftOf(at.heading).x + (other.z - p.z) * leftOf(at.heading).z);
      if (Math.cos(other.heading - at.heading) < 0.5 && across < 2.6) return false;
    }
  }
  return true;
}

// ---- The director ----

export function createMoments(seed = 5) {
  const random = createRandom(seed);
  const between = (a: number, b: number) => a + random() * (b - a);
  const things = new Set<Thing>();
  const vehicles = new Set<Vehicle>();
  const detours = new Set<Obstacle>();
  const obstacles = new Set<Obstacle>();
  const running: Running[] = [];
  /** When each kind ended last. */
  const ended = new Map<Kind, number>();
  const history: { kind: Kind; from: number; to: number; x: number; z: number }[] = [];
  let time = 0;
  let next = 3;
  let arrivals = -1;
  /** Just after an arrival, the scene may already be set in plain view. */
  let opening = false;

  // ---- Steps that events are made of ----

  function* wait(seconds: number): Act {
    const until = time + seconds;
    while (time < until) yield;
  }
  let dt = 0;
  /** Walks an actor to a place in a straight line. */
  function* walk(person: Person, to: Point, speed = 1.3, doing: Doing = "walk"): Act {
    person.doing = doing;
    while (person.active) {
      const [dx, dz] = [to.x - person.x, to.z - person.z];
      const gap = Math.hypot(dx, dz);
      if (gap < 0.05) break;
      const step = Math.min(gap, speed * dt);
      person.x += (dx / gap) * step;
      person.z += (dz / gap) * step;
      person.lift += ((roadDistance(person.x, person.z) > 0 ? CURB_HEIGHT : 0) - person.lift) * Math.min(1, dt * 12);
      person.pace = speed;
      face(person, Math.atan2(-dx, -dz));
      yield;
    }
    person.pace = 0;
    person.doing = "stand";
  }
  const face = (person: Person, heading: number) => {
    person.heading += turnTo(person.heading, heading) * (1 - Math.exp(-dt * 6));
  };
  const towards = (from: Point, to: Point) => Math.atan2(-(to.x - from.x), -(to.z - from.z));
  /** Waits for somebody who was summoned, then takes them over. */
  function* arrive(person: Person, distance: number, limit = 70): Generator<void, boolean, Stage> {
    const until = time + limit;
    while (person.active && person.job.kind === "walk") {
      const left = (distance - person.job.distance) * person.job.way;
      if (left < 0.6) return true;
      if (time > until) return false;
      yield;
    }
    return false;
  }
  const far = ({ around }: Stage, p: Point) => Math.hypot(p.x - around.x, p.z - around.z);
  const hidden = ({ crowd, around }: Stage, p: Point) => opening || !crowd.inSight(around, p, 100);
  const pick = <T,>(list: readonly T[]): T | undefined => list[Math.floor(random() * list.length)];
  const add = <T,>(set: Set<T>, item: T): T => {
    set.add(item);
    return item;
  };
  const sendOff = ({ crowd, around }: Stage, ...actors: (Person | null)[]) => actors.forEach((actor) => actor?.active && actor.job.kind === "act" && crowd.dismiss(actor, around));

  // ---- What can happen ----

  /** A motorbike sputters, rolls to the kerb and will not start. */
  function* breakdown(stage: Stage): Act {
    const { crowd, cars, around } = stage;
    const car = pick(
      cars.filter((c) => {
        const { riders } = MODELS[c.model]!;
        if (c.off || riders?.length !== 1 || c.speed < 3 || c.pause) return false;
        const gap = far(stage, c.body);
        if (gap < 10 || gap > 58) return false;
        const stop = c.route.path.at(c.distance + 13);
        return far(stage, stop) < 45 && kerbAt(stop) < 8 && !(stage.closed && inMarket(stop)) && roomToPass(c.route.path, c.distance + 13, 1, 16);
      }),
    );
    if (!car) return;
    const { path } = car.route;
    let bike: Vehicle | null = null;
    let owner: Person | null = null;
    let block: Obstacle | null = null;
    try {
      here(car.body);
      for (let k = 0; k < 3; k++) {
        stage.noise("engine-fails", car.body, k);
        car.pull = kerbAt(path.at(car.distance), 8) - 0.75;
        if (k === 2) car.pause = 60;
        yield* wait(1.1);
      }
      const limit = time + 7;
      while (car.speed > 0.15 && time < limit) yield;
      const pose = () => ({ ...beside(path.at(car.distance), car.aside), heading: path.at(car.distance).heading });
      const at = pose();
      const aside = car.aside;
      owner = crowd.hire({ ...beside(at, 0.62, -0.1), heading: at.heading - Math.PI / 2 }, "stand", around.hour, ["raka", "dito", "eko", "slamet", "bima"]);
      if (!owner) return;
      const seat = beside(at, 0.62, -0.1);
      owner.lift = roadDistance(seat.x, seat.z) > 0 ? CURB_HEIGHT : 0;
      const { name, halfWidth, halfLength } = MODELS[car.model]!;
      park(car);
      bike = add(vehicles, { shape: name, ...at, colour: car.colour, rolled: car.distance, lean: 0.12 });
      block = add(detours, { ...at, halfWidth: halfWidth + 0.35, halfLength });
      Object.assign(car.body, at);
      yield* wait(2.5);
      owner.doing = "crouch";
      const fix = time + between(15, 22);
      while (time < fix) {
        yield* wait(between(3, 5));
        if (owner.mood === "calm") stage.noise("engine-fails", at, 1);
      }
      owner.doing = "stand";
      yield* wait(1.5);
      // It has to be pushed.
      owner.doing = "push";
      const push = car.distance + between(14, 22);
      while (car.distance < push) {
        const line = path.at(car.distance + 4);
        if (kerbAt(line) > 7) break;
        const step = owner.mood === "calm" ? 0.85 * dt : 0;
        car.distance += step;
        const now = { ...beside(path.at(car.distance), aside), heading: path.at(car.distance).heading };
        Object.assign(bike, now, { rolled: bike.rolled + step, lean: 0.05 });
        Object.assign(block, now);
        Object.assign(car.body, now);
        Object.assign(owner, beside(now, 0.6, -0.35), { pace: step / Math.max(dt, 1e-3) });
        const ground = roadDistance(owner.x, owner.z) > 0 ? CURB_HEIGHT : 0;
        owner.lift += (ground - owner.lift) * Math.min(1, dt * 12);
        face(owner, now.heading);
        yield;
      }
      owner.pace = 0;
      owner.doing = "stand";
      stage.noise("engine-fails", bike, 2);
      yield* wait(1.6);
      stage.noise("engine-fails", bike, 3);
      yield* wait(0.8);
      // Back in the saddle.
      const others = cars.filter((c) => c !== car);
      const until = time + 25;
      car.pull = aside;
      while (!unpark(car, others) && time < until) yield;
      if (!car.off) Object.assign(car, { aside, speed: 0.6, pull: 0 });
    } finally {
      if (owner) crowd.release(owner);
      if (bike) vehicles.delete(bike);
      if (block) detours.delete(block);
      if (car.off) Object.assign(car.body, { x: 1e5, z: 1e5 });
      Object.assign(car, { pull: 0, pause: 0 });
      if (car.off) lost.add(car);
    }
  }

  /** A man pushes his snack cart along the pavement and taps a bowl. */
  function* pedlar(stage: Stage): Act {
    const { crowd, around } = stage;
    const target = pick(crowd.pavements().filter((p) => far(stage, p) > 6 && far(stage, p) < 22));
    const man = target && crowd.summon(target.walk, target.distance, around, ["slamet", "eko", "tono", "ahmad"]);
    if (!man) return;
    const cart = add(things, { shape: "cart", x: man.x, y: CURB_HEIGHT, z: man.z, heading: man.heading + Math.PI / 2, size: 0.86 });
    const block = add(detours, { x: man.x, z: man.z, heading: man.heading, halfWidth: 0.42, halfLength: 0.72 });
    try {
      man.easy = 0.72;
      if (man.job.kind === "walk") man.job.aside = 0;
      const until = time + 150;
      let bell = 0;
      while (man.active && (time < until || !hidden(stage, man))) {
        // Whoever pushes keeps going until out of sight.
        if (man.job.kind !== "walk") break;
        man.doing = "push";
        const p = beside({ x: man.x + man.ox, z: man.z + man.oz, heading: man.heading }, 0, 1.12);
        // Carts are pushed from the end.
        Object.assign(cart, p, { heading: man.heading + Math.PI / 2 });
        Object.assign(block, p, { heading: man.heading });
        here(man);
        if ((bell -= dt) < 0) {
          for (let k = 0; k < 3; k++) stage.noise("bell", p, k);
          bell = between(3.5, 6);
        }
        if (time > until - 90 && far(stage, man) > 70 && hidden(stage, man)) break;
        yield;
      }
    } finally {
      things.delete(cart);
      detours.delete(block);
      if (man.active) crowd.release(man);
    }
  }

  /** Somebody stops to look for an address, and the one behind has no patience. */
  function* honking(stage: Stage): Act {
    const { cars } = stage;
    const pairs: [Car, Car][] = [];
    for (const a of cars) {
      if (a.off || a.speed < 2 || a.pause || far(stage, a.body) > 42 || a.held < Infinity) continue;
      for (const b of cars) {
        if (a === b || b.off || b.speed < 2) continue;
        const [dx, dz] = [a.body.x - b.body.x, a.body.z - b.body.z];
        const f = forward(b.body.heading);
        const front = dx * f.x + dz * f.z;
        if (front > 4 && front < 26 && Math.abs(dx * f.z - dz * f.x) < 1.4 && Math.cos(a.body.heading - b.body.heading) > 0.9) pairs.push([a, b]);
      }
    }
    const pair = pick(pairs);
    if (!pair) return;
    const [lead, behind] = pair;
    try {
      here(lead.body);
      lead.pause = 9;
      const ready = time + 6;
      while (time < ready && (behind.speed > 0.8 || lead.speed > 0.5)) yield;
      for (const [who, seconds] of [[behind, 0.9], [behind, 0.5], [lead, 1.1], [behind, 0.8], [lead, 0.4], [lead, 0.6]] as const) {
        stage.noise("horn", who.body, who.model);
        yield* wait(seconds);
      }
    } finally {
      lead.pause = 0;
    }
    yield* wait(4);
  }

  /** A car backs into a yard while a parking attendant waves it in. */
  function* parking(stage: Stage): Act {
    const { crowd, cars, bays, around } = stage;
    const options = bays.flatMap((bay) => {
      const gap = far(stage, bay);
      if (gap > 65 || gap < 9 || crowd.people.some((p) => p.active && p.job.kind === "spot" && Math.hypot(p.x - bay.x, p.z - bay.z) < 2.6)) return [];
      const { path } = planRoutes()[bay.route]!;
      return cars.filter((c) => {
        const ahead = (bay.distance - c.distance + 9 * path.length) % path.length;
        return !c.off && !c.pause && c.route.path === path && /mpv|hatch|sedan|suv/.test(MODELS[c.model]!.name) && ahead > 12 && ahead < 130;
      }).map((car) => ({ bay, car }));
    });
    const option = pick(options);
    if (!option) return;
    const { bay, car } = option;
    const { path } = car.route;
    const lane = path.at(bay.distance);
    // The attendant stands by the bay, on the side the car comes from.
    const post = beside(lane, bay.deep - 1.2, -2.1);
    let guide: Person | null = null;
    let model: Vehicle | null = null;
    let block: Obstacle | null = null;
    try {
      here(bay);
      if (hidden(stage, post)) guide = crowd.hire({ ...post, heading: lane.heading - Math.PI / 2 }, "wait", around.hour, ["joko"]);
      else {
        const walkBy = crowd.pavements().filter((p) => Math.hypot(p.x - post.x, p.z - post.z) < 9).sort((a, b) => Math.hypot(a.x - post.x, a.z - post.z) - Math.hypot(b.x - post.x, b.z - post.z))[0];
        guide = walkBy ? crowd.summon(walkBy.walk, walkBy.distance, around, ["joko"]) : null;
        if (!guide || !(yield* arrive(guide, walkBy!.distance, 45))) return;
        crowd.recruit(guide);
        yield* walk(guide, post);
      }
      if (!guide) return;
      // The driver goes past the bay and stops.
      const stop = bay.distance + BACKING;
      const left = () => ((stop - car.distance + path.length * 9.5) % path.length) - path.length / 2;
      const until = time + 45;
      while (left() > 0.3) {
        if (time > until || left() < -4 || car.off) return;
        if (left() < 20) {
          guide.doing = "guide";
          face(guide, towards(guide, car.body));
        }
        if (left() < (car.speed * car.speed) / 14 + 0.4) car.pause = 6;
        if (car.pause && car.speed < 0.1) break;
        yield;
      }
      while (car.speed > 0.1) yield;
      const { name, halfWidth, halfLength } = MODELS[car.model]!;
      const start = { ...car.body };
      park(car);
      model = add(vehicles, { shape: name, x: start.x, z: start.z, heading: start.heading, colour: car.colour, rolled: 0 });
      block = add(obstacles, { ...start, halfWidth, halfLength });
      const [f, l] = [forward(start.heading), leftOf(start.heading)];
      const out = (bay.x - start.x) * l.x + (bay.z - start.z) * l.z;
      const back = -((bay.x - start.x) * f.x + (bay.z - start.z) * f.z);
      // A quarter of a circle, squeezed to end exactly in the bay.
      const round = Math.min(out - 0.4, BACKING);
      let whistle = 0;
      yield* wait(1);
      for (let way = 0; way < 1; way += (dt * 1.25) / ((Math.PI / 2) * BACKING + out - round)) {
        // Nobody backs into the player.
        const tail = { x: model.x - forward(model.heading).x * (halfLength + 0.8), z: model.z - forward(model.heading).z * (halfLength + 0.8) };
        while (Math.hypot(around.x - tail.x, around.z - tail.z) < 2 || Math.hypot(around.x - model.x, around.z - model.z) < halfLength) yield;
        const metres = way * ((Math.PI / 2) * BACKING + out - round);
        const a = Math.min(Math.PI / 2, metres / BACKING);
        const straight = Math.max(0, metres - (Math.PI / 2) * BACKING);
        const [along, over] = [-back * Math.sin(a), round * (1 - Math.cos(a)) + straight];
        const now = { x: start.x + f.x * along + l.x * over, z: start.z + f.z * along + l.z * over, heading: start.heading - a };
        Object.assign(model, now, { rolled: -metres });
        Object.assign(block, now);
        Object.assign(car.body, now);
        face(guide, towards(guide, model));
        guide.doing = "guide";
        if ((whistle -= dt) < 0) {
          stage.noise("whistle", guide);
          whistle = between(0.9, 1.5);
        }
        yield;
      }
      guide.doing = "wave";
      yield* wait(2);
      guide.doing = "wait";
      obstacles.delete(block);
      yield* wait(8);
      sendOff(stage, guide);
      done();
      // It stays until nobody looks.
      while (!hidden(stage, model) || far(stage, model) < 60) yield;
    } finally {
      sendOff(stage, guide);
      if (model) vehicles.delete(model);
      if (block) obstacles.delete(block);
      if (car.off) {
        Object.assign(car.body, { x: 1e5, z: 1e5 });
        lost.add(car);
      }
      Object.assign(car, { pause: 0 });
    }
  }

  /** It rains for as long as the calendar says. People see to themselves: crowd.ts. */
  function* pour(stage: Stage): Act {
    while (stage.sky > 0) {
      here(stage.around);
      yield;
    }
  }

  /** A guitar and a song beside the people on the terrace. */
  function* busker(stage: Stage): Act {
    const { crowd, around } = stage;
    const seats = crowd.people.filter((p) => p.active && p.job.kind === "spot" && /sit|eat|chat|listen/.test(p.doing));
    const target = pick(crowd.pavements().filter((p) => far(stage, p) > 5 && far(stage, p) < 26 && seats.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 9)));
    if (!target) return;
    const out = { x: -Math.cos(target.heading), z: Math.sin(target.heading) };
    const spot = [0.9, -0.9].map((s) => ({ x: target.x + out.x * s, z: target.z + out.z * s })).find((p) => crowd.free(p.x, p.z, 0.45) && roadDistance(p.x, p.z) > 0.7);
    if (!spot) return;
    const set = hidden(stage, spot);
    const player = set ? crowd.hire(spot, "guitar", around.hour, ["bima", "raka", "dito"]) : crowd.summon(target.walk, target.distance, around, ["bima", "raka", "dito"]);
    if (!player) return;
    let singer: Person | null = null;
    let amp: Thing | null = null;
    try {
      here(target);
      player.prop = "guitar";
      if (!set) {
        if (!(yield* arrive(player, target.distance))) return;
        crowd.recruit(player);
        player.prop = "guitar";
        yield* walk(player, spot);
      }
      const audience = seats.filter((s) => s.active).sort((a, b) => Math.hypot(a.x - spot.x, a.z - spot.z) - Math.hypot(b.x - spot.x, b.z - spot.z))[0] ?? around;
      const facing = towards(spot, audience);
      const [aside, before] = [beside({ ...spot, heading: facing }, 0.95), beside({ ...spot, heading: facing }, -0.7, 0.1)];
      if (set && crowd.free(aside.x, aside.z, 0.4) && roadDistance(aside.x, aside.z) > 0.5) singer = crowd.hire({ ...aside, heading: facing }, "sing", around.hour, ["nadia", "kiki", "lina"]);
      if (set && crowd.free(before.x, before.z, 0.3) && roadDistance(before.x, before.z) > 0.4) amp = add(things, { shape: "amp", ...before, y: CURB_HEIGHT, heading: facing + Math.PI });
      if (set) player.heading = facing;
      const until = time + between(55, 75);
      let beat = 0;
      let bar = 0;
      while (time < until || (set && !hidden(stage, spot) && time < until + 40)) {
        face(player, facing);
        player.doing = player.mood === "calm" ? "guitar" : player.doing;
        if ((beat -= dt) < 0 && player.mood === "calm") {
          stage.noise("strum", spot, bar++);
          beat += 0.3;
        }
        yield;
      }
      if (amp && !hidden(stage, spot)) while (!hidden(stage, spot) && time < until + 90) yield;
    } finally {
      if (amp) things.delete(amp);
      const guitarist = player;
      if (guitarist.active) crowd.release(guitarist);
      sendOff(stage, singer);
    }
  }

  /** A cat looks left and right, more or less, and trots over. */
  function* cat(stage: Stage): Act {
    const { crowd, around } = stage;
    const options = crowd.pavements().filter((p) => far(stage, p) > 9 && far(stage, p) < 34);
    let way: { from: Point; kerb: Point; to: Point } | null = null;
    for (let k = 0; k < 14 && !way; k++) {
      const p = pick(options);
      if (!p) break;
      // Off the walk line, the street is where it gets nearer.
      const side = [1, -1].map((s) => ({ x: Math.cos(p.heading) * s, z: -Math.sin(p.heading) * s })).sort((a, b) => roadDistance(p.x + a.x, p.z + a.z) - roadDistance(p.x + b.x, p.z + b.z))[0]!;
      const on = (v: number) => ({ x: p.x + side.x * v, z: p.z + side.z * v });
      let near = 0;
      while (near < 6 && roadDistance(on(near).x, on(near).z) > 0) near += 0.2;
      let over = near + 1;
      while (over < 26 && roadDistance(on(over).x, on(over).z) < 0) over += 0.2;
      let start = -0.5;
      while (start > -7 && crowd.free(on(start - 0.4).x, on(start - 0.4).z, 0.15)) start -= 0.4;
      if (near >= 6 || over >= 26 || !crowd.free(on(over + 2.5).x, on(over + 2.5).z, 0.2)) continue;
      way = { from: on(start), kerb: on(near - 0.45), to: on(over + 2.5) };
    }
    if (!way) return;
    const { from, kerb, to } = way;
    const coat = pick(["#c47a2c", "#2a2725", "#b9b2a6", "#77685a", "#d8d2c6"])!;
    const body = add(things, { shape: "cat-0", ...from, y: CURB_HEIGHT, heading: towards(from, to), colour: coat, size: 1.06 });
    let block: Obstacle | null = null;
    try {
      here(kerb);
      let step = 0;
      const trot = function* (goal: Point, speed: number): Act {
        for (;;) {
          const [dx, dz] = [goal.x - body.x, goal.z - body.z];
          const gap = Math.hypot(dx, dz);
          if (gap < 0.06) return;
          const metres = Math.min(gap, speed * dt);
          body.x += (dx / gap) * metres;
          body.z += (dz / gap) * metres;
          body.heading = Math.atan2(-dx, -dz);
          body.y += ((roadDistance(body.x, body.z) > 0 ? CURB_HEIGHT : 0) - body.y) * Math.min(1, dt * 14);
          step += metres * 9.5;
          body.shape = `cat-${Math.floor(step) % 4}`;
          if (block) Object.assign(block, { x: body.x, z: body.z });
          yield;
        }
      };
      yield* trot(kerb, 1.1);
      stage.noise("miaow", body);
      const limit = time + 25;
      const clear = () =>
        stage.cars.every(({ body: b, speed, off }) => {
          if (off || speed < 0.5) return true;
          const f = forward(b.heading);
          const [dx, dz] = [kerb.x - b.x, kerb.z - b.z];
          const front = dx * f.x + dz * f.z;
          return Math.abs(dx * f.z - dz * f.x) > 14 || front < -3 || front > 30 || (front > 13 && speed < 7);
        }) && !(around.threat && Math.hypot(around.threat.vx, around.threat.vz) > 4 && Math.hypot(around.threat.x - kerb.x, around.threat.z - kerb.z) < 32);
      yield* wait(1.2);
      while (!clear() && time < limit) yield;
      if (time >= limit) {
        yield* trot(from, 1.4);
        return;
      }
      block = add(obstacles, { x: body.x, z: body.z, heading: body.heading, halfWidth: 0.3, halfLength: 0.35 });
      yield* trot(to, 2.6);
      obstacles.delete(block);
      block = null;
      yield* wait(1.5);
      const off = beside({ ...to, heading: towards(from, to) }, 0, 5);
      if (crowd.free(off.x, off.z, 0.2)) yield* trot(off, 1);
      done();
      while (!hidden(stage, body) && far(stage, body) < 40) yield;
    } finally {
      things.delete(body);
      if (block) obstacles.delete(block);
    }
  }

  /** One lane is dug up: cones, a barrier at either end, two workers and one who waves cars past. */
  function* roadworks(stage: Stage): Act {
    const { crowd, around } = stage;
    const long = 9;
    const lane = pick(
      lanesNear(around, 70).filter((l) => {
        const { path } = planRoutes()[l.route]!;
        const gap = far(stage, l);
        if (gap < 13 || !hidden(stage, l) || !hidden(stage, path.at(l.distance + long)) || (stage.closed && inMarket(l))) return false;
        const kerb = kerbAt(l, 9);
        if (kerb < 1.2 || kerb > 8.5 || Math.abs(Math.sin(path.at(l.distance + long + 6).heading - l.heading)) > 0.09 || Math.abs(Math.sin(path.at(l.distance - 8).heading - l.heading)) > 0.09) return false;
        if (crowd.zebras.some((z) => Math.hypot(z.x - l.x, z.z - l.z) < 20)) return false;
        return roomToPass(path, l.distance, 3.1, long);
      }),
    );
    if (!lane) return;
    const { path } = planRoutes()[lane.route]!;
    const kerb = kerbAt(lane, 9);
    const middle = path.at(lane.distance + long / 2);
    // Takes the lane of the traffic, against the kerb if that is near.
    const wide = Math.min(1.35, (kerb + 1) / 2);
    const v = Math.min(kerb - wide - 0.1, 1.2);
    if (stage.cars.some(({ body, off }) => !off && Math.hypot(body.x - middle.x, body.z - middle.z) < 11)) return;
    const block = add(detours, { ...beside(middle, v), heading: middle.heading, halfWidth: wide, halfLength: long / 2 });
    const put = (shape: string, along: number, across: number, heading = 0, extra: Partial<Thing> = {}) => add(things, { shape, ...beside(middle, v + across, along), y: 0, heading: middle.heading + heading, ...extra });
    const all = [
      put("dug", 0.4, 0.05), put("heap", 2.9, 0.15, 0.7, { size: 0.86 }), put("barricade", -long / 2, 0, Math.PI, { size: Math.min(1.3, wide) }), put("barricade", long / 2, 0, 0, { size: Math.min(1.3, wide) }), put("toolbox", -2.6, 0.5, 0.4),
      ...[-0.42, -0.2, 0.02, 0.24, 0.42].map((t, k) => put("cone", t * long, -wide - 0.05, k)),
      ...[1, 2, 3].map((k) => put("cone", -long / 2 - k * 1.5, -wide + k * wide * 0.5, k)),
    ];
    const crew: Person[] = [];
    try {
      here(middle);
      for (const [doing, along, across, turn, only] of [["dig", -0.9, 0.35, 0.2, ["joko"]], ["crouch", 1.7, -0.5, 2.6, ["slamet", "eko"]], ["guide", -long / 2 - 1.1, -0.1, Math.PI, ["tono", "slamet", "eko"]]] as const) {
        const worker = crowd.hire({ ...beside(middle, v + across, along), heading: middle.heading + turn }, doing, around.hour, only);
        if (!worker) continue;
        worker.lift = 0;
        if (doing === "dig") worker.prop = "shovel";
        crew.push(worker);
      }
      let scoop = 0;
      const until = time + 170;
      while (time < until || !(hidden(stage, middle) || far(stage, middle) > 105)) {
        if ((scoop += dt) > 2.73) {
          scoop = 0;
          stage.noise("shovel", middle);
        }
        const [digger] = crew;
        if (digger?.active && digger.mood === "calm") digger.doing = "dig";
        if (far(stage, middle) > 120 || (stage.closed && inMarket(middle) && hidden(stage, middle))) break;
        yield;
      }
    } finally {
      detours.delete(block);
      all.forEach((thing) => things.delete(thing));
      crew.forEach(crowd.release);
    }
  }

  /** Three children and a ball. */
  function* football(stage: Stage): Act {
    const { crowd, around } = stage;
    const grass = crowd.nearSpots().map((i) => crowd.spots[i]!).filter((s) => /train|chat|sweep/.test(s.kind) && far(stage, s) > 9 && far(stage, s) < 42 && roadDistance(s.x, s.z) > 5.5 && hidden(stage, s) && [0, 1, 2, 3, 4, 5].every((k) => crowd.free(s.x + Math.sin(k) * 2.9, s.z + Math.cos(k) * 2.9, 0.3)) && !crowd.people.some((p) => p.active && Math.hypot(p.x - s.x, p.z - s.z) < 3.6));
    const middle = pick(grass);
    if (!middle) return;
    const turn = random() * 6;
    const team: Person[] = [];
    const ball = add(things, { shape: "football", x: middle.x, z: middle.z, y: CURB_HEIGHT, heading: 0 });
    try {
      here(middle);
      [0, 1, 2].forEach((k) => {
        const a = turn + (k / 3) * Math.PI * 2;
        const at = { x: middle.x + Math.sin(a) * 2.7, z: middle.z + Math.cos(a) * 2.7 };
        const child = crowd.hire({ ...at, heading: towards(at, middle) }, "play", around.hour, ["rangga", "dito", "bima", "raka", "eko", "slamet"]);
        if (!child) return;
        Object.assign(child, { height: 0.74 + k * 0.03, girth: 0.82 });
        team.push(child);
      });
      if (team.length < 2) return;
      let holder = 0;
      const until = time + between(70, 110);
      while (time < until || !hidden(stage, middle)) {
        const from = team[holder]!;
        holder = (holder + 1 + (random() < 0.35 ? 1 : 0)) % team.length;
        const to = team[holder]!;
        if (from === to) continue;
        stage.noise("ball", from);
        const [a, b] = [beside(from, -0.1, 0.42), beside(to, 0.1, 0.42)];
        const long = Math.hypot(a.x - b.x, a.z - b.z);
        const high = random() < 0.4 ? 0.7 : 0.08;
        for (let t = 0; t < 1; t += dt / (long / 5.2)) {
          Object.assign(ball, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y: CURB_HEIGHT + high * 4 * t * (1 - t), heading: towards(a, b), tilt: -(t * long) / 0.11 });
          for (const child of team) if (child.mood === "calm") face(child, towards(child, ball));
          yield;
        }
        yield* wait(between(0.35, 1));
        if (time > until + 80) return;
      }
    } finally {
      things.delete(ball);
      team.forEach(crowd.release);
    }
  }

  /** An angkot pulls over for somebody at the kerb, or lets somebody out. */
  function* pickup(stage: Stage): Act {
    const { crowd, cars, around } = stage;
    const options = cars.flatMap((car) => {
      if (car.off || car.pause || MODELS[car.model]!.name !== "angkot" || far(stage, car.body) > 75) return [];
      return crowd.people.filter((p) => {
        if (!p.active || p.mood !== "calm" || !(p.job.kind === "spot" ? /wait|phone/.test(p.doing) : p.job.kind === "walk" && p.doing === "walk" && !p.job.leader) || far(stage, p) > 40) return false;
        const f = forward(car.body.heading);
        const [dx, dz] = [p.x - car.body.x, p.z - car.body.z];
        const front = dx * f.x + dz * f.z;
        return front > 16 && front < 60 && dx * f.z - dz * f.x > 1.5 && dx * f.z - dz * f.x < 8;
      }).map((person) => ({ car, person }));
    });
    const option = pick(options);
    if (!option) return;
    const { car, person } = option;
    const { path } = car.route;
    try {
      here(person);
      crowd.recruit(person);
      person.prop = null;
      person.doing = "wave";
      const until = time + 16;
      const front = () => {
        const f = forward(car.body.heading);
        return (person.x - car.body.x) * f.x + (person.z - car.body.z) * f.z;
      };
      while (front() > 1.2 + (car.speed * car.speed) / 14) {
        if (time > until) return;
        face(person, towards(person, car.body));
        if (front() < 22) car.pull = Math.max(0, Math.min(3.2, kerbAt(path.at(car.distance)) - 1.35));
        yield;
      }
      car.pause = 14;
      while (car.speed > 0.1) yield;
      // The door is on the left, behind the driver.
      const door = beside(car.body, 1.05, -0.55);
      yield* walk(person, door, 1.5);
      if (person.active && Math.hypot(person.x - door.x, person.z - door.z) < 0.4) crowd.release(person);
      yield* wait(1.4);
      stage.noise("horn", car.body, car.model);
      car.pause = 0;
      car.pull = 0;
      yield* wait(3);
    } finally {
      Object.assign(car, { pause: 0, pull: 0 });
      if (person.active && person.job.kind === "act") crowd.dismiss(person, around);
    }
  }

  /** A flock comes down, pecks about, and leaves when somebody gets too close. */
  function* pigeons(stage: Stage): Act {
    const { crowd, around } = stage;
    const clear = (p: Point) => crowd.free(p.x, p.z, 1) && roadDistance(p.x, p.z) > 1.2 && !crowd.people.some((o) => o.active && Math.hypot(o.x - p.x, o.z - p.z) < 3.5);
    const middle = pick([...crowd.pavements(), ...crowd.nearSpots().map((i) => crowd.spots[i]!)].filter((p) => far(stage, p) > 6 && far(stage, p) < 26 && !("market" in p && p.market) && clear(p)));
    if (!middle) return;
    const from = random() * 6.3;
    const flock = Array.from({ length: 11 }, (_, k) => {
      const [a, r] = [k * 2.4, 0.5 + 1.5 * Math.sqrt(k / 11)];
      const ground = { x: middle.x + Math.sin(a) * r, z: middle.z + Math.cos(a) * r };
      const bird = add(things, { shape: "bird-1", x: 0, y: 40, z: 0, heading: 0, tilt: 0, colour: pick(["#5b6068", "#7c828b", "#3c3f45", "#a9a49a", "#6f6a66"])! });
      return { bird, ground, own: random(), turn: random() * 6 };
    });
    const flap = (own: number) => (Math.floor(time * 13 + own * 9) % 2 ? "bird-1" : "bird-2");
    /** t runs from 0 on the ground to 1 high above. */
    const fly = ({ bird, ground, own }: (typeof flock)[number], t: number, heading: number, down: boolean) => {
      const out = t * t * 34 + t * 6;
      Object.assign(bird, { x: ground.x + Math.sin(heading) * out, z: ground.z + Math.cos(heading) * out, y: CURB_HEIGHT + 13 * t + 1.2 * Math.sin(t * Math.PI) * own, heading: heading + (down ? 0 : Math.PI), tilt: down ? -0.25 : 0.4, shape: flap(own) });
    };
    try {
      here(middle);
      const landing = time;
      while (time < landing + 5) {
        for (const one of flock) {
          const t = Math.max(0, 1 - (time - landing - one.own) / 3.6);
          if (t > 0) fly(one, t, from, true);
          else Object.assign(one.bird, one.ground, { y: CURB_HEIGHT, shape: "bird-0", heading: one.turn, tilt: 0 });
        }
        yield;
      }
      const until = time + between(28, 45);
      const scared = () => {
        const { threat } = around;
        if (Math.hypot(around.x - middle.x, around.z - middle.z) < 3.6 || (threat && Math.hypot(threat.vx, threat.vz) > 3 && Math.hypot(threat.x - middle.x, threat.z - middle.z) < 9)) return true;
        return crowd.people.some((p) => p.active && Math.abs(p.x - middle.x) < 2.4 && Math.abs(p.z - middle.z) < 2.4);
      };
      while (time < until && !scared()) {
        for (const { bird, ground, own, turn } of flock) {
          // A few quick steps, a peck, a look around.
          const beat = time * 0.45 + own * 7;
          const phase = beat % 1;
          const stepping = phase < 0.3;
          bird.heading = turn + Math.floor(beat) * 1.9;
          bird.tilt = phase > 0.45 && phase < 0.8 ? -0.75 * Math.abs(Math.sin((phase - 0.45) * 18)) : 0;
          if (stepping) {
            const f = forward(bird.heading);
            const back = Math.hypot(bird.x - middle.x + f.x * 0.2, bird.z - middle.z + f.z * 0.2) > 2.2 ? -1 : 1;
            ground.x += f.x * dt * 0.35 * back;
            ground.z += f.z * dt * 0.35 * back;
            if (back < 0) bird.heading += Math.PI;
            Object.assign(bird, { x: ground.x, z: ground.z });
          }
        }
        yield;
      }
      stage.noise("wings", middle);
      const off = time;
      const leave = Math.atan2(middle.x - around.x, middle.z - around.z) + between(-0.6, 0.6);
      while (time < off + 4.4) {
        for (const one of flock) fly(one, Math.max(0, Math.min(1, (time - off - one.own * 0.35) / 3.8)), leave + (one.own - 0.5) * 0.5, false);
        yield;
      }
    } finally {
      flock.forEach(({ bird }) => things.delete(bird));
    }
  }

  /** Two friends stop to take each other's picture. */
  function* photo(stage: Stage): Act {
    const { crowd } = stage;
    const pairs = crowd.people.flatMap((friend) => {
      const { job } = friend;
      if (!friend.active || job.kind !== "walk" || !job.leader?.active || job.leader.job.kind !== "walk" || friend.doing !== "walk" || job.leader.doing !== "walk") return [];
      const lead = job.leader;
      const ahead = beside(lead, 0, 2.3);
      return far(stage, lead) > 5 && far(stage, lead) < 30 && crowd.free(ahead.x, ahead.z, 0.3) && roadDistance(ahead.x, ahead.z) > 0.5 ? [[lead, friend] as const] : [];
    });
    const pair = pick(pairs);
    if (!pair) return;
    const [model, camera] = pair;
    try {
      here(model);
      const spot = beside(model, 0, 2.3);
      crowd.recruit(camera);
      crowd.recruit(model);
      yield* walk(model, spot, 1.5);
      const shoot = function* (who: Person, whom: Person): Act {
        who.prop = "phone";
        who.doing = "photo";
        whom.doing = "smile";
        whom.prop = null;
        for (let k = 0; k < 3; k++) {
          const until = time + between(1.6, 2.6);
          while (time < until) {
            face(who, towards(who, whom));
            face(whom, towards(whom, who));
            yield;
          }
          stage.noise("shutter", who);
        }
        who.prop = null;
      };
      yield* shoot(camera, model);
      yield* wait(0.8);
      yield* shoot(model, camera);
      // And both look at how it turned out.
      yield* walk(camera, beside({ ...model, heading: model.heading }, 0.6), 1.4);
      model.prop = "phone";
      model.doing = "phone";
      camera.doing = "listen";
      const until = time + 5;
      while (time < until) {
        face(camera, model.heading - 0.5);
        yield;
      }
    } finally {
      sendOff(stage, model, camera);
    }
  }

  const ACTS: Record<Kind, (stage: Stage) => Act> = { breakdown, pedlar, honking, parking, rain: pour, busker, cat, roadworks, football, pickup, pigeons, photo };
  /** Cars taken off the road by an event come back where nobody sees it. */
  const lost = new Set<Car>();

  let current: Running | null = null;
  /** Events that are over as such, while something of them still stands about. */
  const quiet = new Set<Running>();
  const here = ({ x, z }: Point) => {
    if (current) current.at = { x, z };
  };
  const done = () => {
    if (!current || quiet.has(current)) return;
    quiet.add(current);
    close(current);
  };
  function close({ kind, since, at }: Running) {
    ended.set(kind, time);
    history.push({ kind, from: since, to: time, ...at });
  }
  function end(run: Running) {
    running.splice(running.indexOf(run), 1);
    if (!quiet.delete(run)) close(run);
  }

  const ready = (kind: Kind) => !running.some((run) => run.kind === kind) && time - (ended.get(kind) ?? -Infinity) >= COOLDOWN;
  /** Starts an event if there is a good place for it now. */
  function start(kind: Kind, stage: Stage, inView = opening): boolean {
    if (!ready(kind)) return false;
    opening = inView;
    const run: Running = { kind, act: ACTS[kind](stage), at: { x: stage.around.x, z: stage.around.z }, since: time };
    current = run;
    const first = run.act.next(stage);
    current = null;
    opening = false;
    // No place for it: as if nobody had thought of it.
    if (first.done) return false;
    running.push(run);
    return true;
  }
  function choose(stage: Stage, place: PlaceKind, only?: readonly Kind[], inView = false): boolean {
    const list = KINDS.filter((kind) => ready(kind) && (!only || only.includes(kind)) && !(stage.sky > 0 && /busker|football|pigeons|photo|pedlar/.test(kind))).map((kind) => ({ kind, share: likely(kind, place, stage.around.hour) }));
    while (list.length) {
      let roll = random() * list.reduce((sum, { share }) => sum + share, 0);
      const i = Math.max(0, list.findIndex(({ share }) => (roll -= share) < 0));
      const [{ kind, share }] = list.splice(i, 1) as [{ kind: Kind; share: number }];
      if (share > 0 && start(kind, stage, inView)) return true;
    }
    return false;
  }

  return {
    things, vehicles, detours, obstacles, running, history,
    get time() {
      return time;
    },
    start,
    step(stage: Stage, delta: number) {
      dt = delta;
      time += dt;
      const { crowd, around, cars } = stage;
      const came = crowd.arrivals !== arrivals;
      arrivals = crowd.arrivals;
      for (const run of [...running]) {
        // Left behind, or the player jumped elsewhere.
        if (run.kind !== "rain" && far(stage, run.at) > 135) {
          run.act.return();
          end(run);
          continue;
        }
        current = run;
        const { done: over } = run.act.next(stage);
        current = null;
        if (over) end(run);
      }
      for (const car of lost) {
        const at = car.route.path.at(car.distance);
        if (!car.off) lost.delete(car);
        else if (far(stage, at) > 95 && !inMarket(at) && unpark(car, cars)) lost.delete(car);
      }
      if (stage.sky > 0 && ready("rain")) start("rain", stage);
      if (around.market && inMarket(around)) return;
      const place = placeOf(crowd, around);
      if (came) {
        // The street was already busy when the player got here.
        choose(stage, place, ["roadworks", "busker", "football", "photo"], true);
        next = Math.min(next, time + 3);
      }
      if (time < next) return;
      const active = running.filter((run) => !quiet.has(run) && run.kind !== "rain" && far(stage, run.at) < 75).length;
      next = time + (active < MOST && choose(stage, place) ? between(13, 27) : 2.5);
    },
    /** Clears the stage. `forget` also forgets what has been. */
    stop(forget = false) {
      for (const run of [...running]) {
        run.act.return();
        end(run);
      }
      if (forget) ended.clear();
    },
  };
}
export type Moments = ReturnType<typeof createMoments>;

/** What part of town this is, told by the nearest thing to do. */
export function placeOf(crowd: Crowd, { x, z }: Point): PlaceKind {
  let near = 45;
  let place: PlaceKind = "street";
  for (const i of crowd.nearSpots()) {
    const spot = crowd.spots[i]!;
    const gap = Math.hypot(spot.x - x, spot.z - z) - (spot.place === "street" ? 0 : 12);
    if (gap < near) [near, place] = [gap, spot.place];
  }
  return place;
}
