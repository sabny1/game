// How the player moves: poses over time, written for this game by hand, so there is nobody to
// ask for a licence. None of them travels: the physics moves the body, and body.ts puts the
// feet on the ground. What is marked `standIn` waits for a better one. Getting in, on and
// down on a chair is in stage.ts, because there hands and feet have a place to be. How tired,
// hurt or loaded somebody is comes on top, in mood.ts.

import { GREET } from "./motion.ts";

/** Numbers that make up a pose. Angles are in radians, distances in metres. */
export const C = {
  /** Hips: to the right, up, back; bowed forward, turned left, tipped to the left. */
  px: 0, py: 1, pz: 2, bow: 3, yaw: 4, roll: 5,
  /** Spine, chest and head, on top of what is below them. */
  spineBow: 6, spineYaw: 7, spineRoll: 8, chestBow: 9, chestYaw: 10, chestRoll: 11, headBow: 12, headYaw: 13, headRoll: 14,
  /** Arms: forward, out to the side, twisted inward, and the elbow. */
  armR: 15, outR: 16, twistR: 17, elbowR: 18, armL: 19, outL: 20, twistL: 21, elbowL: 22,
  /** Feet as the clip wants them, from the ground under the hips. Only used off the ground and in vehicles. */
  xR: 23, yR: 24, zR: 25, tipR: 26, xL: 27, yL: 28, zL: 29, tipL: 30,
} as const;
export const CHANNELS = 31;
export type Pose = Float64Array;
export const createPose = (): Pose => new Float64Array(CHANNELS);

