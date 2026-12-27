// How traffic moves: along its routes, behind whoever is in front, stopping for red
// lights and for people, and giving way where routes cross. Plain data and maths.
import { createRandom, forward, isGreen, planRoutes, type Point, type Route, SPAWN } from "./layout.ts";
import type { Obstacle } from "./ride.ts";

const COATS = ["#d8d6d0", "#8c9095", "#16181b", "#5f0f12", "#33383f", "#1f2c40", "#e4e2dc"];
const BIKE = { halfWidth: 0.38, halfLength: 1 };
/** What drives around. `riders` are the shapes of the people on a motorbike. */
export const MODELS: { name: string; riders?: string[]; halfWidth: number; halfLength: number; share: number; colours: string[] }[] = [
  { name: "matic", riders: ["matic"], ...BIKE, share: 0.15, colours: ["#0a2f8f", "#8f1215", "#17181b", "#5a5f66", "#c7c5bf"] },
  { name: "matic", riders: ["matic-ojol", "matic-pillion"], ...BIKE, share: 0.08, colours: ["#17181b", "#0a2f8f", "#7d8288"] },
  { name: "bebek", riders: ["bebek"], ...BIKE, share: 0.06, colours: ["#7a0d10", "#15171b", "#12306e"] },
  { name: "maxi", riders: ["maxi"], ...BIKE, share: 0.05, colours: ["#17181b", "#6d1013", "#8a8d90", "#24303c"] },
  { name: "retro", riders: ["retro"], ...BIKE, share: 0.04, colours: ["#5f9aa3", "#d9cfb4", "#7a1614", "#9fb39a"] },
  { name: "sport", riders: ["sport"], ...BIKE, share: 0.03, colours: ["#dcdad5", "#12349a", "#17181b"] },
  { name: "naked", riders: ["naked"], ...BIKE, share: 0.03, colours: ["#17181b", "#3f454c", "#7a0d10"] },
  { name: "cafe", riders: ["cafe"], ...BIKE, share: 0.025, colours: ["#d9d3c4", "#1d3a2c", "#17181b"] },
  { name: "trail", riders: ["trail"], ...BIKE, share: 0.02, colours: ["#0d2f96", "#c4471a", "#1d6a35"] },
  { name: "bobber", riders: ["bobber"], ...BIKE, halfLength: 1.1, share: 0.015, colours: ["#17181b", "#4a0f10"] },
  { name: "chopper", riders: ["chopper"], ...BIKE, halfLength: 1.35, share: 0.01, colours: ["#101114", "#3c0d10"] },
  { name: "mpv", halfWidth: 0.95, halfLength: 2.16, share: 0.1, colours: COATS },
  { name: "hatch", halfWidth: 0.9, halfLength: 1.87, share: 0.08, colours: [...COATS, "#b57712", "#0f4d78"] },
  { name: "angkot", halfWidth: 0.88, halfLength: 2, share: 0.09, colours: ["#1d5fa6", "#1a5596", "#2a6cb0"] },
  { name: "sedan", halfWidth: 0.94, halfLength: 2.38, share: 0.05, colours: COATS },
  { name: "suv", halfWidth: 1, halfLength: 2.34, share: 0.05, colours: COATS },
  { name: "pickup", halfWidth: 0.9, halfLength: 2.17, share: 0.04, colours: ["#16181b", "#d8d6d0", "#5f6469"] },
  { name: "jeep", halfWidth: 0.86, halfLength: 1.96, share: 0.015, colours: ["#39412c", "#7a6b48", "#1a1c1f"] },
  { name: "commuter", halfWidth: 1.02, halfLength: 2.69, share: 0.015, colours: ["#e4e2dc", "#8c9095"] },
  { name: "truck", halfWidth: 1.12, halfLength: 3.16, share: 0.02, colours: ["#b98a12", "#d9d5cc", "#2d5678"] },
  { name: "lorry", halfWidth: 1.12, halfLength: 3.16, share: 0.015, colours: ["#d9d5cc", "#8f2f1d", "#2d5678"] },
  { name: "bus", halfWidth: 1.25, halfLength: 4.63, share: 0.015, colours: ["#4a2a63", "#8f2f1d", "#1d5a56"] },
];

const CRUISE = 6.5;
const BRAKES = 9;
/** Metres kept free to the one in front. */
const GAP = 1.5;
/** Drivers know this much of their way, in steps of `STEP` metres. */
const STEP = 1.5;
const STEPS = 11;
/** After this many seconds of politeness somebody goes first. */
const PATIENCE = 3;

