// Hands of people in scenes. The town's figures end in a stiff mitten; here every finger gets
// two joints and the wrist its own. A hand goes from pose to pose on a bow, without a kink in
// speed, its wrist trails behind the arm and the fingers behind the wrist. Plain maths.
import { Quaternion, Vector3 } from "three";
import { BONES, REST } from "../../game/body.ts";
import { follow, type Spring, spring } from "../../game/tuning.ts";

type Spot3 = readonly [number, number, number];
const { abs, exp, hypot, max, min, PI, sin } = Math;
const clamp = (v: number, a: number, b: number) => max(a, min(b, v));

export const DIGITS = ["thumb", "index", "middle", "ring", "little"] as const;
/** Of a right hand that hangs, palm to the thigh: wrist, then for each digit where it bends first and second. */
export const WRIST: Spot3 = [0.247, 0.885, -0.012];
export const JOINTS: readonly (readonly [Spot3, Spot3])[] = [
  [[0.233, 0.832, -0.056], [0.223, 0.79, -0.071]],
  [[0.243, 0.788, -0.052], [0.237, 0.752, -0.0585]],
  [[0.245, 0.785, -0.033], [0.238, 0.752, -0.0385]],
  [[0.243, 0.786, -0.014], [0.235, 0.752, -0.0165]],
  [[0.24, 0.79, 0.004], [0.231, 0.756, 0.004]],
];
/** Bones in one hand: the palm, then two for each digit. */
export const PER_HAND = 1 + DIGITS.length * 2;
const mirrored = ([x, y, z]: Spot3, i: 0 | 1): Spot3 => [i ? -x : x, y, z];
export const HAND_BONES: { name: string; rest: Spot3 }[] = ([0, 1] as const).flatMap((i) => [
  { name: `palm${i ? "L" : "R"}`, rest: mirrored(WRIST, i) },
  ...DIGITS.flatMap((name, d) => JOINTS[d]!.map((spot, k) => ({ name: `${name}${k + 1}${i ? "L" : "R"}`, rest: mirrored(spot, i) }))),
]);
/** Between two bones there is a third that turns half as far, or an elbow folds like a hinge and a sleeve breaks. */
const at = (name: (typeof BONES)[number]) => REST[BONES.indexOf(name)]! as Spot3;
const HALVES = ([0, 1] as const).flatMap((i) => {
  const [upper, fore] = i ? [at("upperArmL"), at("foreArmL")] : [at("upperArmR"), at("foreArmR")];
  const wrist = mirrored(WRIST, i);
  return [{ name: `shoulder${i ? "L" : "R"}`, rest: upper }, { name: `elbow${i ? "L" : "R"}`, rest: fore }, { name: `turn${i ? "L" : "R"}`, rest: [0, 1, 2].map((k) => (fore[k]! + wrist[k]!) / 2) as unknown as Spot3 }];
});
/** Every bone of somebody in a scene, body first. */
export const PUPPET: { name: string; rest: Spot3 }[] = [...BONES.map((name, i) => ({ name: name as string, rest: REST[i]! as Spot3 })), ...HAND_BONES, ...HALVES];
/** Shoulder, elbow and the middle of the forearm, of one side. */
export const halvesOf = (i: 0 | 1) => [0, 1, 2].map((k) => BONES.length + PER_HAND * 2 + i * 3 + k) as [number, number, number];

