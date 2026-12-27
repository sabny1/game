// The player's car. Each axle has only so much grip, so a slide comes from the
// tyres giving way: pull the handbrake, or put the power down in a corner.
// Plain data and maths, like ride.ts.
import { YARD_BOXES } from "./cafe.ts";
import { CRAWL } from "./fuel.ts";
import { STATION_BOXES } from "./stations.ts";
import { forward, type Point } from "./layout.ts";
import { type CarSpec, COUPE } from "./vehicles.ts";
import { type Controls, keepOnTrack, type Obstacle, pushOut } from "./ride.ts";

export interface Car extends Point {
  spec: CarSpec;
  /** Nothing left in the tank: it only crawls. */
  spent?: boolean;
  heading: number;
  /** Metres per second along the nose, and towards the left door. */
  speed: number;
  slide: number;
  /** Radians per second, positive to the left. */
  spin: number;
  /** Angle of the front wheels, positive to the left. */
  wheels: number;
  /** Metres the wheels have rolled. */
  rolled: number;
  gear: number;
  /** 0 idles, 1 is the red line. */
  revs: number;
  /** How hard the rear tyres scrub over the road, 0 to 1. Smoke, marks and squeal follow it. */
  scrub: number;
  /** How far the body leans to the right and dips at the nose, in radians. */
  roll: number;
  pitch: number;
  /** How fast it is leaning and dipping: springs swing. */
  rolling: number;
  pitching: number;
  /** Seconds since the last knock, and how hard it was. */
  sinceHit: number;
  hit: number;
  /** Where it was hit: forwards and to the left of its middle, and which way it was pushed, in the town. */
  hitAt: { along: number; aside: number; nx: number; nz: number };
  /** How fast it drags along something, 0 to 1, and whether that is only a kerb. */
  rub: number;
  kerb: boolean;
}

export const CAR = { halfWidth: 0.99, halfLength: 2.3, front: 1.32, rear: 1.33, radius: 0.345 };

const G = 9.81;
const MOST_LOCK = 0.62;

export const createCar = (at: Point & { heading: number; spec?: CarSpec }): Car => ({
  ...at, spec: at.spec ?? COUPE, rolling: 0, pitching: 0, speed: 0, slide: 0, spin: 0, wheels: 0, rolled: 0, gear: 0, revs: 0, scrub: 0, roll: 0, pitch: 0, sinceHit: 9, hit: 0, hitAt: { along: 0, aside: 0, nx: 0, nz: 0 }, rub: 0, kerb: false,
});

/** What others bump into. */
export const bodyOf = ({ x, z, heading }: Car): Obstacle => ({ x, z, heading, halfWidth: CAR.halfWidth, halfLength: CAR.halfLength });

/** Sideways force of a tyre for its slip angle: rises, peaks, then lets go a little. */
const bite = (slip: number) => Math.sin(1.45 * Math.atan(9 * slip));
const approach = (from: number, to: number, step: number) => (from < to ? Math.min(to, from + step) : Math.max(to, from - step));

export function stepCar(car: Car, controls: Controls & { jump?: boolean }, obstacles: readonly Obstacle[], delta: number, road = 1) {
  // Tyres are stiff, so the maths wants small steps.
  const steps = Math.max(1, Math.ceil(delta / 0.008));
  for (let i = 0; i < steps; i++) rollCar(car, controls, delta / steps, road);
  car.rub *= Math.exp(-delta * 9);
  collide(car, obstacles);
  car.sinceHit += delta;
}