export interface Car {
  route: Route;
  model: number;
  /** Metres driven along the route. */
  distance: number;
  speed: number;
  colour: string;
  /** Where it is now, which is also what others bump into. */
  body: Obstacle;
  /** The next metres of its way. */
  way: Point[];
  /** Metres it can still drive before a red light holds it. */
  held: number;
  waited: number;
  /** Who it waits for, or -1. */
  blocker: number;
  /** Seconds it has been part of a ring in which everyone waits for the next. */
  jammed: number;
  /** Whom it squeezes past to break such a ring, or -1. */
  passing: number;
  /** Metres it has moved over to the left, to do so or to get round something in its lane. */
  aside: number;
  /** Seconds the driver stays put by choice: to pick somebody up, or to look for an address. */
  pause: number;
  /** Where in the lane the driver wants to be: metres to the left of the line. */
  pull: number;
  /** Not on the road at the moment. Its street is closed. */
  off: boolean;
}
/** What drivers mind besides each other, the lights and people. */
export interface Hindrances {
  /** Zebra crossings in use. Whoever is already on one drives on. */
  strips?: readonly Obstacle[];
  /** Things that block part of a lane: drivers slow down and go round them. */
  detours?: readonly Obstacle[];
}
/** Where vehicles are that are not on the road. */
const NOWHERE = 1e5;
export function park(car: Car) {
  car.off = true;
  Object.assign(car, { speed: 0, pause: 0, pull: 0, blocker: -1, passing: -1, aside: 0, waited: 0, jammed: 0 });
  Object.assign(car.body, { x: NOWHERE, z: NOWHERE });
}
/** Puts a car back on its route, if nobody stands there. */
export function unpark(car: Car, cars: readonly Car[]): boolean {
  const at = car.route.path.at(car.distance);
  if (cars.some(({ body, off }) => !off && Math.hypot(body.x - at.x, body.z - at.z) < 14)) return false;
  Object.assign(car.body, at);
  Object.assign(car, { off: false, speed: CRUISE });
  return true;
}

export function planCars(spacing: number): Car[] {
  const random = createRandom(41);
  const cars: Car[] = [];
  const spots: Point[] = [{ x: SPAWN.x, z: SPAWN.z }];
  for (const route of planRoutes()) {
    const count = Math.round(route.path.length / spacing);
    for (let n = 0; n < count; n++) {
      const distance = ((n + random() * 0.7) * route.path.length) / count;
      const at = route.path.at(distance);
      // Routes share streets, so two cars could start in the same place.
      if (spots.some((o) => Math.hypot(o.x - at.x, o.z - at.z) < 13)) continue;
      spots.push(at);
      let roll = random();
      const model = Math.max(0, MODELS.findIndex((m) => (roll -= m.share) < 0));
      const { colours, halfWidth, halfLength } = MODELS[model]!;
      cars.push({
        route,
        model,
        distance,
        speed: CRUISE,
        colour: colours[Math.floor(random() * colours.length)]!,
        body: { ...at, halfWidth, halfLength },
        way: [],
        held: Infinity,
        waited: 0,
        blocker: -1,
        jammed: 0,
        passing: -1,
        aside: 0,
        pause: 0,
        pull: 0,
        off: false,
      });
    }
  }
  return cars;
}

/** Does a circle touch a rotated box? */
function touches(x: number, z: number, radius: number, box: Obstacle): boolean {
  const ahead = forward(box.heading);
  const dx = x - box.x;
  const dz = z - box.z;
  const along = Math.max(0, Math.abs(dx * ahead.x + dz * ahead.z) - box.halfLength);
  const across = Math.max(0, Math.abs(dx * -ahead.z + dz * ahead.x) - box.halfWidth);
  return along * along + across * across < radius * radius;
}

/** Do two vehicles stand in each other? */
export function overlap(a: Obstacle, b: Obstacle): boolean {
  for (const [p, q] of [[a, b], [b, a]] as const) {
    const ahead = forward(p.heading);
    // Four circles fill a body well enough.
    for (const t of [-1, -0.33, 0.33, 1]) {
      const reach = (p.halfLength - p.halfWidth) * t;
      if (touches(p.x + ahead.x * reach, p.z + ahead.z * reach, p.halfWidth * 0.86, q)) return true;
    }
  }
  return false;
}

const SQUARE = 24;
const squareOf = (x: number, z: number) => (Math.floor(x / SQUARE) + 512) * 1024 + Math.floor(z / SQUARE) + 512;

/**
 * Moves all of traffic one step. `people` are the player and whatever else must not be hit.
 * Looking around is most of the work, and nobody at the wheel does it sixty times a second:
 * without `look` everyone just goes on at the speed they last settled on.
 */
