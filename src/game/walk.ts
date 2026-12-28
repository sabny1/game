// Moving on foot. Like the ride, this is plain data and maths.
import { CAFE_BOXES, cafeFloor, inHall } from "./cafe.ts";
import { DISTRO_BOXES, distroFloor, inDistro } from "./distro.ts";
import { apronFloor } from "../workshop/place.ts";
import { STATION_FURNITURE, stationFloor } from "./stations.ts";
import { homeBoxes, homeFloor, indoors, type Level, onDrive, storeyAt, upstairsBoxes, upstairsWalls } from "./home.ts";
import {
  type Barrier,
  type Barriers,
  BOUNDS,
  createBarriers,
  CURB_HEIGHT,
  forward,
  nearestOn,
  nearestRoad,
  townGround,
  type Point,
  roadDistance,
} from "./layout.ts";
import { insideBoxes, insideFloor, insideOf, insideStorey, insideWalls } from "./interiors.ts";
import { inMuseum, MUSEUM, MUSEUM_BOXES, museumGround } from "./museum.ts";
import { type Obstacle, pushOut } from "./ride.ts";
import { TUNE } from "./tuning.ts";

const BODY = 0.32;
const TURN = 2.1;

export interface Walker extends Point {
  /** Where the player looks. */
  heading: number;
  /** Where the body points: the way it last moved. */
  facing: number;
  /** Looking up is positive. */
  pitch: number;
  /** Metres per second in both directions. */
  vx: number;
  vz: number;
  /** Metres walked, which drives the step rhythm. */
  travelled: number;
  /** Height above the ground during a jump, and how fast it grows. */
  lift: number;
  rise: number;
  /** Seconds left in the crouch before a jump, 0 when there is none. */
  coil?: number;
  /** 1 is the upper floor of the player's house, 0 everywhere else. */
  storey: number;
  /** Braking to go the other way. */
  pivot: boolean;
}

export interface Post extends Point {
  radius: number;
}

export interface Steps {
  /** Turns the view. */
  steer: number;
  /** Steps sideways: -1 is left, 1 is right. */
  side: number;
  jump: boolean;
  gas: boolean;
  brake: boolean;
  run: boolean;
  /** Faster still. */
  sprint?: boolean;
  /** Knees bend already, for what may become a jump. */
  ready?: boolean;
  /** Something else moves the feet, such as hands.ts on the way to a shelf: speed and direction stay as they are. */
  led?: boolean;
}

export const createWalker = (): Walker => ({ x: 0, z: 0, heading: 0, facing: 0, pitch: 0, vx: 0, vz: 0, travelled: 0, lift: 0, rise: 0, storey: 0, pivot: false });
/** Sets someone down somewhere, standing still. */
export const place = (walker: Walker, { x, z, heading }: Point & { heading: number }, pitch = 0) =>
  Object.assign(walker, { x, z, heading, facing: heading, pitch, vx: 0, vz: 0, lift: 0, rise: 0, storey: 0, pivot: false });
export const paceOf = ({ vx, vz }: Walker) => Math.hypot(vx, vz);

let furniture: Obstacle[] | undefined;
let upper: { walls: Barriers; boxes: Obstacle[] } | undefined;
/** What stands in the way on the upper floor at home. */
export function upstairs() {
  if (!upper) {
    upper = { walls: createBarriers(), boxes: upstairsBoxes() };
    for (const wall of upstairsWalls()) upper.walls.add(wall);
  }
  return upper;
}

/** House walls and garden walls: everything in town that never moves. */
export const planWalls = (): Barriers => townGround().walls;
export const noWalls = createBarriers();

/** Keeps a circle on its own side of a wall. */
function keepOff(spot: Point, from: Point, wall: Barrier): Point {
  const p = nearestOn(wall, spot.x, spot.z);
  const dx = spot.x - p.x;
  const dz = spot.z - p.z;
  const gap = Math.hypot(dx, dz);
  // Through it: back to the side the step began on. Round the end of it is no crossing.
  const crossed = crosses(from, spot, wall);
  if (!crossed && gap >= BODY) return spot;
  if (gap < 1e-6) return from;
  const way = crossed ? -1 : 1;
  return { x: p.x + (dx / gap) * BODY * way, z: p.z + (dz / gap) * BODY * way };
}