/** The physics alone, on an endless plain. `road` is the share of its grip the ground offers: 1 on dry asphalt. */
export function rollCar(car: Car, controls: Controls & { jump?: boolean }, dt: number, road = 1) {
  const { spec } = car;
  const pace = Math.hypot(car.speed, car.slide);
  const drift = pace > 3 ? Math.atan2(car.slide, Math.abs(car.speed)) : 0;
  const hand = Boolean(controls.jump);

  // The wheels turn less at speed, and the driver steers into a slide by himself, as skilled hands do.
  const lock = MOST_LOCK / (1 + (pace / 17) ** 2 * 0.9);
  const wish = -controls.steer * Math.max(lock, Math.min(MOST_LOCK, Math.abs(drift) * 1.1)) + (car.speed > 3 ? drift * 0.72 : 0);
  car.wheels = approach(car.wheels, Math.max(-0.75, Math.min(0.75, wish)), dt * (Math.abs(controls.steer) > 0.05 ? 3.4 : 5));

  // Engine, brakes and air.
  let push = 0;
  const backwards = car.speed < -0.3;
  if (controls.gas) push = backwards ? 9 : (spec.pull / spec.mass) * Math.max(0, 1 - (Math.max(0, car.speed) / spec.top) ** spec.fade) * (hand ? 0.35 : 1);
  if (controls.gas && car.spent && !backwards) push = car.speed < CRAWL ? 1.4 : -Math.min(1.7, (car.speed - CRAWL) * 4);
  if (controls.brake) push = car.speed > 0.5 ? -spec.brakes / spec.mass : car.speed > -7 ? -4.5 : 0;
  if (!controls.gas && !controls.brake) push = -Math.sign(car.speed) * Math.min(Math.abs(car.speed) * 4, spec.coast / spec.mass);
  if (hand && Math.abs(car.speed) > 0.2) push -= Math.sign(car.speed) * 4.2;
  // Wheels cannot push harder than the road holds: they spin, or slide.
  const most = 11.4 * road * (spec.hold ?? 1);
  const spun = Math.max(0, Math.abs(push) - most);
  push = Math.max(-most, Math.min(most, push));
  push -= 0.0016 * car.speed * Math.abs(car.speed);

  // Power and handbrake both take grip away from the rear.
  const power = controls.gas && car.speed > 2 ? Math.min(1, push / 9) : 0;
  const [frontGrip, backGrip] = [spec.grip[0] * road, spec.grip[1] * road];
  // Weight goes to the back under power and to the front under the brakes, and grip goes with it.
  const front0 = spec.front - (Math.max(-1.2, Math.min(1.2, push / G)) * spec.shift);
  const rearGrip = backGrip * (hand ? 0.42 : 1 - (0.36 + 0.4 * (1 - road)) * power * Math.min(1, Math.abs(controls.steer) + Math.abs(drift) * 0.8));
  const along = Math.max(Math.abs(car.speed), 1.5);
  const front = -frontGrip * G * front0 * bite(Math.atan2(car.slide + CAR.front * car.spin, along) - car.wheels * Math.sign(car.speed || 1));
  const rear = -rearGrip * G * (1 - front0) * bite(Math.atan2(car.slide - CAR.rear * car.spin, along));

  if (Math.abs(car.speed) < 2.5 && Math.abs(car.slide) < 1) {
    // Rolling slowly: the wheels simply lead the way.
    const spin = (car.speed * Math.tan(car.wheels)) / (CAR.front + CAR.rear);
    car.spin += (spin - car.spin) * Math.min(1, dt * 14);
    car.slide += (car.spin * CAR.rear - car.slide) * Math.min(1, dt * 14);
    car.speed += push * dt;
  } else {
    const [sin, cos] = [Math.sin(car.wheels), Math.cos(car.wheels)];
    const forwards = push - front * sin * 0.55 + car.slide * car.spin;
    car.slide += (front * cos + rear - car.speed * car.spin) * dt;
    car.speed += forwards * dt;
    car.spin += ((CAR.front * front * cos - CAR.rear * rear) / spec.yaw) * dt;
    // A little help against spinning round, stronger once the driver lets go.
    car.spin *= Math.exp(-dt * (Math.abs(controls.steer) < 0.05 ? 2.4 : 0.75));
    // Past some forty degrees the nose stops running away, so a slide can be held on the throttle.
    if (car.spin * drift < 0) car.spin *= Math.exp(-dt * 11 * Math.max(0, Math.abs(drift) - 0.5));
    if (controls.gas && Math.abs(drift) > 0.15) {
      const keep = (0.6 + 2 * Math.abs(controls.steer)) * dt * Math.min(1, Math.abs(drift) * 2);
      car.speed += keep * Math.cos(drift);
      car.slide += keep * Math.sin(drift);
    }
  }
  if (!controls.gas && !controls.brake && Math.abs(car.speed) < 0.12) car.speed = 0;

  car.heading += car.spin * dt;
  const ahead = forward(car.heading);
  const left = forward(car.heading + Math.PI / 2);
  car.x += (ahead.x * car.speed + left.x * car.slide) * dt;
  car.z += (ahead.z * car.speed + left.z * car.slide) * dt;
  car.rolled += car.speed * dt;

  const slipping = Math.abs(Math.atan2(car.slide - CAR.rear * car.spin, along));
  const scrub = Math.min(1, Math.max(0, (slipping - 0.13) * 3.2) + (hand && pace > 3 ? 0.55 : 0) + (controls.gas && car.speed > 0 && car.speed < 5 ? 0.35 : 0) + Math.min(0.5, spun * 0.12)) * Math.min(1, pace / 3);
  car.scrub += (scrub - car.scrub) * Math.min(1, dt * 12);

  const { gears } = spec;
  car.gear = Math.min(car.gear, gears.length - 1);
  while (car.gear < gears.length - 1 && car.speed > gears[car.gear]! * 0.97) car.gear++;
  while (car.gear > 0 && car.speed < gears[car.gear - 1]! * 0.72) car.gear--;
  const turning = Math.min(1, Math.abs(car.speed) / gears[car.gear]! + car.scrub * 0.22 * power);
  car.revs += (Math.max(0.12 + (controls.gas ? 0.1 : 0), turning) - car.revs) * Math.min(1, dt * 9);
  // The body hangs on springs: it leans into place, a little too far, and settles.
  const swing = (at: number, speed: number, goal: number) => speed + ((goal - at) * spec.stiff ** 2 - 2 * spec.damping * spec.stiff * speed) * dt;
  car.rolling = swing(car.roll, car.rolling, (front + rear) * 0.0048 * spec.lean);
  car.roll += car.rolling * dt;
  car.pitching = swing(car.pitch, car.pitching, -push * 0.0026 * spec.lean);
  car.pitch += car.pitching * dt;
}

