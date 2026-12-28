// The scooter's physics. State is a plain mutable object because it changes
// every frame; React only hears about it when the player parks.
import { inYard, keepOnYard, YARD_BOXES } from "./cafe.ts";
import { keepOnDrive } from "./home.ts";
import { keepOnApron } from "../workshop/place.ts";
import { keepOnStation, STATION_BOXES } from "./stations.ts";
import { CRAWL } from "./fuel.ts";
import { type BikeSpec, TWIN } from "./vehicles.ts";
import { forward, keepOnRoad, nearestRoad, type Point, roadDistance, SPAWN } from "./layout.ts";

export const RIDER_RADIUS = 0.55;
const REVERSE_SPEED = -2.5;

export interface Controls {
  /** -1 is full left, 1 is full right. */
  steer: number;
  gas: boolean;
  brake: boolean;
}

export interface Ride extends Point {
  spec: BikeSpec;
  heading: number;
  speed: number;
  /** Smoothed steering, drives the handlebar and the lean. */
  steer: number;
  /** Seconds since the last bump, for the camera shake. */
  sinceHit: number;
  hit: number;
  /** Nothing left in the tank: it only crawls. */
  spent?: boolean;
}

export interface Obstacle extends Point {
  heading: number;
  halfWidth: number;
  halfLength: number;
}

export const createRide = (): Ride => ({ ...SPAWN, spec: TWIN, speed: 0, steer: 0, sinceHit: 9, hit: 0 });

const approach = (from: number, to: number, step: number) =>
  from < to ? Math.min(to, from + step) : Math.max(to, from - step);

/** Pushes a circle out of a rotated box. Returns null when they do not touch. */
export function pushOut(p: Point, radius: number, box: Obstacle): Point | null {
  const ahead = forward(box.heading);
  const dx = p.x - box.x;
  const dz = p.z - box.z;
  const along = dx * ahead.x + dz * ahead.z;
  const across = dx * -ahead.z + dz * ahead.x;
  const overAlong = box.halfLength + radius - Math.abs(along);
  const overAcross = box.halfWidth + radius - Math.abs(across);
  if (overAlong <= 0 || overAcross <= 0) return null;
  if (overAlong < overAcross) {
    const push = Math.sign(along || 1) * overAlong;
    return { x: p.x + ahead.x * push, z: p.z + ahead.z * push };
  }
  const push = Math.sign(across || 1) * overAcross;
  return { x: p.x - ahead.z * push, z: p.z + ahead.x * push };
}

/** Keeps wheels on the road, on the drive at home, or in the shop's parking yard. */
export function keepOnTrack(p: Point, radius = RIDER_RADIUS): Point & { hit: boolean } {
  const road = keepOnRoad(p, radius);
  if (!road.hit) return road;
  // Deep in a yard the map no longer knows where the road is.
  const lost = roadDistance(road.x, road.z) > 0;
  let nearest = { over: lost ? Infinity : Math.hypot(road.x - p.x, road.z - p.z), spot: road as Point };
  for (const place of [keepOnDrive(p, radius), keepOnYard(p, radius), keepOnStation(p, radius), keepOnApron(p, radius)]) if (place.over < nearest.over) nearest = place;
  return nearest.over < 0.002 ? { ...p, hit: false } : { x: nearest.spot.x, z: nearest.spot.z, hit: true };
}

export function stepRide(
  ride: Ride,
  controls: Controls,
  obstacles: readonly Obstacle[],
  dt: number,
  /** Share of the grip the ground offers. */
  road = 1,
) {
  const { spec } = ride;
  ride.steer = approach(ride.steer, controls.steer, dt * 4.5);

  if (controls.brake) {
    const target = ride.speed > 0.2 || !controls.gas ? REVERSE_SPEED : 0;
    ride.speed = approach(ride.speed, ride.speed > 0 ? 0 : target, dt * (ride.speed > 0 ? spec.brakes * road : 3));
  } else if (controls.gas && ride.spent) {
    ride.speed = approach(ride.speed, CRAWL, dt * (ride.speed > CRAWL ? 2.6 : 1.4));
  } else if (controls.gas) {
    // Pulls hard at first and eases off towards top speed.
    ride.speed = approach(ride.speed, spec.top, dt * (spec.pull - Math.max(0, ride.speed) * 0.27) * Math.min(1, road * 1.15));
  } else {
    ride.speed = approach(ride.speed, 0, dt * 2.6);
  }

  // Turns tighter when slow, and not at all when standing still.
  const pace = Math.abs(ride.speed);
  const turnRate = Math.min(pace / 3, 1) * ((spec.turn * (0.45 + 0.55 * road)) / (1 + (pace / 13) ** 1.5));
  ride.heading -= ride.steer * turnRate * Math.sign(ride.speed || 1) * dt;

  // Hands off the bar, the scooter settles in line with the street.
  if (Math.abs(controls.steer) < 0.05 && pace > 2 && !inYard(ride)) {
    const { road, along } = nearestRoad(ride);
    // Streets bend and can be ridden both ways, so compare within half a turn.
    const off = Math.atan(Math.tan(road.path.at(along).heading - ride.heading));
    if (Math.abs(off) < 0.5) ride.heading += off * Math.min(1, dt * 1.8);
  }

  const ahead = forward(ride.heading);
  const wanted = { x: ride.x + ahead.x * ride.speed * dt, z: ride.z + ahead.z * ride.speed * dt };

  let { hit, ...spot }: Point & { hit: boolean } = keepOnTrack(wanted);
  for (const list of [obstacles, YARD_BOXES, STATION_BOXES]) {
    for (const obstacle of list) {
      if (Math.abs(obstacle.x - spot.x) > 7 || Math.abs(obstacle.z - spot.z) > 7) continue;
      const pushed = pushOut(spot, RIDER_RADIUS, obstacle);
      if (pushed) {
        spot = pushed;
        hit = true;
      }
    }
  }
  // Being pushed by a car must not push the rider into a building.
  if (hit) spot = keepOnTrack(spot);

  ride.sinceHit += dt;
  if (hit) {
    // Lose the speed that went into the obstacle, keep what slid along it.
    const kept = ((spot.x - ride.x) * ahead.x + (spot.z - ride.z) * ahead.z) / dt;
    if (Math.abs(ride.speed - kept) > 3) Object.assign(ride, { sinceHit: 0, hit: Math.min(1, Math.abs(ride.speed - kept) / 16) });
    ride.speed = Math.abs(kept) < Math.abs(ride.speed) ? kept : ride.speed;
  }
  ride.x = spot.x;
  ride.z = spot.z;
}