export function stepTraffic(cars: readonly Car[], people: readonly Obstacle[], time: number, dt: number, { strips = [], detours = [] }: Hindrances = {}, look = true) {
  for (const car of cars) car.pause = Math.max(0, car.pause - dt);
  if (look) decide(cars, people, time, strips, detours);
  for (const car of cars) {
    if (car.off) continue;
    car.speed = Math.max(0, car.speed + Math.max(-BRAKES * dt, Math.min(3 * dt, (goals.get(car) ?? 0) - car.speed)));
    car.waited = car.speed < 0.3 && car.held > 3 ? car.waited + dt : 0;
    car.distance += car.speed * dt;
  }
  breakRings(cars, dt);
  // Everyone moves at once, so nobody reacts to half a step.
  for (const { route, distance, body, aside, off } of cars) {
    if (off) continue;
    const at = route.path.at(distance);
    const left = forward(at.heading + Math.PI / 2);
    Object.assign(body, { x: at.x + left.x * aside, z: at.z + left.z * aside, heading: at.heading });
  }
}

/** The speed each driver has settled on. */
const goals = new WeakMap<Car, number>();
function decide(cars: readonly Car[], people: readonly Obstacle[], time: number, strips: NonNullable<Hindrances["strips"]>, detours: readonly Obstacle[]) {
  const squares = new Map<number, number[]>();
  cars.forEach((car, index) => {
    if (car.off) return;
    const { path, stops } = car.route;
    car.way.length = 0;
    const left = forward(car.body.heading + Math.PI / 2);
    for (let i = 0; i <= STEPS; i++) {
      const { x, z } = path.spot(car.distance + i * STEP);
      car.way.push({ x: x + left.x * car.aside, z: z + left.z * car.aside });
    }
    const driven = car.distance % path.length;
    car.held = Infinity;
    for (const stop of stops) {
      const left = (stop.distance - driven + path.length) % path.length;
      if (left < 18 && !isGreen(stop.signal, time)) car.held = Math.min(car.held, left);
    }
    const key = squareOf(car.body.x, car.body.z);
    const list = squares.get(key);
    if (list) list.push(index);
    else squares.set(key, [index]);
  });

  cars.forEach((car, index) => {
    if (car.off) return;
    const { body, way } = car;
    let target = car.pause > 0 ? 0 : car.held < Infinity ? Math.min(CRUISE, Math.max(0, (car.held - 0.4) * 0.9)) : CRUISE;
    car.blocker = -1;
    /** Slows down to stop with the nose `gap` metres before the point `along` metres ahead. */
    const stopBefore = (along: number, gap: number, who = -1) => {
      const pace = Math.max(0, (along - body.halfLength - gap) * 1.4);
      if (pace >= target) return;
      target = pace;
      car.blocker = who;
    };
    /** Metres until this body would touch the box, or Infinity. */
    const reach = (box: Obstacle, room: number) => {
      for (let i = 1; i <= STEPS; i++) if (touches(way[i]!.x, way[i]!.z, body.halfWidth + room, box)) return i * STEP;
      return Infinity;
    };
    for (const person of people) {
      if (Math.abs(person.x - body.x) < 24 && Math.abs(person.z - body.z) < 24) stopBefore(reach(person, 0.35), 1);
    }
    for (const strip of strips) {
      if (Math.abs(strip.x - body.x) > 24 || Math.abs(strip.z - body.z) > 24) continue;
      const along = reach(strip, 0);
      if (along > body.halfLength + 0.2) stopBefore(along, 0.6);
    }

    const ahead = forward(body.heading);
    const room = swerve(car, detours);
    if (room < Infinity) target = Math.min(target, room);
    for (const dx of [-SQUARE, 0, SQUARE]) {
      for (const dz of [-SQUARE, 0, SQUARE]) {
        for (const other of squares.get(squareOf(body.x + dx, body.z + dz)) ?? []) {
          if (other === index || other === car.passing) continue;
          const them = cars[other]!;
          const turned = Math.cos(them.body.heading - body.heading);
          const front = (them.body.x - body.x) * ahead.x + (them.body.z - body.z) * ahead.z;
          // Whoever is beside or behind looks out for themselves.
          if (front > 0) {
            const contact = reach(them.body, turned < -0.7 ? 0 : 0.2);
            // Already in each other: one of the two has to leave first.
            const stuck = turned < 0.7 && contact <= body.halfLength + 0.3 && index < other && overlap(body, them.body);
            if (contact < Infinity && !stuck) stopBefore(contact, turned > 0.7 ? GAP : 0.8, other);
          }
          // Behind one another there is nothing to give way to, nor to oncoming cars in their own lane.
          if (turned > 0.996) continue;
          if ((them.body.x - body.x) ** 2 + (them.body.z - body.z) ** 2 > (2 * STEPS * STEP) ** 2) continue;
          const wide = body.halfWidth + them.body.halfWidth + (turned < -0.85 ? 0 : 0.5);
          let mine = Infinity;
          let theirs = Infinity;
          for (let i = 0; i <= STEPS && mine === Infinity; i++) {
            for (let k = 0; k <= STEPS; k++) {
              if (k * STEP > them.held) break;
              if ((way[i]!.x - them.way[k]!.x) ** 2 + (way[i]!.z - them.way[k]!.z) ** 2 < wide * wide) {
                [mine, theirs] = [i * STEP, k * STEP];
                break;
              }
            }
          }
          if (mine === Infinity || (mine <= body.halfLength && theirs <= them.body.halfLength)) continue;
          // Whoever has waited long enough goes, unless the other one is still coming.
          if (car.waited > PATIENCE + (index % 7) * 0.5 && (them.speed < 1 || theirs > 12)) continue;
          // First come, first served; the length of the one passing has to clear as well.
          if (mine > theirs + 2 || (mine > theirs - 2 && index > other)) stopBefore(mine, them.body.halfWidth + 1, other);
        }
      }
    }

    goals.set(car, target);
  });
}

