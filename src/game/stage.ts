// Getting into the car, onto the motorbike and onto a chair, step by step, and what the body
// does once it is there. Everything is seen from the vehicle or the chair itself: metres to
// its right, up, and towards its back. Plain maths.
import { barOf } from "./hand.ts";
import type { Grip } from "./body.ts";
import plan from "./own-car.json" with { type: "json" };
import type { BikeId } from "./vehicles.ts";

export type Into = "car" | "ride" | "seat";
export type Foot = readonly [x: number, y: number, z: number, tip: number];
export interface Stage {
  /** Where the body is, and how far it is turned from where the vehicle points. */
  x: number; z: number; yaw: number;
  /** Height of the hips. */
  hip: number;
  bow: number; spine: number; head: number;
  /** Right, then left. */
  feet: [Foot, Foot];
  hands: [Grip | null, Grip | null];
  /** How far the car door on the body's side stands open, 0 to 1. */
  door: number;
  /** The helmet: 0 on the saddle, 1 on the head. */
  helmet: number;
  /** And where that is, until it sits. */
  hat: readonly [number, number, number];
}

const { sin, cos, max, min } = Math;
const ramp = (a: number, b: number, x: number) => {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** One moment: when, x, z, yaw, hips, bow, spine, head, then the outer foot and the inner foot. */
type Key = readonly [at: number, x: number, z: number, yaw: number, hip: number, bow: number, spine: number, head: number, outer: Foot, inner: Foot];
/** Through all moments without stopping at each of them. */
function between(keys: readonly Key[], u: number): number[] {
  let i = 0;
  while (i < keys.length - 2 && u > keys[i + 1]![0]) i++;
  const flat = (k: Key) => [k[1], k[2], k[3], k[4], k[5], k[6], k[7], ...k[8], ...k[9]];
  const at = (n: number) => keys[max(0, min(keys.length - 1, n))]!;
  const [k0, k1, k2, k3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  const [a, b, c, d] = [flat(k0), flat(k1), flat(k2), flat(k3)];
  const h = k2[0] - k1[0];
  const t = max(0, min(1, (u - k1[0]) / h));
  // The slope at a moment, zero where a value turns round, so that nothing swings past.
  const slope = (p: number, q: number, r: number, l: number, m: number) => (l <= 0 || m <= 0 || (q - p) * (r - q) <= 0 ? 0 : (2 * ((q - p) / l) * ((r - q) / m)) / ((q - p) / l + (r - q) / m));
  return b.map((from, n) => {
    const to = c[n]!;
    const m0 = slope(a[n]!, from, to, k1[0] - k0[0], h) * h;
    const m1 = slope(from, to, d[n]!, h, k3[0] - k2[0]) * h;
    return (1 + 2 * t) * (1 - t) ** 2 * from + t * (1 - t) ** 2 * m0 + t * t * (3 - 2 * t) * to + t * t * (t - 1) * m1;
  });
}

// ---- The car. From its right side, where the driver sits; the outer foot is the right one. ----
const SEAT = { x: plan.seat, z: 0.33 };
const IN_CAR: readonly Key[] = [
  [0, 1.42, 0.62, 0.95, 0.93, 0.05, 0.02, 0, [1.5, 0, 0.58, 0], [1.34, 0, 0.7, 0]],
  [0.3, 1.5, 0.7, 0.8, 0.92, 0.08, 0.03, 0.05, [1.56, 0, 0.62, 0], [1.42, 0, 0.78, 0]],
  [0.46, 1.16, 0.52, 0.42, 0.84, 0.3, 0.16, 0.05, [1.33, 0, 0.48, 0.15], [0.82, 0.42, 0.14, 0.1]],
  [0.6, 0.74, 0.4, 0.2, 0.6, 0.5, 0.3, 0.05, [1.24, 0, 0.3, 0.35], [0.36, 0.25, -0.28, -0.1]],
  [0.71, 0.42, 0.35, 0.06, 0.475, 0.12, 0.1, 0.02, [0.86, 0.44, 0.02, 0.2], [0.27, 0.235, -0.44, -0.35]],
  [0.82, SEAT.x, SEAT.z, 0, 0.465, -0.12, 0.06, 0.04, [0.47, 0.27, -0.42, -0.1], [0.27, 0.235, -0.46, -0.45]],
  [1, SEAT.x, SEAT.z, 0, 0.465, -0.15, 0.08, 0.06, [0.45, 0.235, -0.46, -0.45], [0.27, 0.235, -0.46, -0.45]],
];
/** Round the hinge at the front of the door. */
export const DOOR = { x: plan.hinge[0]!, z: plan.hinge[1]!, open: 1.12 };
const onDoor = (x: number, y: number, z: number, open: number): [number, number, number] => {
  const a = open * DOOR.open;
  const [dx, dz] = [x - DOOR.x, z - DOOR.z];
  return [DOOR.x + dx * cos(a) + dz * sin(a), y, DOOR.z - dx * sin(a) + dz * cos(a)];
};

/** The rim of the steering wheel: `a` runs clockwise from the top, seen by the driver. Gives the place and the way round. */
export const WHEEL = { x: plan.wheel[0]!, y: plan.wheel[1]!, z: plan.wheel[2]!, rake: plan.rake, radius: 0.176 };
export function onRim(a: number, out = 1) {
  const [c, s] = [cos(WHEEL.rake), sin(WHEEL.rake)];
  const [u, v, du, dv] = [sin(a) * WHEEL.radius * out, cos(a) * WHEEL.radius * out, cos(a), -sin(a)];
  return { x: WHEEL.x + u, y: WHEEL.y + v * c, z: WHEEL.z - v * s, tx: du, ty: dv * c, tz: -dv * s };
}

/** Pulls the door shut, then goes to the wheel. */
function toShut(rim: Grip, pull: Omit<Grip, "hold" | "close">, u: number): Grip {
  const t = 1 - ramp(0.9, 1, u);
  if (t <= 0) return rim;
  for (const c of ["x", "y", "z", "tx", "ty", "tz"] as const) rim[c] += (pull[c] - rim[c]) * t;
  return { ...rim, hold: ramp(0.76, 0.83, u) };
}

function inCar(u: number, wheel: number, brake: number, shift: number): Stage {
  const k = between(IN_CAR, u);
  const door = ramp(0.09, 0.32, u) - ramp(0.83, 0.96, u);
  // The hands go along with the wheel, and let it slip through when it turns further.
  const turn = max(-0.95, min(0.95, wheel));
  const rim = (at: number, hold: number, thumb: number): Grip => {
    const r = onRim(at + turn);
    return { x: r.x, y: r.y, z: r.z, tx: r.tx * thumb, ty: r.ty * thumb, tz: r.tz * thumb, hold, close: 0.85 };
  };
  const [handle, pull] = [onDoor(0.985, 0.755, 0.42, door), onDoor(0.69, 0.73, 0.02, door)];
  const toOpen = ramp(0, 0.08, u) * (1 - ramp(0.34, 0.42, u));
  const right: Grip =
    u < 0.6
      ? { x: handle[0], y: handle[1], z: handle[2], tx: 0, ty: 1, tz: -0.3, hold: toOpen, close: 0.6 }
      : toShut(rim(1.32, 1, -1), { x: pull[0], y: pull[1], z: pull[2], tx: 0, ty: 0.3, tz: -1 }, u);
  // The left hand steadies itself on the wheel, changes gear, and pulls the hand brake.
  const left = rim(-1.32, ramp(0.62, 0.78, u), 1);
  const reach = (much: number, x: number, y: number, z: number, ty: number, tz: number) => {
    if (much < 0.005) return;
    const mix = (a: number, b: number) => a + (b - a) * much;
    // In an arc over the console, not through it.
    Object.assign(left, { x: mix(left.x, x), y: mix(left.y, y) + sin(much * Math.PI) * 0.05, z: mix(left.z, z), tx: mix(left.tx, 0), ty: mix(left.ty, ty), tz: mix(left.tz, tz) });
  };
  reach(shift, plan.gear[0]!, plan.gear[1]! + 0.15, plan.gear[2]!, 0.2, -1);
  reach(brake, plan.pull[0]!, plan.pull[1]! + 0.26, plan.pull[2]! + 0.02 + brake * 0.09, 1, -0.1);
  return { x: k[0]!, z: k[1]!, yaw: k[2]!, hip: k[3]!, bow: k[4]!, spine: k[5]!, head: k[6]!, feet: [k.slice(7, 11) as never, k.slice(11, 15) as never], hands: [right, left], door, helmet: 0, hat: RESTING };
}

// ---- The motorbike. From its left side, where the stand is; the outer foot is the left one. ----
const SADDLE = { z: 0.33, hip: 0.88 };
/** Where the helmet waits, and where hands hold the bar: scripts/blender/motos.py has it there. */
export const RESTING = [0, 0.895, 0.36] as const;
/** So far from the palm is the middle of the bar, and nearly so far the side of the helmet. */
const BAR_OUT = barOf(0.9).out;
const BAR = [0.372, 1.02, -0.262] as const;
const PEG: Foot = [0.2, 0.225, -0.235, 0.05];
interface Saddle { z: number; hip: number; bow: number; bar: readonly [number, number, number]; peg: Foot; rest: readonly [number, number, number] }
/** Where one sits on each of the others, taken from scripts/blender/motos.py. `lean` is how far their riders bend forward. */
const seat = (z: number, hip: number, lean: number, bar: readonly [number, number, number], [x, y, back]: [number, number, number]): Saddle =>
  ({ z, hip, bow: 0.1 + (lean - 0.12) * 0.85, bar, peg: [x, y, back, 0.05], rest: [0, hip + 0.015, z + 0.03] });
const SADDLES: Record<BikeId, Saddle> = {
  twin: { ...SADDLE, bow: 0.1, bar: BAR, peg: PEG, rest: RESTING },
  bebek: seat(0.28, 0.893, 0.08, [0.312, 0.99, -0.282], [0.205, 0.205, 0.035]),
  matic: seat(0.25, 0.863, 0.05, [0.297, 0.99, -0.247], [0.155, 0.255, -0.025]),
  retro: seat(0.29, 0.885, 0.02, [0.317, 1.0, -0.252], [0.165, 0.215, -0.055]),
  maxi: seat(0.28, 0.898, 0.02, [0.332, 1.06, -0.237], [0.19, 0.28, -0.065]),
  trail: seat(0.25, 0.996, 0.2, [0.382, 1.19, -0.262], [0.215, 0.365, 0.255]),
  cafe: seat(0.37, 0.893, 0.5, [0.312, 0.85, -0.307], [0.225, 0.3, 0.325]),
  naked: seat(0.32, 0.928, 0.3, [0.362, 1.015, -0.297], [0.235, 0.345, 0.295]),
  bobber: seat(0.43, 0.748, 0.1, [0.332, 1.02, -0.202], [0.215, 0.235, -0.225]),
  sport: seat(0.34, 0.943, 0.62, [0.312, 0.888, -0.342], [0.225, 0.375, 0.355]),
  chopper: seat(0.41, 0.753, 0.0, [0.352, 1.275, -0.182], [0.205, 0.22, -0.275]),
};
/** Where the helmet waits on this one. */
export const restingOn = (bike: BikeId) => SADDLES[bike].rest;
const ON_BIKE: readonly Key[] = [
  [0, -0.62, 0.36, -1.0, 0.93, 0.1, 0.05, 0.12, [-0.7, 0, 0.26, 0], [-0.55, 0, 0.47, 0]],
  [0.14, -0.6, 0.36, -1.0, 0.92, 0.2, 0.1, 0.12, [-0.7, 0, 0.26, 0], [-0.55, 0, 0.47, 0]],
  [0.3, -0.64, 0.33, -0.7, 0.93, 0, -0.03, 0.02, [-0.7, 0, 0.26, 0], [-0.55, 0, 0.44, 0]],
  [0.46, -0.46, 0.25, -0.2, 0.92, 0.16, 0.06, 0, [-0.46, 0, 0.2, 0], [-0.4, 0.05, 0.38, 0.5]],
  [0.6, -0.34, 0.27, -0.1, 0.94, 0.34, 0.1, -0.1, [-0.42, 0, 0.18, 0.1], [-0.12, 0.98, 0.74, 0.9]],
  [0.72, -0.2, 0.31, -0.04, 0.92, 0.28, 0.08, -0.08, [-0.38, 0, 0.15, 0.2], [0.34, 0.72, 0.58, 0.8]],
  [0.86, -0.1, SADDLE.z, 0, 0.885, 0.14, 0.06, -0.05, [-0.34, 0, 0.1, 0.05], [0.33, 0.12, 0.12, 0.1]],
  [1, 0, SADDLE.z, 0, SADDLE.hip, 0.1, 0.06, -0.04, [-0.33, 0, 0.08, 0], [0.33, 0, 0.08, 0]],
];

/** `ground` is 1 with the feet down and 0 on the pegs. */
function onBike(u: number, ground: number, lean: number, bike: BikeId): Stage {
  const k = between(ON_BIKE, u);
  const own = SADDLES[bike];
  // The moves were made for one motorbike. On its way down the body goes to the seat of this one.
  const near = ramp(0.46, 0.86, u);
  k[1]! += (own.z - SADDLE.z) * near;
  k[3]! += (own.hip - SADDLE.hip) * near;
  k[4]! += (own.bow - 0.1) * near;
  const helmet = ramp(0.13, 0.31, u);
  const carry = ramp(0, 0.11, u) * (1 - ramp(0.32, 0.4, u));
  const bar = ramp(0.4, 0.52, u);
  const hat = helmetAt(helmet, k[0]!, k[1]!, k[2]!, lean, own.rest);
  const hands = [1, -1].map((side): Grip => {
    if (u > 0.4) return { x: side * own.bar[0], y: own.bar[1], z: own.bar[2], tx: -side, ty: 0.02, tz: -0.28, hold: bar, close: 0.9 };
    // Both palms on the sides of the helmet.
    const [c, s] = [cos(k[2]!), sin(k[2]!)];
    return { x: hat[0] + c * side * 0.115, y: hat[1] - 0.02, z: hat[2] - s * side * 0.115, tx: -s, ty: 0.7, tz: -c, hold: carry, close: 0.25, out: BAR_OUT };
  }) as [Grip, Grip];
  const down = (foot: Foot, side: number): Foot => (u < 1 || ground >= 1 ? foot : (foot.map((v, i) => v * ground + (i === 0 ? side * own.peg[0] : own.peg[i]!) * (1 - ground)) as never));
  const [outer, inner] = [k.slice(7, 11) as never as Foot, k.slice(11, 15) as never as Foot];
  return { x: k[0]!, z: k[1]!, yaw: k[2]!, hip: k[3]!, bow: k[4]! + (u < 1 ? 0 : 0.05 * (1 - ground)), spine: k[5]!, head: k[6]!, feet: [down(inner, 1), down(outer, -1)], hands, door: 0, helmet, hat };
}
/** On its way from the saddle to the head of someone who stands beside it. */
function helmetAt(t: number, x: number, z: number, yaw: number, lean: number, from: readonly [number, number, number]): [number, number, number] {
  const head = [x - sin(yaw) * 0.03, 1.62, z - cos(yaw) * 0.03];
  // Out towards the chest first, then up and over.
  const over = sin(Math.PI * t);
  const rest = [-sin(lean) * from[1], cos(lean) * from[1]] as const;
  return [rest[0] + (head[0]! - rest[0]) * t - sin(yaw) * over * 0.12, rest[1] + (head[1]! - rest[1]) * t + over * 0.13, from[2] + (head[2]! - from[2]) * t - cos(yaw) * over * 0.12];
}

// ---- Anything to sit on. Its front is ahead, and its height is told. ----
export type SeatKind = "chair" | "stool" | "bench" | "sofa" | "lounger" | "bed";
function onSeat(u: number, high: number, kind: SeatKind, time: number, side: number): Stage {
  const soft = kind === "sofa" ? 0.03 : 0;
  const lying = kind === "lounger";
  // On a stool the feet come off the ground.
  const up = max(0, high - 0.52);
  const [ahead, reach] = [-0.44, kind === "sofa" ? -0.46 : -0.4];
  const hip = high + 0.105 - soft;
  const feet = (x: number, z: number, y = 0, tip = 0): Foot => [x, y, z, tip];
  const settled: Key = lying
    ? [1, 0, 0.1, 0, high + 0.12, -0.62, -0.05, 0.32, feet(0.09, -0.74, high + 0.03, -1.1), feet(-0.09, -0.72, high + 0.03, -1.1)]
    : [1, 0, 0.03, 0, hip, kind === "stool" ? 0.06 : -0.1, 0.05, 0.02, feet(0.12, reach + up * 0.25, up), feet(-0.11, reach + 0.03 + up * 0.25, up)];
  // With a table in front one comes in from the side: the near foot first, then down, then the other.
  const [near, far] = [feet(side * 0.1, reach * 0.8, 0), feet(side * 0.5, reach * 0.5, 0)];
  const pair = (a: Foot, b: Foot): [Foot, Foot] => (side > 0 ? [b, a] : [a, b]);
  const keys: Key[] = side
    ? [
        [0, side * 0.52, -0.1, 0, 0.93, 0.02, 0.02, 0, ...pair(feet(side * 0.43, -0.1), feet(side * 0.61, -0.1))],
        [0.36, side * 0.36, -0.12, 0, 0.86, 0.26, 0.12, -0.12, ...pair(near, feet(side * 0.58, -0.12))],
        [0.72, side * 0.05, -0.02, 0, hip + 0.02, 0.3, 0.14, -0.1, ...pair(feet(-side * 0.1, reach, up * 0.7), far)],
        settled,
      ]
    : [
    [0, 0, ahead, 0, 0.93, 0.02, 0.02, 0, feet(0.095, ahead), feet(-0.095, ahead)],
    [0.42, 0, ahead * 0.62, 0, (0.93 + hip) / 2 + 0.05, 0.52, 0.2, -0.2, feet(0.1, reach), feet(-0.1, reach)],
    [0.74, 0, 0, 0, hip + 0.01, 0.34, 0.16, -0.12, feet(0.11, reach, up * 0.6), feet(-0.11, reach)],
    settled,
  ];
  const k = between(keys, u);
  const breath = sin(time * 1.5) * 0.012 * u;
  const still = ramp(0.7, 1, u);
  const rest = (side: number): Grip => ({ x: side * (lying ? 0.3 : 0.13), y: high + (lying ? 0.12 : 0.19 - soft), z: lying ? -0.12 : -0.27, tx: -side * 0.75, ty: 0.1, tz: -0.65, hold: still, close: 0.16 });
  return { x: k[0]!, z: k[1]!, yaw: 0, hip: k[3]!, bow: k[4]! + breath, spine: k[5]! + breath, head: k[6]! - breath, feet: [k.slice(7, 11) as never, k.slice(11, 15) as never], hands: [rest(1), rest(-1)], door: 0, helmet: 0, hat: RESTING };
}

/** The other way round, for the side that a list of moments was not made for. */
function mirrored(s: Stage): Stage {
  const foot = ([x, y, z, tip]: Foot): Foot => [-x, y, z, tip];
  const grip = (g: Grip | null) => g && { ...g, x: -g.x, tx: -g.tx };
  return { ...s, x: -s.x, yaw: -s.yaw, hat: [-s.hat[0], s.hat[1], s.hat[2]], feet: [foot(s.feet[1]), foot(s.feet[0])], hands: [grip(s.hands[1]), grip(s.hands[0])] };
}

export interface Settled {
  /** Angle of the steering wheel, clockwise, and how far the hand brake is pulled. */
  wheel?: number;
  brake?: number;
  /** The hand is at the gear lever, 0 to 1. */
  shift?: number;
  /** On the motorbike: how far it leans to its left on the stand, and the feet on the ground, 0 to 1. */
  lean?: number;
  ground?: number;
  bike?: BikeId;
  high?: number;
  kind?: SeatKind;
  /** In from the side: 1 from the right, -1 from the left, 0 from the front. */
  side?: number;
  time?: number;
}
/** Somewhere on the way, from 0 beside it to 1 sitting. */
export function stageAt(into: Into, along: number, flip: boolean, { wheel = 0, brake = 0, shift = 0, lean = 0, ground = 1, bike = "twin", high = 0.45, kind = "chair", side = 0, time = 0 }: Settled = {}): Stage {
  const u = max(0, min(1, along));
  let s = into === "car" ? inCar(u, wheel, brake, shift) : into === "ride" ? onBike(u, ground, flip ? -lean : lean, bike) : onSeat(u, high, kind, time, side);
  if (into === "car" && flip) {
    // In from the left: over to the seat on the right, whichever door it was.
    const m = mirrored(s);
    const over = ramp(0.6, 1, u);
    const slide = 2 * SEAT.x * over;
    s = u < 1 ? { ...m, x: m.x + slide, feet: m.feet.map(([x, y, z, tip]): Foot => [x + slide, y, z, tip]) as [Foot, Foot], hands: (u > 0.6 ? s.hands : m.hands).map((g) => g && { ...g, hold: u > 0.6 ? ramp(0.82, 1, u) : g.hold * (1 - ramp(0.45, 0.6, u)) }) as Stage["hands"] } : s;
  } else if (flip && into !== "seat") s = mirrored(s);
  if (into === "ride" && lean && u > 0.4) {
    // What belongs to the bike leans with it.
    const [c, n] = [cos(lean), sin(lean)];
    for (const g of s.hands) if (g) [g.x, g.y] = [g.x * c - g.y * n, g.x * n + g.y * c];
  }
  return s;
}
/** Beside it, where the way in begins. */
export const besideOf = (into: Into, flip: boolean, side = 0) => {
  const { x, z, yaw } = stageAt(into, 0, flip, { side });
  return { x, z, yaw };
};