const { sin, cos, PI, max, min, abs, exp } = Math;
const ramp = (a: number, b: number, x: number) => {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Comes in between `a` and `b`, and goes again between `c` and `d`. */
const during = (a: number, b: number, c: number, d: number, x: number) => ramp(a, b, x) * (1 - ramp(c, d, x));
type Part = Partial<Record<keyof typeof C, number>>;
const put = (out: Pose, part: Part, weight = 1) => {
  for (const name in part) {
    const k = C[name as keyof typeof C];
    out[k] = out[k]! + part[name as keyof typeof C]! * weight;
  }
};
/**
 * The strides share one clock: `t` runs from 0 to 1 over a left and a right step, and at 0
 * the right foot touches the ground, in all three. So a left foot always meets a left foot.
 */
interface Stride {
  /** Arms: middle and swing, elbow and how much it opens and closes. */
  arm: number; swing: number; elbow: number; flex: number; out: number;
  /** Hips and shoulders against each other. */
  hips: number; chest: number;
  low: number; bounce: number; sway: number; dip: number; bow: number;
  /** Moment at which the body is lowest. */
  sunk: number;
  /** How far forearms, shoulders and head come after what moves them, in parts of a stride. */
  late: number;
  /** The back gives with every step. */
  nod: number;
}
const stride = (s: Stride) => (t: number, out: Pose, w: number) => {
  const c = cos(2 * PI * t);
  const side = sin(2 * PI * t + 0.25);
  // Nothing in a body moves at the same time: hips, then shoulders, then arms, then forearms.
  const [c1, c2] = [cos(2 * PI * (t - s.late)), cos(2 * PI * (t - s.late * 2.2))];
  const heavy = cos(4 * PI * (t - s.sunk - 0.05));
  const [r, l] = [s.arm - s.swing * c1, s.arm + s.swing * c1];
  put(out, {
    px: side * s.sway, py: s.low - s.bounce * cos(4 * PI * (t - s.sunk)),
    bow: s.bow, yaw: s.hips * c, roll: side * s.dip,
    spineBow: s.bow * 0.4 + s.nod * heavy, spineYaw: -(s.hips + s.chest) * 0.5 * c, spineRoll: -side * s.dip * 0.7,
    chestBow: s.bow * 0.2 + s.nod * 0.5 * heavy, chestYaw: -(s.hips + s.chest) * 0.5 * c1, chestRoll: -side * s.dip * 0.4,
    // The eyes stay on the road.
    headBow: -s.bow * 1.35 - s.nod * 1.1 * heavy, headYaw: s.chest * 0.85 * c1, headRoll: side * s.dip * 0.15,
    armR: r, armL: l, outR: s.out + s.swing * 0.06 * c2, outL: s.out - s.swing * 0.06 * c2, twistR: s.elbow * 0.24, twistL: s.elbow * 0.24,
    elbowR: s.elbow - s.flex * c2, elbowL: s.elbow + s.flex * c2,
  }, w);
};

/** Seconds between two beats, at a hundred in a minute. */
export const BEAT = 0.6;

export interface Clip {
  name: string;
  seconds: number;
  loops: boolean;
  /** Moves the body over the ground by itself. */
  rootMotion: false;
  /** A stand-in until there is a recorded one. */
  standIn: boolean;
  /** Adds this pose to `out`. `t` is seconds, or 0 to 1 for strides, leaps, turning round and getting in and out. */
  pose(t: number, out: Pose, weight: number): void;
}
const clip = (name: string, seconds: number, loops: boolean, standIn: boolean, pose: Clip["pose"]): Clip => ({ name, seconds, loops, rootMotion: false, standIn, pose });

export const CLIPS = {
  idle: clip("idle", 8, true, false, (t, out, w) => {
    const breath = sin((t * 2 * PI) / 4);
    // The weight goes from one leg to the other now and then.
    const lean = sin((t * 2 * PI) / 8) * 0.75 + sin((t * 2 * PI) / 4 + 1) * 0.1;
    put(out, {
      px: lean * 0.022, py: -0.014 - abs(lean) * 0.006, roll: lean * 0.035, spineRoll: -lean * 0.03, chestRoll: -lean * 0.012,
      bow: 0.015, chestBow: -0.012 * breath, spineBow: 0.012 + breath * 0.006, headBow: -0.03 + breath * 0.008,
      headYaw: sin((t * 2 * PI) / 8 + 0.8) * 0.13, yaw: lean * 0.03,
      armR: 0.05 + breath * 0.012, armL: 0.03 + breath * 0.012, outR: 0.05 + breath * 0.008, outL: 0.05 + breath * 0.008, elbowR: 0.2, elbowL: 0.24, twistR: 0.12, twistL: 0.12,
    }, w);
  }),
  walk: clip("walk", 0.85, true, false, stride({ arm: 0.03, swing: 0.42, elbow: 0.34, flex: 0.2, out: 0.06, hips: 0.13, chest: 0.13, low: -0.03, bounce: 0.018, sway: 0.026, dip: 0.045, bow: 0.035, sunk: 0.06, late: 0.035, nod: 0.014 })),
  run: clip("run", 0.64, true, false, stride({ arm: 0.06, swing: 0.52, elbow: 1.42, flex: 0.2, out: 0.1, hips: 0.13, chest: 0.16, low: -0.06, bounce: 0.03, sway: 0.012, dip: 0.04, bow: 0.12, sunk: 0.15, late: 0.03, nod: 0.03 })),
  sprint: clip("sprint", 0.55, true, false, stride({ arm: 0.1, swing: 0.78, elbow: 1.52, flex: 0.26, out: 0.11, hips: 0.17, chest: 0.2, low: -0.075, bounce: 0.034, sway: 0.008, dip: 0.045, bow: 0.19, sunk: 0.12, late: 0.025, nod: 0.035 })),
  stop: clip("stop", 0.45, false, false, (_, out, w) =>
    put(out, { py: -0.06, pz: 0.05, bow: -0.1, spineBow: 0.1, chestBow: 0.04, headBow: -0.02, armR: 0.16, armL: 0.16, outR: 0.2, outL: 0.2, elbowR: 0.55, elbowL: 0.55, twistR: 0.1, twistL: 0.1 }, w)),
  /**
   * Round to the left; body.ts turns it over for the right. `t` goes from 0, still going the old
   * way, over 0.5, standing, to 1, off again. The outer leg takes the weight, the hips turn
   * before the shoulders do, and then the arms drive.
   */
  pivot: clip("turn-round", 0.45, false, false, (t, out, w) => {
    const [sunk, push] = [during(0, 0.4, 0.55, 1, t), ramp(0.5, 0.85, t) * (1 - ramp(0.85, 1.25, t) * 0.4)];
    const [hips, late] = [during(0, 0.3, 0.55, 1, t), during(0.12, 0.5, 0.65, 1, t)];
    put(out, {
      px: 0.055 * sunk, py: -0.05 - sunk * 0.11 - push * 0.01, pz: -0.03 * sunk, bow: 0.05 + sunk * 0.13 + push * 0.12, yaw: hips * 0.3, roll: sunk * 0.07,
      spineBow: 0.08 + sunk * 0.08, spineYaw: -hips * 0.26 + late * 0.18, spineRoll: sunk * 0.05, chestYaw: -hips * 0.2 + late * 0.2, headBow: -0.12 - sunk * 0.1, headYaw: late * 0.12, headRoll: -sunk * 0.06,
      armR: 0.2 + sunk * 0.3 - push * 0.75, armL: 0.05 - sunk * 0.3 + push * 0.75, outR: 0.14 + sunk * 0.42, outL: 0.14 + sunk * 0.3, elbowR: 0.8 - sunk * 0.2 + push * 0.45, elbowL: 0.75 + push * 0.6, twistR: 0.2, twistL: 0.2,
    }, w);
  }),
  coil: clip("coil", 0.11, false, false, (_, out, w) =>
    put(out, { py: -0.15, pz: 0.03, bow: 0.3, spineBow: 0.16, chestBow: 0.06, headBow: -0.36, armR: -0.55, armL: -0.5, outR: 0.16, outL: 0.18, elbowR: 0.5, elbowL: 0.55, twistR: 0.1, twistL: 0.1 }, w)),
  /** Straight up from both feet: the arms pull, the legs hang and then fold a little. */
  jump: clip("jump", 0.3, false, false, (t, out, w) => {
    const [up, tuck] = [ramp(0, 0.16, t), ramp(0.08, 0.3, t)];
    put(out, {
      py: 0.03, bow: 0.05 + tuck * 0.05, spineBow: 0.02, chestBow: -0.1 * up + tuck * 0.05, headBow: -0.08, armR: 0.2 + up * 1.15 - tuck * 0.25, armL: 0.15 + up * 1 - tuck * 0.2, outR: 0.2 + tuck * 0.15, outL: 0.24 + tuck * 0.16, elbowR: 0.6 + tuck * 0.25, elbowL: 0.7 + tuck * 0.2,
      xR: 0.095, yR: 0.02 + tuck * 0.16, zR: 0.03 + tuck * 0.03, tipR: 0.85 - tuck * 0.3, xL: -0.095, yL: 0.02 + tuck * 0.12, zL: 0.05 + tuck * 0.09, tipL: 0.9 - tuck * 0.25,
    }, w);
  }),
  fall: clip("fall", 0.6, true, false, (t, out, w) => {
    const reach = ramp(0.02, 0.24, t);
    put(out, {
      py: -0.01, bow: 0.1 + reach * 0.05, spineBow: 0.04 + reach * 0.03, headBow: 0.02, armR: 1.1 - reach * 0.7 + sin(t * 9) * 0.04, armL: 0.95 - reach * 0.65 + cos(t * 9) * 0.04, outR: 0.35 + reach * 0.15, outL: 0.4 + reach * 0.16, elbowR: 0.85 - reach * 0.25, elbowL: 0.9 - reach * 0.25,
      xR: 0.095, yR: 0.18 - reach * 0.17, zR: 0.06 - reach * 0.1, tipR: 0.55 - reach * 0.4, xL: -0.095, yL: 0.14 - reach * 0.13, zL: 0.14 - reach * 0.12, tipL: 0.65 - reach * 0.42,
    }, w);
  }),
  /** From one foot on the run, with the right knee in front. `t` runs through all of the flight, 0 to 1. */
  leap: clip("leap", 0.55, false, false, (t, out, w) => {
    const [drive, open, reach] = [ramp(0, 0.35, t), ramp(0.1, 0.6, t), ramp(0.45, 1, t)];
    // Arms go against the legs, and change over on the way down.
    const swing = drive * (1 - reach * 1.1);
    put(out, {
      py: 0.02 - reach * 0.03, bow: 0.12 - open * 0.04 + reach * 0.06, yaw: 0.12 * drive * (1 - reach), spineBow: 0.05, spineYaw: -0.14 * swing, chestYaw: -0.16 * swing, chestBow: -0.05 * drive + reach * 0.05, headBow: -0.14, headYaw: 0.12 * swing, roll: -0.03 * open,
      armR: -0.15 - swing * 0.5 + reach * 0.4, armL: 0.25 + swing * 0.75 - reach * 0.15, outR: 0.22 + open * 0.2, outL: 0.2 + open * 0.14, elbowR: 1.15 - open * 0.35, elbowL: 1.3 - open * 0.25, twistR: 0.25, twistL: 0.25,
      xR: 0.09, yR: 0.1 + drive * 0.26 - reach * 0.35, zR: -0.06 - open * 0.3 + reach * 0.05, tipR: 0.35 - open * 0.45, xL: -0.09, yL: 0.03 + open * 0.13 + reach * 0.1, zL: 0.22 + open * 0.18 - reach * 0.12, tipL: 0.85 + open * 0.4,
    }, w);
  }),
  land: clip("land", 0.26, false, false, (t, out, w) => {
    const give = ramp(0, 0.07, t) * exp(-max(0, t - 0.07) * 8);
    put(out, { py: -0.03 - give * 0.17, bow: 0.06 + give * 0.22, spineBow: 0.05 + give * 0.12, headBow: -0.05 - give * 0.16, armR: 0.2 + give * 0.15, armL: 0.15 + give * 0.15, outR: 0.12 + give * 0.25, outL: 0.12 + give * 0.25, elbowR: 0.6, elbowL: 0.6 }, w);
  }),

  // ---- With others, standing. The first two come on top of "idle" ----
  /** The right hand up beside the head, three small waves and a nod. */
  greet: clip("greet", GREET, false, false, (t, out, w) => {
    const up = during(0, 0.42, GREET - 0.75, GREET - 0.1, t);
    const wave = sin((t - 0.4) * 2 * PI * 1.9) * during(0.34, 0.6, GREET - 1, GREET - 0.6, t);
    const nod = during(0.5, 0.75, 0.8, 1.15, t);
    put(out, {
      armR: up * 0.98, outR: up * 0.42 + wave * 0.07, twistR: -up * 0.42 - wave * 0.34, elbowR: up * 1.72 + wave * 0.05, armL: up * 0.02, elbowL: up * 0.1,
      px: -0.012 * up, roll: -0.02 * up, spineYaw: up * 0.05, chestYaw: up * 0.05, spineRoll: up * 0.03, chestBow: -up * 0.03, headBow: nod * 0.2 - up * 0.03, headRoll: up * 0.05, headYaw: -up * 0.06,
    }, w);
  }),
  /** Hands that go along with what is said: one, both, then the other. */
  talk: clip("talk", 12, true, false, (t, out, w) => {
    const at = t % 12;
    const [one, both, two] = [during(0.4, 1, 2.9, 3.6, at), during(4.2, 4.8, 6.4, 7.2, at), during(7.9, 8.5, 10.3, 11.2, at)];
    const [beat, slow] = [sin(at * 5.2), sin(at * 2.6 + 0.7)];
    const [r, l] = [one + both * 0.85, two + both * 0.8];
    put(out, {
      armR: r * (0.3 + 0.07 * beat), elbowR: r * (1.12 + 0.17 * beat), outR: r * (0.08 + 0.05 * slow), twistR: r * (0.1 - 0.22 * slow),
      armL: l * (0.26 + 0.06 * beat), elbowL: l * (1.05 + 0.16 * slow), outL: l * (0.07 + 0.05 * beat), twistL: l * (0.08 - 0.2 * beat),
      px: 0.016 * sin((at * 2 * PI) / 12), chestYaw: 0.05 * (one - two), spineYaw: 0.03 * (one - two), spineBow: both * 0.04,
      headBow: 0.035 * (one + two) * beat + both * 0.05, headYaw: 0.06 * (two - one), headRoll: 0.05 * slow * (one + both + two),
    }, w);
  }),
  /** Four bars of easy steps from side to side; the feet are in `danceStep`. Down on every beat. */
  dance: clip("dance", 16 * BEAT, true, false, (t, out, w) => {
    const b = (t / BEAT) % 16;
    const down = cos(2 * PI * b);
    // Over the one foot and over the other, shoulders and head a little behind.
    const [side, late, last] = [sin((PI / 2) * (b - 0.6)), sin((PI / 2) * (b - 0.85)), sin((PI / 2) * (b - 1.1))];
    const half = sin(PI * (b - 0.2));
    // Third bar: arms up. Fourth: hands roll before the chest.
    const [high, roll] = [during(7.6, 8.8, 11, 12, b), during(11.6, 12.4, 15, 15.9, b)];
    const low = 1 - max(high, roll);
    const [rs, rc] = [sin(PI * b), cos(PI * b)];
    put(out, {
      px: side * 0.1, py: -0.05 - 0.022 * down, pz: 0.02, bow: 0.04 + 0.015 * down, yaw: -late * 0.12, roll: side * 0.07,
      spineBow: 0.04 + 0.02 * down, spineYaw: late * 0.16, spineRoll: -side * 0.09, chestYaw: last * 0.14, chestRoll: -late * 0.06, chestBow: 0.02 * down, headBow: -0.02 + 0.05 * down, headYaw: -last * 0.1, headRoll: last * 0.07,
      armR: low * (0.18 + 0.24 * half) + high * (1.25 + 0.12 * half) + roll * (0.62 + 0.16 * rs), armL: low * (0.18 - 0.24 * half) + high * (1.2 - 0.12 * half) + roll * (0.62 - 0.16 * rs),
      outR: 0.17 + high * 0.33 + 0.05 * last, outL: 0.17 + high * 0.33 - 0.05 * last, twistR: 0.18 - high * 0.35 + roll * 0.42, twistL: 0.18 - high * 0.35 + roll * 0.42,
      elbowR: 1.05 + 0.16 * down + high * 0.45 + roll * (0.35 + 0.18 * rc), elbowL: 1.05 + 0.16 * down + high * 0.45 + roll * (0.35 - 0.18 * rc),
    }, w);
  }),
} satisfies Record<string, Clip>;
export type ClipName = keyof typeof CLIPS;

/** Where a foot belongs while dancing, in metres to the right of the middle: out, together, out the other way, together. */
export function danceStep(t: number, side: 1 | -1) {
  const beat = (t / BEAT) % 4;
  if (side > 0) return beat < 3 ? 0.22 : -0.06;
  return beat >= 1 && beat < 2 ? 0.06 : -0.22;
}

/** The same pose with left and right changed over. */
const PAIRS: [number, number][] = [[C.armR, C.armL], [C.outR, C.outL], [C.twistR, C.twistL], [C.elbowR, C.elbowL], [C.yR, C.yL], [C.zR, C.zL], [C.tipR, C.tipL]];
export function mirror(pose: Pose) {
  for (const [r, l] of PAIRS) [pose[r], pose[l]] = [pose[l]!, pose[r]!];
  for (const k of [C.px, C.yaw, C.roll, C.spineYaw, C.spineRoll, C.chestYaw, C.chestRoll, C.headYaw, C.headRoll]) pose[k] = -pose[k]!;
}
