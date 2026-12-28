// The player's own motorbike and car as the picture shows them, with everything on them that
// moves, and how the player's body sits in or on whatever carries it.
import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { fromPlace, type Placed } from "./boarding.ts";
import { type Carried, live, type Mode } from "./world.ts";
import { stageAt } from "./stage.ts";
import { groundAt } from "./walk.ts";

/** Leaning on its stand. */
const STAND = 0.13;
/** Turns of the steering wheel for one of the front wheels. */
const RATIO = 3.1;
/** Seconds that a hand is away for a gear. */
const SHIFT = 0.62;

const { min, max, exp, abs, sin, PI } = Math;
const ramp = (a: number, b: number, x: number) => {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const euler = new Euler(0, 0, 0, "YXZ");
const ease = (from: number, to: number, quick: number, dt: number) => from + (to - from) * (1 - exp(-dt * quick));
/** Goes there smoothly over a kerb, and at once after a jump across town. */
const floorTo = (from: number, to: number, dt: number) => (abs(to - from) > 0.5 ? to : ease(from, to, 12, dt));

/** Moves everything on by `dt`. Gives whatever carries the player right now, if anything. */
export function stepCarried(mode: Mode, time: number, dt: number): Carried | null {
  const { cab, seen, ride, car, controls, board, sat } = live;
  const [driving, riding] = [mode === "driving", mode === "riding"];
  const climb = mode === "walking" ? (board && !board.path.length ? board : sat) : null;

  // ---- The car ----
  cab.wheel = ease(cab.wheel, -car.wheels * RATIO, 18, dt);
  cab.brake = ease(cab.brake, driving && controls.jump ? 1 : 0, 11, dt);
  if (car.gear !== cab.gear) {
    cab.gear = car.gear;
    // Up at speed or down on the way; not while rolling out.
    if (driving && abs(car.speed) > 2 && cab.sinceShift > SHIFT) cab.sinceShift = 0;
  }
  cab.sinceShift += dt;
  cab.shift = driving && cab.sinceShift < SHIFT ? ramp(0, 0.4, sin((cab.sinceShift / SHIFT) * PI)) : 0;
  cab.key = ease(cab.key, driving || (climb?.into === "car" && climb.along > 0.93) ? 1 : 0, 9, dt);
  cab.carFloor = floorTo(cab.carFloor, groundAt(car), dt);
  cab.carAt.set(seen.car.x, cab.carFloor, seen.car.z);
  cab.carTurn.setFromEuler(euler.set(seen.car.pitch, seen.car.heading, -seen.car.roll));

  // ---- The motorbike ----
  const turned = dt > 0 ? Math.atan2(sin(seen.ride.heading - cab.heading), Math.cos(seen.ride.heading - cab.heading)) / dt : 0;
  cab.heading = seen.ride.heading;
  if (riding) cab.lean = ease(cab.lean, max(-0.55, min(0.55, (turned * ride.speed) / 11)), 6, dt);
  else cab.lean = climb?.into === "ride" ? STAND * (1 - ramp(0.86, 1, climb.along)) : ease(cab.lean, STAND, 6, dt);
  cab.ground = ease(cab.ground, riding && abs(ride.speed) > 1.6 ? 0 : 1, 7, dt);
  cab.rideFloor = floorTo(cab.rideFloor, groundAt(ride), dt);
  cab.rideAt.set(seen.ride.x, cab.rideFloor, seen.ride.z);
  cab.rideTurn.setFromEuler(euler.set(0, seen.ride.heading, cab.lean));

  // ---- Whoever sits there ----
  cab.door[0] = cab.door[1] = 0;
  cab.helmet = riding ? 1 : 0;
  if (driving) return { into: "car", stage: stageAt("car", 1, false, cab), place: seen.car, done: true };
  if (riding) return { into: "ride", stage: stageAt("ride", 1, false, { ground: cab.ground, bike: ride.spec.id }), place: seen.ride, done: true };
  if (!climb) return null;
  const { into, along, flip, side, place, seat } = climb;
  const stage = stageAt(into, along, flip, { wheel: cab.wheel, lean: cab.lean, ground: cab.ground, bike: ride.spec.id, side, time, ...(seat && { high: seat.high, kind: seat.kind }) });
  cab.door[flip ? 1 : 0] = stage.door;
  cab.helmet = stage.helmet;
  if (into === "ride") {
    const at = fromPlace(place, stage.hat[0], stage.hat[2]);
    cab.hat.set(at.x, cab.rideFloor + stage.hat[1], at.z);
    cab.hatYaw = place.heading + stage.yaw;
  }
  return { into, stage, place, done: false };
}

const [at, turn, size, own] = [new Vector3(), new Quaternion(), new Vector3(), new Quaternion()];
/** Puts the player's model into the town. In a vehicle it leans and pitches along. */
export function placeFigure(figure: Matrix4, carried: Carried | null, tall: number, broad: number) {
  const { body, cab } = live;
  if (carried?.done) {
    const { stage, into } = carried;
    const [from, with_] = into === "car" ? [cab.carAt, cab.carTurn] : [cab.rideAt, cab.rideTurn];
    at.set(stage.x, 0, stage.z).applyQuaternion(with_).add(from);
    turn.copy(with_).multiply(own.setFromEuler(euler.set(0, stage.yaw, 0)));
  } else {
    at.set(body.root.x, body.root.y, body.root.z);
    turn.setFromEuler(euler.set(0, body.root.yaw, 0));
  }
  return figure.compose(at, turn, size.set(broad, tall, broad));
}
/** Where the body stands on the ground, and which way it is turned. */
export const rootOf = ({ stage, place }: Carried): Placed => ({ ...fromPlace(place, stage.x, stage.z), heading: place.heading + stage.yaw });
