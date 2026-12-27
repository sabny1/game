// How somebody feels shows in how they move. The clips in clips.ts are for a fresh person with
// empty hands on a dry street; here stamina, tiredness, pain, dizziness, what is carried, the
// ground and the weather bend those poses and strides. Everything comes and goes on springs, so
// nothing ever snaps. Plain maths, written by hand like the clips.
import { C, type Pose } from "./clips.ts";
import type { Feel } from "./feel.ts";
import { follow, type Spring, spring, TUNE } from "./tuning.ts";

export interface Mood {
  /** Out of breath, tired, in pain, unsteady: each from 0 to 1. */
  spent: Spring; tired: Spring; hurt: Spring; dizzy: Spring;
  bag: Spring; box: Spring;
  /** Careful steps, and how much of that is for soft ground. */
  care: Spring; soft: Spring;
  up: Spring; down: Spring;
  /** Head down for the rain, and against the wind. */
  duck: Spring; wind: Spring;
  /** Hands on the knees to catch some breath. */
  bent: Spring; winded: boolean;
  /** 0 in a vehicle, on a chair and in front of the mirror: there the clips are left alone. */
  afoot: Spring;
  /** Breaths taken, and seconds lived. */
  breath: number; time: number;
  /** Seconds since a foot slipped, and which one. */
  slipped: number; slipSide: 1 | -1;
}
export const createMood = (): Mood => ({
  spent: spring(), tired: spring(), hurt: spring(), dizzy: spring(), bag: spring(), box: spring(), care: spring(), soft: spring(), up: spring(), down: spring(), duck: spring(), wind: spring(),
  bent: spring(), winded: false, afoot: spring(1), breath: 0, time: 0, slipped: 99, slipSide: 1,
});

/** The side that hurts and the side that carries a bag: 1 is the right one. */
export const SORE = 1;
export const BAG = -1;
/** Where the wind blows to. Rain and trees go the same way. */
export const WIND = { x: 1, z: 0 } as const;