const step = (x: number, a: number, b: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Which bones of a hand pull at a spot of the model, as [bone in the hand or -1 for the forearm, how much]. */
export function pullsAt(x: number, y: number, z: number): [number, number][] {
  const out = abs(x);
  const palm = 1 - step(y, 0.868, 0.905);
  const pulls: [number, number][] = [[-1, 1 - palm]];
  // The thumb lies in front of the palm, nearer to the thigh, and ends above the fingers.
  const thumb = y > 0.757 ? (y > 0.8 ? (1 - step(y, 0.805, 0.85)) * step(-z, 0.05, 0.068) : out < 0.2297 && z < -0.056 ? 1 : 0) : 0;
  if (thumb > 0) {
    const tip = thumb * (1 - step(y, 0.782, 0.8));
    pulls.push([1, thumb - tip], [2, tip]);
  }
  const rest = palm - thumb;
  const finger = rest * (1 - step(y, 0.772, 0.8));
  pulls.push([0, rest - finger]);
  if (finger > 0) {
    const lean = (0.79 - y) * 0.12;
    const at = z + lean;
    // Between two fingers the skin belongs to both; past the web it belongs to one.
    const soft = y > 0.768 ? 0.006 : 0.0004;
    const edges = [-0.0415, -0.0225, -0.0035];
    const past = edges.map((edge) => step(at, edge - soft, edge + soft));
    const share = [1 - past[0]!, past[0]! * (1 - past[1]!), past[1]! * (1 - past[2]!), past[2]!];
    const tip = 1 - step(y, 0.743, 0.76);
    share.forEach((much, f) => {
      const all = much * finger;
      if (all > 0.002) pulls.push([3 + f * 2, all * (1 - tip)], [4 + f * 2, all * tip]);
    });
  }
  return pulls.filter(([, much]) => much > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4);
}

/** How far each digit closes, thumb first, and how far the fingers stand apart. */
interface Shape {
  curl: readonly [number, number, number, number, number];
  spread: number;
}
export const SHAPES = {
  loose: { curl: [0.12, 0.16, 0.26, 0.34, 0.4], spread: 0.1 },
  cup: { curl: [-0.1, 0.06, 0.13, 0.2, 0.24], spread: 0.35 },
  open: { curl: [-0.35, -0.04, 0, 0.05, 0.05], spread: 0.8 },
  flat: { curl: [0, 0, 0.02, 0.04, 0.08], spread: 0.05 },
  point: { curl: [0.75, 0, 0.82, 0.92, 0.95], spread: 0 },
  fist: { curl: [0.95, 0.92, 0.96, 1, 1], spread: 0 },
  pinch: { curl: [0.6, 0.5, 0.34, 0.24, 0.18], spread: 0.25 },
  bar: { curl: [-0.2, 0.62, 0.66, 0.7, 0.74], spread: 0.05 },
  hook: { curl: [-0.35, 0.3, 0.32, 0.34, 0.36], spread: 0.15 },
  grip: { curl: [0.45, 0.5, 0.56, 0.62, 0.64], spread: 0.1 },
  thumb: { curl: [-0.45, 0.92, 0.96, 1, 1], spread: 0 },
} satisfies Record<string, Shape>;
export type ShapeName = keyof typeof SHAPES;

/** Where a hand wants to be. */
export interface Hold {
  /** Of the wrist, on its own side: outward, up, forward. */
  at: Spot3;
  /** Quarter turns of the palm: up is 1, down is -1, and 0 has the thumb on top. */
  twist?: number;
  /** How far the elbow stands off. */
  out?: number;
  /** The wrist: towards the palm, and towards the thumb. */
  flex?: number;
  dev?: number;
  shape?: ShapeName;
  /** 0 lets the arm hang. */
  much?: number;
}
export interface Goal extends Hold {
  /** Another name is another move; the same name follows as it changes. */
  key: string;
  /** Seconds to get there. */
  time?: number;
}

const WAYS = ["x", "y", "z", "twist", "out", "flex", "dev", "much"] as const;
const [ALL, SPACE] = [WAYS.length, 3];
/** A spring that may swing past its goal, as loose joints do. */
interface Swing { at: number; speed: number }
const swing = (s: Swing, goal: number, quick: number, damp: number, dt: number) => {
  s.speed += (quick * quick * (goal - s.at) - 2 * damp * quick * s.speed) * dt;
  s.at += s.speed * dt;
  return s.at;
};
export interface HandNow {
  /** How far each finger is bent round what it lies on, and whether it lay there before. */
  touch: number[];
  touched: boolean;
  goal: Goal;
  /** The next one, which this hand has not noticed yet. */
  next: Goal | null;
  wait: number;
  /** Lateness of this hand: the two never move as one. */
  late: number;
  age: number;
  time: number;
  /** What is left of the pose before, and how fast that was going. */
  from: Float64Array;
  speed: Float64Array;
  raw: Float64Array;
  was: Float64Array;
  arc: [number, number, number];
  soft: Spring[];
  /** Of the wrist, and of each digit. */
  drag: [Swing, Swing];
  curls: Swing[];
  spread: Swing;
  /** Knocks from stressed words while it holds a pose. */
  beat: Swing;
  /** Finished: in the order of WAYS. */
  now: Float64Array;
  moves: number;
}
export const HANG: Goal = { key: "hang", at: [0.25, 0.89, 0.02], much: 0, shape: "loose", flex: 0.06 };

export function createHand(late: number): HandNow {
  const start = valuesOf(HANG, new Float64Array(ALL));
  return {
    goal: HANG, next: null, wait: 0, late, age: 9, time: 1, from: new Float64Array(ALL), speed: new Float64Array(ALL), raw: start.slice(), was: start.slice(), arc: [0, 0, 0],
    soft: WAYS.map((_, i) => spring(start[i]!)), drag: [{ at: 0, speed: 0 }, { at: 0, speed: 0 }], curls: SHAPES.loose.curl.map((at) => ({ at, speed: 0 })), spread: { at: 0.1, speed: 0 }, touch: [0, 0, 0, 0, 0], touched: false, beat: { at: 0, speed: 0 }, now: start.slice(), moves: 0,
  };
}
function valuesOf({ at, twist = 0, out = 0.2, flex = 0, dev = 0, much = 1 }: Goal, into: Float64Array) {
  into.set([at[0], at[1], at[2], twist, out, flex, dev, much]);
  return into;
}

const want = new Float64Array(ALL);
/** What is left after `u` of the way, of something that was `off` and moved with `v`: gone without a jolt at the end. */
function rest(off: number, v: number, u: number, time: number) {
  if (u >= 1) return 0;
  const w = v * time;
  return off + w * u - (10 * off + 6 * w) * u ** 3 + (15 * off + 8 * w) * u ** 4 - (6 * off + 3 * w) * u ** 5;
}

/** One step of one hand. `quick` is how lively its owner is, `beat` a word stressed just now. */
export function stepHand(hand: HandNow, goal: Goal, quick: number, beat: number, t: number, dt: number) {
  // ---- Notice a new goal, the slower hand a moment later ----
  if (goal.key === hand.goal.key) {
    hand.goal = goal;
    hand.next = null;
  } else {
    if (hand.next?.key !== goal.key) hand.wait = hand.late;
    hand.next = goal;
    hand.wait -= dt;
    if (hand.wait <= 0) {
      const { raw, was, from, speed } = hand;
      valuesOf(goal, want);
      for (let i = 0; i < ALL; i++) {
        from[i] = raw[i]! - want[i]!;
        speed[i] = clamp(dt > 0 ? (raw[i]! - was[i]!) / dt : 0, -3, 3);
      }
      const far = hypot(from[0]!, from[1]!, from[2]!);
      hand.goal = goal;
      hand.next = null;
      hand.age = 0;
      hand.moves++;
      hand.time = goal.time ?? (0.36 + 0.62 * far) / quick ** 0.7;
      // Off the straight line: out in front of the body, and each time by another way.
      const side = sin(hand.moves * 2.4) * 0.5 + 0.5;
      const much = min(0.09, far * 0.2);
      hand.arc = [much * (0.25 + 0.5 * side), much * (0.55 - side), much * 0.9];
    }
  }
  hand.age += dt;
  const u = min(1, hand.age / hand.time);
  valuesOf(hand.goal, want);
  const { raw, was, now } = hand;
  was.set(raw);
  const bow = 16 * u * u * (1 - u) * (1 - u);
  for (let i = 0; i < ALL; i++) {
    // The wrist turns a little after the hand has set off.
    const late = i === 3 || i === 5 || i === 6 ? clamp((hand.age - 0.05) / hand.time, 0, 1) : u;
    raw[i] = want[i]! + rest(hand.from[i]!, i === 3 || i === 5 || i === 6 ? 0 : hand.speed[i]!, late, hand.time) + (i < SPACE ? hand.arc[i as 0 | 1 | 2] * bow : 0);
  }

  // ---- Small knocks on stressed words, and never quite still ----
  hand.beat.speed += beat * 1.15;
  swing(hand.beat, 0, 11, 0.62, dt);
  const knock = hand.beat.at;
  const alive = raw[7]!;
  const wander = (k: number) => (sin(t * 1.13 + k * 4.7) + sin(t * 1.93 + k * 9.1) * 0.6 + sin(t * 3.1 + k * 2.3) * 0.25) * alive;
  const seed = hand.late * 31 + 1;
  const last = [now[0]!, now[1]!, now[2]!];
  // The elbow finds its place after the hand has: it is dragged along, never placed.
  for (let i = 0; i < ALL; i++) follow(hand.soft[i]!, raw[i]!, i === 4 ? 0.3 : 0.07, dt);
  const s = (i: number) => hand.soft[i]!.at;
  now[0] = s(0) + wander(seed) * 0.0045 + knock * 0.12;
  now[1] = s(1) + wander(seed + 1) * 0.005 - knock * 0.42;
  now[2] = s(2) + wander(seed + 2) * 0.0045 + knock * 0.22;
  now[3] = s(3) + wander(seed + 3) * 0.04;
  now[4] = s(4) + wander(seed + 4) * 0.09 - clamp(hand.soft[0]!.speed, -1.2, 1.2) * 0.22;
  now[7] = clamp(s(7), 0, 1);

  // ---- The wrist trails, and the fingers trail the wrist ----
  const v = [0, 1, 2].map((i) => clamp((now[i]! - last[i]!) / max(dt, 1e-4), -1.8, 1.8)) as [number, number, number];
  // A palm that faces up feels up and down, one that stands feels left and right.
  const up = sin((clamp(s(3), -1, 1) * PI) / 2);
  const flat = 1 - abs(up);
  const push = v[1] * up - v[0] * flat;
  const along = v[1] * flat + v[2] * 0.15;
  swing(hand.drag[0], -0.42 * push, 15, 0.5, dt);
  swing(hand.drag[1], -0.26 * along, 15, 0.55, dt);
  now[5] = clamp(s(5) + hand.drag[0].at + wander(seed + 5) * 0.035 + knock * 1.6, -1.1, 1.2);
  now[6] = clamp(s(6) + hand.drag[1].at + wander(seed + 6) * 0.03 - knock * 0.8, -0.45, 0.4);

  const { curl, spread }: Shape = SHAPES[(hand.goal.shape ?? "loose") as ShapeName];
  curl.forEach((goalCurl, d) => {
    // Bending the wrist back closes the fingers a little, and the other way round.
    const loose = 1 - min(1, abs(goalCurl)) * 0.7;
    const goes = goalCurl + (-now[5]! * 0.16 - push * 0.12) * loose + wander(seed + d * 1.7) * 0.022;
    swing(hand.curls[d]!, clamp(goes, -0.45, 1.05), 15.5 - d * 1.1, 0.72, dt);
  });
  swing(hand.spread, spread, 12, 0.8, dt);
}

const [X, Y, Z] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
const [q1, q2] = [new Quaternion(), new Quaternion()];
const v1 = new Vector3();
/** Something under a hand: how far a point is from it, and how much the fingers lie on it, 0 to 1. */
export interface Contact {
  clear(p: Vector3): number;
  much: number;
}
/** Half as thick as a finger. */
const FINGER = 0.0085;
/** Puts the bones of a hand onto its forearm. `turn` is what is left of the twist for the wrist. */
export function layHand(hand: HandNow, i: 0 | 1, wrist: Vector3, fore: Quaternion, turn: number, places: readonly Vector3[], turns: readonly Quaternion[], palm: Quaternion | null = null, flat = 0, on: Contact | null = null) {
  const first = BONES.length + i * PER_HAND;
  const side = i ? 1 : -1;
  const place = (bone: number, parent: number) => {
    const [a, b] = [PUPPET[bone]!.rest, PUPPET[parent]!.rest];
    places[bone]!.copy(v1.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]).applyQuaternion(turns[parent]!).add(places[parent]!));
  };
  places[first]!.copy(wrist);
  turns[first]!.copy(fore).multiply(q1.setFromAxisAngle(Y, turn)).multiply(q1.setFromAxisAngle(Z, side * hand.now[5]!)).multiply(q1.setFromAxisAngle(X, hand.now[6]!));
  if (palm && flat > 0.002) turns[first]!.slerp(palm, flat);
  const bend = (d: number, c: number) => {
    const [one, two] = [first + 1 + d * 2, first + 2 + d * 2];
    place(one, first);
    if (d === 0) {
      // Across the palm, or away from it.
      q1.setFromAxisAngle(X, -c * 0.55).multiply(q2.setFromAxisAngle(Z, side * c * 0.6)).multiply(q2.setFromAxisAngle(Y, -side * c * 0.5));
      turns[one]!.copy(turns[first]!).multiply(q1);
      place(two, one);
      turns[two]!.copy(turns[one]!).multiply(q1.setFromAxisAngle(Z, side * max(-0.1, c) * 0.8));
      return;
    }
    const fan = hand.spread.at * [0, 0.16, 0.04, -0.09, -0.22][d]!;
    turns[one]!.copy(turns[first]!).multiply(q1.setFromAxisAngle(X, fan)).multiply(q1.setFromAxisAngle(Z, side * c * 1.3));
    place(two, one);
    turns[two]!.copy(turns[one]!).multiply(q1.setFromAxisAngle(Z, side * max(0, c) * 1.55));
  };
  /** What room a finger has when it is bent like this. */
  const room = (d: number, c: number) => {
    bend(d, c);
    const two = first + 2 + d * 2;
    const [a, b] = [PUPPET[two - 1]!.rest, PUPPET[two]!.rest];
    let least = Infinity;
    for (const u of [0, 0.45, 0.85]) least = min(least, on!.clear(v1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).multiplyScalar(u).applyQuaternion(turns[two]!).add(places[two]!)) - FINGER);
    return least;
  };
  DIGITS.forEach((_, d) => {
    let c = hand.curls[d]!.at;
    if (on) {
      // It closes until it touches, like the fingers of anybody who takes hold of something.
      let [open, gap] = [d ? -0.4 : -1.2, 0];
      gap = room(d, open);
      const most = d ? 0.9 : 0.6;
      while (gap > 0 && open < most) {
        const next = open + 0.09;
        const then = room(d, next);
        if (then <= 0) {
          open += (0.09 * gap) / (gap - then);
          break;
        }
        [open, gap] = [next, then];
      }
      // Nothing there to touch: then it stays loosely bent.
      if (open >= most) open = c;
      hand.touch[d] = hand.touched ? hand.touch[d]! + (open - hand.touch[d]!) * 0.35 : open;
      // In the air it is as loose as it likes, but never in the cloth.
      c = min(c + (hand.touch[d]! - c) * on.much, open + 0.03);
    }
    bend(d, c);
  });
  hand.touched = Boolean(on);
}
export const fade = (dt: number, seconds: number) => 1 - exp(-dt / seconds);
/** The joints of each digit and its tip. */
export function handPoints(i: 0 | 1, places: readonly Vector3[], turns: readonly Quaternion[]): Vector3[] {
  return DIGITS.flatMap((_, d) => {
    const two = BONES.length + i * PER_HAND + 2 + d * 2;
    const [a, b] = [PUPPET[two - 1]!.rest, PUPPET[two]!.rest];
    // The last part is a little shorter than the one before.
    const tip = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).multiplyScalar(0.85).applyQuaternion(turns[two]!).add(places[two]!);
    return [places[two - 1]!.clone(), places[two]!.clone(), tip];
  });
}