/** Three circles stand for the body: one at each axle and one between them. */
const ENDS = [1.36, 0, -1.36];

function collide(car: Car, obstacles: readonly Obstacle[]) {
  for (let round = 0; round < 2; round++) {
    let moved = false;
    for (const end of ENDS) {
      const ahead = forward(car.heading);
      const at = { x: car.x + ahead.x * end, z: car.z + ahead.z * end };
      const road = keepOnTrack(at, CAR.halfWidth);
      let to: Point = road;
      let hit = road.hit;
      let kerb = true;
      for (const list of [obstacles, YARD_BOXES, STATION_BOXES]) {
        for (const box of list) {
          if (Math.abs(box.x - at.x) > 8 || Math.abs(box.z - at.z) > 8) continue;
          const pushed = pushOut(to, CAR.halfWidth, box);
          if (pushed) [to, hit, kerb] = [pushed, true, false];
        }
      }
      if (hit) moved = knock(car, at, to, end, kerb) || moved;
    }
    if (!moved) return;
  }
}

/** Moves the body so that one end goes from `at` to `to`, and takes away the speed into whatever is there. */
function knock(car: Car, at: Point, to: Point, end: number, kerb: boolean): boolean {
  const [dx, dz] = [to.x - at.x, to.z - at.z];
  const deep = Math.hypot(dx, dz);
  if (deep < 1e-4) return false;
  const [nx, nz] = [dx / deep, dz / deep];
  car.x += dx;
  car.z += dz;
  const ahead = forward(car.heading);
  const left = forward(car.heading + Math.PI / 2);
  // How the wall stands to the body, and how fast this end runs into it.
  const [along, aside] = [nx * ahead.x + nz * ahead.z, nx * left.x + nz * left.z];
  const into = car.speed * along + (car.slide + car.spin * end) * aside;
  if (into >= 0) return true;
  car.kerb = kerb;
  const past = Math.abs(car.speed * aside - (car.slide + car.spin * end) * along);
  car.rub = Math.max(car.rub, Math.min(1, past / 16) * Math.min(1, 0.35 - into * 0.3));
  // The body is longer than its three circles.
  const reach = Math.abs(along) > 0.7 ? CAR.halfLength : CAR.halfWidth;
  const place = { along: Math.max(-CAR.halfLength, Math.min(CAR.halfLength, end - along * reach)), aside: Math.max(-CAR.halfWidth, Math.min(CAR.halfWidth, -aside * CAR.halfWidth)), nx, nz };
  if (car.sinceHit > 0.18 || -into / 14 > car.hit) car.hitAt = place;
  car.speed -= into * along * 1.15;
  car.slide -= into * aside * 1.15;
  car.spin -= Math.max(-1.6, Math.min(1.6, ((into * aside * end) / car.spec.yaw) * 0.55));
  // Scraping along costs a little as well.
  car.speed *= 1 - Math.min(0.12, -into * 0.012);
  if (-into > 2) Object.assign(car, { sinceHit: 0, hit: Math.min(1, -into / 14), pitching: car.pitching + into * along * 0.03, rolling: car.rolling + into * aside * 0.03 });
  return true;
}