/** How far each car wants to be from its line because of what lies ahead. */
const around = new WeakMap<Car, number>();
/** Finds the way round what blocks the lane. Gives the speed at which that goes well. */
function swerve(car: Car, detours: readonly Obstacle[]): number {
  const { body } = car;
  const line = car.route.path;
  let wish = 0;
  let pace = Infinity;
  for (const box of detours) {
    if (Math.abs(box.x - body.x) > 26 || Math.abs(box.z - body.z) > 26) continue;
    // Straight ahead from the lane, not from where the car has swerved to.
    const lane = line.at(car.distance);
    const [ahead, left] = [forward(lane.heading), forward(lane.heading + Math.PI / 2)];
    const [dx, dz] = [box.x - lane.x, box.z - lane.z];
    const turn = box.heading - lane.heading;
    const long = Math.abs(Math.cos(turn)) * box.halfLength + Math.abs(Math.sin(turn)) * box.halfWidth;
    const wide = Math.abs(Math.sin(turn)) * box.halfLength + Math.abs(Math.cos(turn)) * box.halfWidth;
    const front = dx * ahead.x + dz * ahead.z - long - body.halfLength;
    if (front > 17 || front < -2 * (long + body.halfLength) - 1) continue;
    const across = dx * left.x + dz * left.z;
    const need = wide + body.halfWidth + 0.45 - Math.abs(across);
    if (need <= 0) continue;
    // Right in the middle either side will do, but whoever has begun to go round stays on that side.
    const begun = around.get(car) ?? 0;
    const keep = begun !== 0 && Math.abs(across) < 1.2;
    const clear = wide + body.halfWidth + 0.45;
    const to = (keep ? begun < 0 : across > 0) ? across - clear : across + clear;
    if (Math.abs(to) > Math.abs(wish)) wish = to;
    const missing = Math.abs(to - car.aside);
    // Never quite to a stop: a car that stands cannot steer.
    pace = Math.min(pace, missing > 0.25 && front < 5 ? 1.3 : 3.6);
  }
  around.set(car, wish);
  return pace;
}

/** Seconds a ring may stand before somebody squeezes out of it. */
const RING = 1.5;
/** Metres a driver moves over to get past. */
const SQUEEZE = 0.75;

/**
 * Where streets merge, A can wait for B while B waits for A, with a growing queue
 * behind both. Then the narrowest of them moves over and squeezes past.
 */
function breakRings(cars: readonly Car[], dt: number) {
  cars.forEach((car, index) => {
    if (car.off) return;
    const ring = [index];
    for (let next = car.blocker; next >= 0 && next !== index && ring.length < 9 && !ring.includes(next); next = cars[next]!.blocker) ring.push(next);
    const closed = car.blocker >= 0 && cars[ring[ring.length - 1]!]!.blocker === index && ring.every((k) => cars[k]!.speed < 0.6);
    car.jammed = closed ? car.jammed + dt : 0;
    if (car.jammed > RING && ring.every((k) => cars[k]!.passing < 0)) {
      const first = ring.reduce((a, b) => (cars[b]!.body.halfWidth < cars[a]!.body.halfWidth || (cars[b]!.body.halfWidth === cars[a]!.body.halfWidth && b < a) ? b : a));
      cars[first]!.passing = cars[first]!.blocker;
    }
    let over = around.get(car) || car.pull;
    const them = cars[car.passing]?.body;
    if (them) {
      const { x, z, heading, halfLength } = car.body;
      const [dx, dz] = [them.x - x, them.z - z];
      const left = forward(heading + Math.PI / 2);
      if (Math.hypot(dx, dz) > halfLength + them.halfLength + 1.5) car.passing = -1;
      else over = dx * left.x + dz * left.z > 0 ? -SQUEEZE : SQUEEZE;
    }
    // Nobody slides sideways while standing.
    car.aside += Math.max(-1.4, Math.min(1.4, over - car.aside)) * Math.min(1, dt * 1.6) * Math.min(1, car.speed);
  });
}