/** Does the step from `a` to `b` go through this wall? */
function crosses(a: Point, b: Point, { ax, az, bx, bz }: Barrier): boolean {
  const side = (px: number, pz: number, qx: number, qz: number, x: number, z: number) => (qx - px) * (z - pz) - (qz - pz) * (x - px);
  return (
    side(ax, az, bx, bz, a.x, a.z) > 0 !== side(ax, az, bx, bz, b.x, b.z) > 0 &&
    side(a.x, a.z, b.x, b.z, ax, az) > 0 !== side(a.x, a.z, b.x, b.z, bx, bz) > 0
  );
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const TINY = 0.02;

/** People weigh something: speed comes and goes by degrees, and the way they go bends, less so the faster they are. */
function changeSpeed(walker: Walker, asked: number | null, top: number, dt: number) {
  const speed = paceOf(walker);
  const set = (way: number, pace: number) => {
    const to = forward(way);
    walker.vx = to.x * pace;
    walker.vz = to.z * pace;
  };
  const way = speed > TINY ? Math.atan2(-walker.vx, -walker.vz) : (asked ?? walker.facing);
  if (walker.lift > 0) {
    // In the air there is little to push off from.
    if (asked === null) return;
    const to = forward(asked);
    const hold = 1 - Math.exp(-dt * 1.5);
    const [vx, vz] = [walker.vx + (to.x * top - walker.vx) * hold, walker.vz + (to.z * top - walker.vz) * hold];
    const over = Math.max(1, Math.hypot(vx, vz) / Math.max(top, speed));
    walker.vx = vx / over;
    walker.vz = vz / over;
    return;
  }
  if (asked === null) {
    walker.pivot = false;
    set(way, Math.max(0, speed - TUNE.brake * dt));
    return;
  }
  const off = wrap(asked - way);
  // The other way: brake, then push off.
  if (!walker.pivot && speed > TUNE.pivotSpeed && Math.abs(off) > TUNE.pivotAngle) walker.pivot = true;
  if (walker.pivot) {
    const to = forward(asked);
    const pace = Math.min(top, TUNE.run * 0.7);
    const [dx, dz] = [to.x * pace - walker.vx, to.z * pace - walker.vz];
    const gap = Math.hypot(dx, dz);
    const by = Math.min(1, (TUNE.pivotPush * dt) / (gap || 1));
    walker.vx += dx * by;
    walker.vz += dz * by;
    if (by === 1 || walker.vx * to.x + walker.vz * to.z > pace * 0.8) walker.pivot = false;
    return;
  }
  const fast = Math.min(1, Math.max(0, (speed - TUNE.walk) / (TUNE.sprint - TUNE.walk)));
  const most = (TUNE.bendSlow + (TUNE.bendFast - TUNE.bendSlow) * fast) * dt;
  const bend = speed > TINY ? Math.max(-most, Math.min(most, off)) : off;
  // A sharp corner costs speed.
  const goal = top * Math.max(0.35, Math.cos(Math.min(1.5, Math.abs(off - bend))));
  const rate = speed < TUNE.walk ? TUNE.gainWalk : speed < TUNE.run ? TUNE.gainRun : TUNE.gainSprint;
  const pace = goal > speed ? speed + Math.min(rate * dt, (goal - speed) * (1 - Math.exp(-dt * 14)) + 0.002) : Math.max(goal, speed - TUNE.brake * 0.7 * dt);
  set(way + bend, Math.min(Math.max(top, speed), pace));
}

/** Nobody leaves the ground with straight legs: a jump begins by bending them. */
export function crouch(walker: Walker) {
  if (walker.lift === 0 && !walker.coil) walker.coil = paceOf(walker) > 1 ? TUNE.coilMoving : TUNE.coil;
}

/** Moves the walker one step and keeps them out of anything solid. */
export function stepWalk(
  walker: Walker,
  { steer, side, gas, brake, run, sprint, jump, led }: Steps,
  street: Barriers,
  movers: readonly Obstacle[],
  posts: readonly Post[],
  dt: number,
  /** Share of the usual top speed the player still has the breath for. */
  vigour = 1,
) {
  walker.heading -= steer * TURN * dt;
  // Keys point along the view; the body turns to wherever it goes.
  const ahead = forward(walker.heading);
  const along = gas ? 1 : brake ? -1 : 0;
  const top = (sprint ? TUNE.sprint : run ? TUNE.run : TUNE.walk) * vigour;
  const asked = along || side ? Math.atan2(-(ahead.x * along - ahead.z * side), -(ahead.z * along + ahead.x * side)) : null;
  if (asked !== null) walker.facing = asked;
  if (!led) changeSpeed(walker, asked, top, dt);

  if (jump) crouch(walker);
  if (walker.coil) {
    walker.coil = Math.max(0, walker.coil - dt);
    if (walker.coil < 1e-6) {
      walker.coil = 0;
      walker.rise = TUNE.jump;
    }
  }
  walker.lift = Math.max(0, walker.lift + walker.rise * dt);
  // Down is quicker than up, or a jump seems to float.
  walker.rise = walker.lift > 0 ? walker.rise - (walker.rise > 0 ? TUNE.gravity : TUNE.gravityDown) * dt : 0;

  let spot: Point = { x: walker.x + walker.vx * dt, z: walker.z + walker.vz * dt };

  furniture ??= homeBoxes();
  const away = inMuseum(walker);
  const within = insideOf(walker);
  const walls = within ? insideWalls(within, walker.storey) : walker.storey ? upstairs().walls : street;
  for (const list of within ? [insideBoxes(within, walker.storey)] : away ? [MUSEUM_BOXES] : walker.storey ? [upstairs().boxes] : [CAFE_BOXES, DISTRO_BOXES, STATION_FURNITURE, furniture, movers]) {
    for (const obstacle of list) {
      if (Math.abs(obstacle.x - spot.x) > 12 || Math.abs(obstacle.z - spot.z) > 12) continue;
      spot = pushOut(spot, BODY, obstacle) ?? spot;
    }
  }
  for (const { x, z, radius } of walker.storey || within ? [] : posts) {
    const dx = spot.x - x;
    const dz = spot.z - z;
    const gap = Math.hypot(dx, dz);
    const reach = radius + BODY;
    if (gap < reach && gap > 0.001) spot = { x: x + (dx / gap) * reach, z: z + (dz / gap) * reach };
  }
  // Walls come last, and twice, so that nothing can push anyone through a corner.
  const near = walls.near(walker.x, walker.z);
  for (let round = 0; round < 2; round++) for (const wall of near) spot = keepOff(spot, walker, wall);
  // Squeezed between walls, a push away from one may lead through another.
  if (near.some((wall) => crosses(walker, spot, wall))) spot = { x: walker.x, z: walker.z };
  if (away) spot = { x: Math.max(MUSEUM.x - 25.5, spot.x), z: Math.min(MUSEUM.z + 39.5, spot.z) };
  else if (!within) spot = {
    x: Math.max(BOUNDS.x0 + 4, Math.min(BOUNDS.x1 - 4, spot.x)),
    z: Math.max(BOUNDS.z0 + 4, Math.min(BOUNDS.z1 - 4, spot.z)),
  };

  const went = Math.hypot(spot.x - walker.x, spot.z - walker.z);
  walker.travelled += went;
  // Against a wall nobody keeps running: what the wall took is gone.
  const pace = paceOf(walker);
  if (dt > 0 && pace > 0.05 && went < pace * dt * 0.97) {
    walker.vx = (spot.x - walker.x) / dt;
    walker.vz = (spot.z - walker.z) / dt;
  }
  walker.x = spot.x;
  walker.z = spot.z;
  walker.storey = within ? insideStorey(within, walker) : away ? 0 : storeyAt(walker);
}

/** The pavement is a little higher than the road. */
export const groundAt = (p: Level): number => insideFloor(p) ?? apronFloor(p, CURB_HEIGHT) ?? (inMuseum(p) ? museumGround(p) : roadDistance(p.x, p.z) > 0 ? CURB_HEIGHT + homeFloor(p) + cafeFloor(p) + distroFloor(p) + stationFloor(p) : 0);

/**
 * Where a scooter stands clear of traffic: against the nearest kerb, facing the
 * way it was going. Also gives a spot on the pavement beside it.
 */
export function curbside(from: Point & { heading: number }) {
  const { road, along } = nearestRoad(from);
  const { solid } = townGround();
  let best = { cost: Infinity, x: from.x, z: from.z, outX: 0, outZ: 0, heading: from.heading };
  // Look up and down the street, because junctions are no place to park.
  for (let shift = -60; shift <= 60; shift += 2) {
    const d = along + shift;
    if (d < 0 || d > road.path.length) continue;
    const at = road.path.at(d);
    const right = forward(at.heading - Math.PI / 2);
    for (const side of [-1, 1]) {
      const [outX, outZ] = [right.x * side, right.z * side];
      const x = at.x + (outX * road.width) / 2;
      const z = at.z + (outZ * road.width) / 2;
      let cost = Math.hypot(x - from.x, z - from.z);
      // Rather a little further than in a junction or against a house.
      if (Math.abs(roadDistance(x, z)) > 0.3) cost += 200;
      if (roadDistance(x + outX * 0.75, z + outZ * 0.75) < 0.4 || solid(x + outX * 0.75, z + outZ * 0.75, 0.36)) cost += 100;
      if (cost >= best.cost) continue;
      const turn = Math.round((from.heading - at.heading) / Math.PI) * Math.PI;
      best = { cost, x, z, outX, outZ, heading: at.heading + turn };
    }
  }
  const { x, z, outX, outZ, heading } = best;
  const person = best.cost < 100 ? 0.75 : -1.5;
  return {
    scooter: { x: x - outX * 0.6, z: z - outZ * 0.6, heading },
    person: { x: x + outX * person, z: z + outZ * person, heading },
  };
}

const MOUNT_REACH = 3.2;
/** Close enough to get on, and no wall in between. */
export const canReach = (walker: Level, ride: Point) =>
  !walker.storey && Math.hypot(ride.x - walker.x, ride.z - walker.z) < MOUNT_REACH && !inHall(walker) && !inDistro(walker) && (onDrive(ride) || !indoors(walker)) && (!onDrive(ride) || onDrive(walker) || !indoors(walker));

/** How much of the line from `a` to `b` is free of walls, from 0 to 1. Keeps the camera out of buildings. */
export function clearWay(a: Point, b: Point, walls: Barriers, room = 0.22): number {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.12);
  for (let i = 1; i <= steps; i++) {
    const spot = { x: a.x + ((b.x - a.x) * i) / steps, z: a.z + ((b.z - a.z) * i) / steps };
    const hit = walls.near(spot.x, spot.z).some((wall) => {
      const p = nearestOn(wall, spot.x, spot.z);
      return Math.hypot(p.x - spot.x, p.z - spot.z) < room;
    });
    if (hit) return (i - 1) / steps;
  }
  return 1;
}

/** One step along a stretch of pavement. At either end people turn round and walk back. */
export function stroll(person: { distance: number; speed: number; facing: number; loop: { length: number } }, dt: number) {
  const { length } = person.loop;
  person.distance += person.speed * dt;
  // Back inside first: outside, the next frame would turn them round again, and again.
  if (person.distance <= 0) person.speed = Math.abs(person.speed);
  else if (person.distance >= length) person.speed = -Math.abs(person.speed);
  person.distance = Math.max(0, Math.min(length, person.distance));
  const wanted = Math.sign(person.speed);
  if (person.facing === 0) person.facing = wanted;
  person.facing += Math.max(-dt * 3, Math.min(dt * 3, wanted - person.facing));
  if (person.facing === 0) person.facing = 1e-3 * wanted;
}