const { sin, cos, PI, max, min, floor, abs } = Math;
const clamp = (v: number, a: number, b: number) => max(a, min(b, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ramp = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Wanders between -1 and 1 without ever quite repeating, and always the same way. */
export const wobble = (x: number) => 0.6 * sin(x) + 0.28 * sin(2.31 * x + 1.7) + 0.12 * sin(4.17 * x + 0.6);
/** Between -1 and 1, another one for each step, and always the same for the same step. */
export const chance = (step: number, k: number) => {
  const v = sin(step * 12.9898 + k * 78.233) * 43758.5453;
  return (v - floor(v)) * 2 - 1;
};

/** Moves on by `dt`. `free` is false where somebody is told how to sit or stand, and `social` is true while they greet, talk or dance. */
export function stepMood(m: Mood, feel: Feel, speed: number, wants: boolean, free: boolean, social: boolean, dt: number) {
  m.time += dt;
  m.slipped += dt;
  const { surface, wet, slope } = feel;
  follow(m.afoot, free ? 1 : 0, 0.18, dt);
  const breathless = 1 - ramp(0.05, 0.65, feel.stamina);
  follow(m.spent, breathless, 0.8, dt);
  follow(m.tired, clamp(feel.tired, 0, 1), 0.8, dt);
  follow(m.hurt, clamp(feel.hurt, 0, 1), 0.5, dt);
  follow(m.dizzy, clamp(feel.dizzy, 0, 1), 0.8, dt);
  follow(m.bag, feel.carrying === "bag" ? 1 : 0, 0.3, dt);
  follow(m.box, feel.carrying === "box" ? 1 : 0, 0.3, dt);
  const soft = surface === "mud" ? 1 : surface === "grass" ? 0.45 : 0;
  follow(m.soft, soft, 0.5, dt);
  follow(m.care, max(soft, ramp(0.1, 0.8, wet) * 0.8), 0.5, dt);
  follow(m.up, clamp(slope, 0, 0.8), 0.35, dt);
  follow(m.down, clamp(-slope, 0, 0.8), 0.35, dt);
  follow(m.duck, ramp(0.45, 0.9, feel.rain), 0.9, dt);
  follow(m.wind, ramp(0.35, 1, feel.wind), 0.9, dt);
  // Once down there, they stay until there is some breath again.
  if (feel.stamina < 0.16) m.winded = true;
  else if (feel.stamina > 0.42) m.winded = false;
  const rest = m.winded && free && !wants && !social && speed < 0.12 && feel.carrying !== "box";
  // The back comes up by degrees while the breath returns.
  follow(m.bent, rest ? 1 - 0.45 * ramp(0.18, 0.42, feel.stamina) : 0, rest ? 0.65 : 0.22, dt);
  m.breath += dt * (0.25 + 0.5 * m.spent.at + 0.1 * ramp(1, 5, speed));
}

/** Length of a stride next to that of a fresh person. */
export const shortOf = (m: Mood) =>
  max(0.55, (1 - TUNE.shortSpent * m.spent.at) * (1 - TUNE.shortTired * m.tired.at) * (1 - TUNE.shortBox * m.box.at) * (1 - TUNE.shortCare * m.care.at) * (1 - TUNE.shortClimb * m.up.at) * (1 - TUNE.shortClimb * 0.7 * m.down.at) * (1 - 0.12 * m.hurt.at));
/** Part of a stride that a foot is on the ground: the sore one briefly, the other one longer. */
export const downFor = (m: Mood, side: 1 | -1, down: number) => (side === SORE ? down * (1 - TUNE.limp * m.hurt.at) : min(0.85, down * (1 + TUNE.limp * 0.4 * m.hurt.at)));
/** How far the left foot is ahead of the right one in the stride: half of it, unless one limps. */
export const halfOf = (m: Mood) => 0.5 + 0.07 * m.hurt.at * SORE;
/** Feet roll less from heel to toe where it is slippery. */
export const flatOf = (m: Mood) => 1 - 0.55 * m.care.at - 0.3 * m.box.at * (1 - m.care.at);
/** How high feet come up: out of mud higher, tired lower. */
export const liftOf = (m: Mood) => (1 + 0.45 * m.soft.at + 0.5 * m.up.at) * (1 - 0.3 * m.tired.at) * (1 - 0.15 * m.spent.at);

/** Does the foot that comes down at this step slip? Rare, always the same for the same steps, and only when running fast over water or mud. */
export function slips(m: Mood, feel: Feel, speed: number, step: number) {
  if (speed < (TUNE.run + TUNE.sprint) / 2 || m.slipped < 5 || !(feel.wet > 0.5 || feel.surface === "mud")) return false;
  return (chance(step, 5) + 1) / 2 < 1 / TUNE.slipOnce;
}
/** 0 to 1 and back within the time it takes to catch oneself. */
export const caught = (m: Mood) => ramp(0, 0.1, m.slipped) * (1 - ramp(0.16, 0.65, m.slipped));

const add = (out: Pose, k: number, v: number) => void (out[k] = out[k]! + v);
const pull = (out: Pose, k: number, to: number, w: number) => void (out[k] = out[k]! + (to - out[k]!) * w);

/** Bends the pose of the clips. `clock` is that of the steps, `yaw` where the body points. */
export function bendPose(m: Mood, out: Pose, clock: number, speed: number, yaw: number) {
  const on = m.afoot.at;
  if (on < 1e-3) return;
  const go = ramp(0.05, TUNE.walk * 0.75, speed);
  const [spent, tired, hurt, dizzy, bag, box, care, duck, bent] = [m.spent.at * on, m.tired.at * on, m.hurt.at * on, m.dizzy.at * on, m.bag.at * on, m.box.at * on, m.care.at * on, m.duck.at * on, m.bent.at * on];
  const [up, down] = [m.up.at * on, m.down.at * on];
  const turn = 2 * PI * clock;

  // Arms swing less, round the same middle.
  const swing = 0.5 * (1 - (1 - 0.42 * spent) * (1 - 0.3 * tired) * (1 - 0.3 * hurt) * (1 - 0.15 * care) * (1 - 0.3 * duck));
  const [r, l] = [out[C.armR]!, out[C.armL]!];
  out[C.armR] = r + (l - r) * swing;
  out[C.armL] = l + (r - l) * swing;

  // Out of breath: the chest works, shoulders and head sink, each step is heavy.
  const breath = sin(2 * PI * m.breath);
  const deep = 0.055 * spent + 0.06 * bent;
  add(out, C.chestBow, 0.1 * spent - deep * breath);
  add(out, C.spineBow, 0.05 * spent + deep * 0.3 * breath);
  add(out, C.headBow, 0.1 * spent + deep * 0.55 * breath);
  add(out, C.outR, 0.03 * spent + 0.035 * spent * breath);
  add(out, C.outL, 0.03 * spent + 0.035 * spent * breath);
  add(out, C.py, -0.022 * spent * go - 0.013 * spent * go * cos(2 * turn - 1.2) + 0.004 * spent * breath);

  // Tired: a round back and arms that just hang.
  add(out, C.spineBow, 0.09 * tired);
  add(out, C.chestBow, 0.1 * tired);
  add(out, C.headBow, 0.03 * tired);
  add(out, C.py, -0.016 * tired);
  add(out, C.pz, -0.012 * tired);
  add(out, C.armR, 0.07 * tired);
  add(out, C.armL, 0.07 * tired);

  // In pain: down on the sore leg and over it, then quickly off again. Standing, the other leg does the work.
  const load = max(0, sin(turn + 0.25) * SORE) * go;
  add(out, C.py, -hurt * (0.012 + 0.04 * load));
  add(out, C.spineRoll, -SORE * hurt * (0.1 * load - 0.035 * (1 - go)));
  add(out, C.chestRoll, -SORE * hurt * 0.04 * load);
  add(out, C.headRoll, SORE * hurt * 0.06 * load);
  add(out, C.roll, -SORE * hurt * 0.045 * (1 - go));
  add(out, C.px, SORE * hurt * (0.014 * load - 0.03 * (1 - go)));
  add(out, C.bow, 0.05 * hurt);
  add(out, C.headBow, 0.03 * hurt);

  // Unsteady: the trunk goes round in slow circles, the head a little later.
  const [s1, s2, s3] = [wobble(m.time * 1.15), wobble(m.time * 0.95 + 7), wobble(m.time * 1.15 - 0.5)];
  add(out, C.px, 0.045 * dizzy * s1);
  add(out, C.pz, 0.03 * dizzy * s2);
  add(out, C.spineRoll, -0.1 * dizzy * s1);
  add(out, C.chestRoll, -0.05 * dizzy * s3);
  add(out, C.headRoll, -0.1 * dizzy * s3);
  add(out, C.bow, 0.045 * dizzy * s2);
  add(out, C.spineBow, 0.04 * dizzy * (1 - s2));
  add(out, C.headBow, 0.08 * dizzy);
  add(out, C.outR, 0.13 * dizzy);
  add(out, C.outL, 0.15 * dizzy);

  // Careful on wet, muddy and grassy ground: eyes down, knees soft, arms ready at speed.
  const quick = ramp(TUNE.walk, TUNE.sprint * 0.9, speed);
  add(out, C.headBow, 0.07 * care * go);
  add(out, C.py, -0.016 * care * go);
  add(out, C.outR, care * go * (0.05 + 0.17 * quick));
  add(out, C.outL, care * go * (0.05 + 0.17 * quick));

  // Into the hill, and down it with bent knees and the weight behind.
  add(out, C.bow, 0.3 * up - 0.13 * down);
  add(out, C.spineBow, 0.12 * up + 0.05 * down);
  add(out, C.headBow, -0.28 * up + 0.16 * down);
  add(out, C.py, -0.02 * up - 0.085 * down);
  add(out, C.pz, 0.03 * down);
  add(out, C.outR, 0.12 * down);
  add(out, C.outL, 0.12 * down);

  // Rain on the head, and a wind to lean against.
  const wet = duck * (0.4 + 0.6 * go);
  add(out, C.headBow, 0.17 * wet);
  add(out, C.chestBow, 0.07 * wet);
  add(out, C.spineBow, 0.04 * wet);
  add(out, C.elbowR, 0.22 * wet);
  add(out, C.elbowL, 0.22 * wet);
  const lean = 0.075 * m.wind.at * on * (0.5 + 0.5 * go) * (1 + 0.25 * wobble(m.time * 1.7));
  // The wind seen from the body: from the front, and from the left.
  add(out, C.bow, lean * (WIND.x * sin(yaw) + WIND.z * cos(yaw)));
  add(out, C.roll, lean * (WIND.x * cos(yaw) - WIND.z * sin(yaw)));

  // Hands on the knees: hips back and down, and a long back. The hands get there in body.ts.
  add(out, C.py, -0.1 * bent);
  add(out, C.pz, 0.12 * bent);
  add(out, C.bow, 0.62 * bent);
  add(out, C.spineBow, 0.24 * bent);
  add(out, C.chestBow, 0.08 * bent);
  add(out, C.headBow, -0.3 * bent);

  // A foot slipped: down, back a little, and both arms out.
  if (m.slipped < 0.7) {
    const k = caught(m) * on;
    add(out, C.py, -0.055 * k);
    add(out, C.bow, -0.09 * k);
    add(out, C.spineBow, 0.12 * k);
    add(out, C.spineRoll, m.slipSide * 0.1 * k);
    add(out, C.headBow, 0.05 * k);
    add(out, C.outR, (m.slipSide > 0 ? 0.3 : 0.55) * k);
    add(out, C.outL, (m.slipSide > 0 ? 0.55 : 0.3) * k);
    add(out, C.elbowR, -0.35 * k);
    add(out, C.elbowL, -0.35 * k);
  }

  // A bag on one side: that arm hardly swings, and the back tips away from the weight.
  if (bag > 1e-3) {
    const right = BAG > 0;
    pull(out, right ? C.armR : C.armL, -0.1 + 0.05 * cos(turn) * go, bag);
    pull(out, right ? C.outR : C.outL, 0.17, bag);
    pull(out, right ? C.twistR : C.twistL, 0.1, bag);
    pull(out, right ? C.elbowR : C.elbowL, 0.46, bag);
    add(out, C.spineRoll, BAG * 0.05 * bag);
    add(out, C.headRoll, -BAG * 0.03 * bag);
    add(out, C.px, -BAG * 0.012 * bag);
  }
  // A box before the belly: the back leans away from it, and nothing twists much.
  if (box > 1e-3) {
    add(out, C.bow, -0.06 * box);
    add(out, C.spineBow, -0.06 * box);
    add(out, C.headBow, 0.1 * box);
    add(out, C.pz, -0.02 * box);
    add(out, C.py, -0.012 * box);
    pull(out, C.yaw, 0, 0.45 * box);
    pull(out, C.spineYaw, 0, 0.7 * box);
    pull(out, C.chestYaw, 0, 0.7 * box);
    pull(out, C.armR, 0.32, box);
    pull(out, C.armL, 0.32, box);
    pull(out, C.outR, 0.08, box);
    pull(out, C.outL, 0.08, box);
    pull(out, C.elbowR, 1.2, box);
    pull(out, C.elbowL, 1.2, box);
  }
  // Whatever adds up, nobody folds in two, and elbows only bend one way.
  out[C.headBow] = clamp(out[C.headBow]!, -0.75, 0.6);
  out[C.elbowR] = max(0, out[C.elbowR]!);
  out[C.elbowL] = max(0, out[C.elbowL]!);
}

/** How firmly the hand on this side is on the knee, and on the ribs. */
export const onKnee = (m: Mood, side: 1 | -1) => ramp(0.2, 0.75, m.bent.at) * m.afoot.at * (side === BAG ? 1 - m.bag.at : 1);
export const onRibs = (m: Mood, side: 1 | -1) => (side === SORE ? ramp(0.45, 0.8, m.hurt.at) * m.afoot.at * 0.96 : 0);
/** For who carries: 1 with the thing in hand. */
export const holds = (m: Mood) => m.box.at * m.afoot.at;
export const closes = (m: Mood, side: 1 | -1) => mix(0.12, 0.85, side === BAG ? min(1, abs(m.bag.at)) : 0);
