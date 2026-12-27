// The player's skeleton: blends the clips, puts the feet on the ground and keeps them there.
// Plain maths on top of three's vectors, so that tests can measure the feet without a browser.
import { barOf } from "./hand.ts";
import { Matrix4, Quaternion, Vector3 } from "three";
import { C, CHANNELS, type ClipName, CLIPS, createPose, danceStep, mirror, type Pose } from "./clips.ts";
import { type Feel, feel as mine } from "./feel.ts";
import { BAG, bendPose, chance, closes, createMood, downFor, flatOf, halfOf, holds, liftOf, type Mood, onKnee, onRibs, shortOf, slips, stepMood, wobble } from "./mood.ts";
import type { State } from "./motion.ts";
import type { Stage } from "./stage.ts";
import { follow, spring, TUNE } from "./tuning.ts";

export const BONES = ["hips", "spine", "chest", "head", "upperArmR", "foreArmR", "upperArmL", "foreArmL", "thighR", "shinR", "footR", "toesR", "thighL", "shinL", "footL", "toesL"] as const;
const B = Object.fromEntries(BONES.map((name, i) => [name, i])) as Record<(typeof BONES)[number], number>;
/** Where each joint sits in the model at rest: to the right, up, and back. */
const [HIP, KNEE, ANKLE] = [0.92, 0.5, 0.085];
const APART = 0.096;
/** From the ankle to the ball of the foot and to the heel. */
const [BALL, HEEL] = [0.115, 0.065];
export const REST: readonly (readonly [number, number, number])[] = [
  [0, 0.95, 0], [0, 1.05, 0.01], [0, 1.2, 0.02], [0, 1.46, 0.02],
  [0.165, 1.372, 0.018], [0.215, 1.1, 0.04], [-0.165, 1.372, 0.018], [-0.215, 1.1, 0.04],
  [APART, HIP, 0], [APART, KNEE, 0], [APART, ANKLE, 0], [APART, 0, -BALL],
  [-APART, HIP, 0], [-APART, KNEE, 0], [-APART, ANKLE, 0], [-APART, 0, -BALL],
];
/** The hands of the player, beyond the bones that every figure has: wrist, knuckles, and the middle of the fingers. */
export const HANDS = ["palmR", "fingersR", "tipsR", "palmL", "fingersL", "tipsL"] as const;
export const HANDS_REST: readonly (readonly [number, number, number])[] = [
  [0.247, 0.885, -0.012], [0.241, 0.795, -0.028], [0.23, 0.75, -0.03],
  [-0.247, 0.885, -0.012], [-0.241, 0.795, -0.028], [-0.23, 0.75, -0.03],
];
const THIGH = HIP - KNEE;
const SHIN = KNEE - ANKLE;
/** A knee is never quite straight: close to that, a small step would make it snap. */
const LONGEST = (THIGH + SHIN) * 0.988;

export interface Foot {
  /** 1 is the right one. */
  side: 1 | -1;
  down: boolean;
  /** The ground right under the ankle of a flat foot, and which way it points. */
  x: number; z: number; ground: number; yaw: number;
  /** Heel up is positive. */
  tip: number;
  /** Metres off the ground. */
  high: number;
  /** Through the air: from where, how far along, and how far along it began. */
  fromX: number; fromZ: number; fromGround: number; fromYaw: number; fromTip: number;
  u: number;
  /** Cycle time at which it left the ground. */
  left: number;
  /** Has been in the early part of its time on the ground, so it may leave again. */
  armed: boolean;
  held: number;
  /** Could not reach any further without sliding. */
  spent: boolean;
  /** No step is quite like the one before: metres to the right of its line, and how much further it reaches. */
  aside: number; more: number;
  /** How far the toes are bent up. */
  curl: number;
  /** Seconds since it slipped, and which way. */
  slide: number; slideX: number; slideZ: number;
}
const createFoot = (side: 1 | -1): Foot => ({ side, down: true, x: 0, z: 0, ground: 0, yaw: 0, tip: 0, high: 0, fromX: 0, fromZ: 0, fromGround: 0, fromYaw: 0, fromTip: 0, u: 0, left: 0.6, armed: true, held: 0, spent: false, aside: 0, more: 1, curl: 0, slide: 99, slideX: 0, slideZ: 0 });

/**
 * Something to hold on to, seen from the feet of the body: right, up and back. The thumb
 * points along `t`. `hold` goes from 0, the arm does what the clip says, to 1, the hand is there.
 */
export interface Grip {
  x: number; y: number; z: number;
  tx: number; ty: number; tz: number;
  hold: number;
  /** How far the fingers close, 0 to 1. */
  close: number;
  /** How far the middle of what is held lies from the middle of the palm, and from the wrist. Without it a closed hand holds a bar, and an open one lies flat on the place. */
  out?: number;
  down?: number;
}

/** A grip that comes and goes without a jump: `hold` follows late, and a leap from one place to another melts away. */
interface Holding { grip: Grip; hold: ReturnType<typeof spring>; x: number; y: number; z: number }
const createHolding = (): Holding => ({ grip: { x: 0, y: 1, z: -0.3, tx: 0, ty: 1, tz: 0, hold: 0, close: 0 }, hold: spring(), x: 0, y: 0, z: 0 });

export interface Body {
  /** Where it stands, and which way it faces. */
  root: { x: number; y: number; z: number; yaw: number };
  feet: [Foot, Foot];
  /** Runs from 0 to 1 over a left and a right step. */
  clock: number;
  /** Of every bone, inside the model. */
  places: Vector3[];
  turns: Quaternion[];
  /** Of the hands, in the order of HANDS. */
  handPlaces: Vector3[];
  handTurns: Quaternion[];
  /** How far the fingers of each hand close. */
  closes: [number, number];
  pose: Pose;
  /** Steps taken, for the sound of them. */
  steps: number;
  /** How hard the last landing was, 0 to 1. */
  bump: number;
  /** How condition, load, ground and weather show at this moment. */
  mood: Mood;
  /** Where to draw what is carried, inside the model: the middle of the box, or the handle of the bag. `much` goes from 0 to 1 as it is picked up. */
  load: { place: Vector3; turn: Quaternion; much: number };
  own: {
    fresh: boolean;
    /** 1 on the move, 0 at rest, and the speed the feet are lifted for: both without leaps. */
    stride: number; pace: number;
    time: number; state: State; since: number;
    target: Pose; off: Pose; offSpeed: Pose; speed: Pose;
    floor: ReturnType<typeof spring>; turn: ReturnType<typeof spring>; gain: ReturnType<typeof spring>; bend: ReturnType<typeof spring>;
    vx: number; vz: number; x: number; z: number; airborne: boolean; sunk: number;
    footOff: Float64Array;
    /** Which foot goes ahead in a leap, how fast it began, and what is left of where the feet were in the air. */
    lead: 1 | -1; leap: number; airTime: number; hang: [number, number]; tipped: [number, number];
    /** Where the eyes go before the body turns there. */
    look: ReturnType<typeof spring>;
    /** Was told where to be in the last step, and how far it is still turned from that. */
    staged: boolean; stray: number;
    /** Strides taken, seconds since setting off, and with which foot. */
    far: number; start: number; first: 1 | -1;
    /** The most speed of the last moments, and what of it is left to swing out after a stop. */
    fastest: number; halt: number;
    /** Turning right round: how fast it began, to its left, 1, or its right, -1, and how far along. */
    from: number; way: 1 | -1; round: ReturnType<typeof spring>; extra: Pose;
    /** What each hand was told to hold, right and left, and the bending for it: how much, how low, and to which side. */
    hands: [Holding, Holding]; reach: ReturnType<typeof spring>; low: ReturnType<typeof spring>; beside: ReturnType<typeof spring>;
    /** How upper arm, forearm and palm were turned a frame ago, right and then left. */
    arms: Quaternion[];
  };
}
export const createBody = (): Body => ({
  root: { x: 0, y: 0, z: 0, yaw: 0 },
  feet: [createFoot(1), createFoot(-1)],
  clock: 0,
  places: REST.map(([x, y, z]) => new Vector3(x, y, z)),
  turns: REST.map(() => new Quaternion()),
  handPlaces: HANDS_REST.map(([x, y, z]) => new Vector3(x, y, z)),
  handTurns: HANDS_REST.map(() => new Quaternion()),
  closes: [0.1, 0.1],
  pose: createPose(),
  steps: 0,
  bump: 0,
  mood: createMood(),
  load: { place: new Vector3(0, 1, -0.3), turn: new Quaternion(), much: 0 },
  own: {
    fresh: true, stride: 0, pace: 0, time: 0, state: "idle", since: 0,
    target: createPose(), off: createPose(), offSpeed: createPose(), speed: createPose(),
    floor: spring(), turn: spring(), gain: spring(), bend: spring(), vx: 0, vz: 0, x: 0, z: 0, airborne: false, sunk: 0,
    footOff: new Float64Array(10), lead: 1, leap: 0, airTime: 0, hang: [0, 0], tipped: [0, 0], look: spring(), staged: false, stray: 0,
    far: 0, start: 9, first: 1, fastest: 0, halt: 0, from: 4, way: 1, round: spring(), extra: createPose(),
    hands: [createHolding(), createHolding()], reach: spring(), low: spring(0.95), beside: spring(), arms: Array.from({ length: 6 }, () => new Quaternion()),
  },
});

export interface Wish {
  x: number; z: number; vx: number; vz: number;
  /** Metres above the ground in a jump. */
  lift: number;
  rise: number;
  /** Which way to face. */
  facing: number;
  state: State;
  /** Seconds in that state. */
  since: number;
  wants: boolean;
  /** Sitting in or on something, or on the way there. It tells hips, hands and feet where to be. */
  stage?: Stage | null;
  /** The way there is over: the body goes exactly where the seat goes, at this height. */
  seated?: number | null;
  /** How much taller and broader than the model. */
  tall: number;
  broad: number;
  /** Turn with the wish at once, for the mirror in the shop. */
  steady?: boolean;
  /** Their condition, load, ground and weather. The player's own when left out. */
  feel?: Feel;
  /** What the right and the left hand hold: metres from `x`, `z` and the ground there, to the right, up and back of the way the body faces. It comes and goes by itself without a jump. */
  holds?: [Grip | null, Grip | null];
  /** Bends spine and knees, 0 to 1, so that a hand gets to something further off, and the height in metres of what it is after. */
  reach?: number;
  reachLow?: number;
}

const { sin, cos, min, max, abs, hypot, sqrt, acos, PI, exp, sign } = Math;
const clamp = (v: number, a: number, b: number) => max(a, min(b, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const wrap = (a: number) => Math.atan2(sin(a), cos(a));
const ramp = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const part = (x: number) => x - Math.floor(x);

/** A value that is known at a walk, a run and a sprint. */
const bySpeed = (speed: number, a: number, b: number, c: number) =>
  speed < TUNE.run ? mix(a, b, clamp((speed - TUNE.walk) / (TUNE.run - TUNE.walk), 0, 1)) : mix(b, c, clamp((speed - TUNE.run) / (TUNE.sprint - TUNE.run), 0, 1));
const downOf = (speed: number) => bySpeed(speed, TUNE.downWalk, TUNE.downRun, TUNE.downSprint);
/** Cycles per second: the clip runs as fast as the ground goes by. `short` is what is left of a fresh stride. */
const rateOf = (speed: number, state: State, short: number) => max(state === "pivot" ? 1.7 : state === "stop" ? 1.5 : TUNE.slowest, speed / short / bySpeed(speed, TUNE.cycleWalk, TUNE.cycleRun, TUNE.cycleSprint));

/** From what one sits in to the body in it: to its right, and back. */
const inBody = ({ x, z, yaw }: Stage, px: number, pz: number): [number, number] => [(px - x) * cos(yaw) - (pz - z) * sin(yaw), (px - x) * sin(yaw) + (pz - z) * cos(yaw)];
/** The pose that the clips ask for right now. */
function wanted(body: Body, w: Wish, speed: number, out: Pose) {
  out.fill(0);
  const { own, clock } = body;
  const add = (name: ClipName, t: number, weight: number) => weight > 1e-4 && CLIPS[name].pose(t, out, weight);
  if (w.stage) {
    const { hip, bow, spine, head } = w.stage;
    const set: [number, number][] = [[C.py, hip / w.tall - REST[0]![1]], [C.bow, bow], [C.spineBow, spine], [C.headBow, head], [C.elbowR, 0.35], [C.elbowL, 0.35], [C.outR, 0.08], [C.outL, 0.08], [C.armR, 0.1], [C.armL, 0.1]];
    for (const [k, v] of set) out[k] = v;
    return;
  }
  if (w.state === "jump" || w.state === "fall") {
    add("leap", clamp(own.airTime / (TUNE.jump / TUNE.gravity + TUNE.jump / sqrt(TUNE.gravity * TUNE.gravityDown)), 0, 1), own.leap);
    if (own.lead < 0) mirror(out);
    return void add(w.state, w.since, 1 - own.leap);
  }
  // Standing, walking, running and sprinting by the real speed, on one clock.
  const moving = ramp(0.05, TUNE.walk * 0.75, speed);
  const running = ramp(TUNE.walk * 1.15, TUNE.run * 0.95, speed);
  const sprinting = ramp(TUNE.run * 1.05, TUNE.sprint * 0.97, speed);
  const over = w.state === "land" ? (0.95 - 0.5 * ramp(1.2, 4, speed)) * (1 - ramp(TUNE.land * 0.35, TUNE.land, w.since)) : w.state === "coil" ? (1 - 0.5 * ramp(1, 4, speed)) * ramp(0, 0.09, w.since) : w.state === "stop" ? ramp(1.8, 4.5, speed) * 0.85 : w.state === "pivot" ? 0.85 : 0;
  const rest = 1 - over;
  if (w.state === "dance") return void add("dance", w.since, 1);
  if (w.state === "greet" || w.state === "talk") add(w.state, w.since, 1);
  add("idle", own.time, rest * (1 - moving));
  add("walk", clock, rest * moving * (1 - running));
  add("run", clock, rest * moving * running * (1 - sprinting));
  add("sprint", clock, rest * moving * running * sprinting);
  if (w.state === "pivot") {
    own.extra.fill(0);
    CLIPS.pivot.pose(own.round.at, own.extra, over);
    if (own.way < 0) mirror(own.extra);
    for (let k = 0; k < CHANNELS; k++) out[k] = out[k]! + own.extra[k]!;
  } else if (over) add(w.state === "land" || w.state === "coil" ? w.state : "stop", w.since, over);
  if (moving) {
    // One stride swings a little further than the next.
    const more = 0.5 * TUNE.vary * 2.5 * wobble(own.far * 1.1 + 3) * moving;
    const [r, l] = [out[C.armR]!, out[C.armL]!];
    out[C.armR] = r + (r - l) * more;
    out[C.armL] = l + (l - r) * more;
    out[C.headYaw] = out[C.headYaw]! + 0.05 * wobble(own.far * 0.43) * moving * (1 - sprinting);
  }
  if (own.start < SET_OFF && w.state !== "pivot") {
    // Setting off: the weight falls forward over the foot that stays, and the arms pull.
    const k = sin((PI * own.start) / SET_OFF) * own.first;
    out[C.px] = out[C.px]! - 0.022 * k;
    out[C.py] = out[C.py]! - 0.02 * abs(k);
    out[C.bow] = out[C.bow]! + 0.05 * abs(k);
    out[C.armR] = out[C.armR]! - 0.2 * k;
    out[C.armL] = out[C.armL]! + 0.2 * k;
  }
  if (w.state === "idle" && own.halt > 0.01 && w.since < 1.4) {
    // Having stopped, the upper body still goes on a little and comes back.
    const k = own.halt * exp(-4.2 * w.since) * sin(6.8 * w.since);
    out[C.bow] = out[C.bow]! + 0.13 * k;
    out[C.spineBow] = out[C.spineBow]! + 0.06 * k;
    out[C.headBow] = out[C.headBow]! - 0.09 * k;
    out[C.py] = out[C.py]! - 0.03 * k;
    out[C.armR] = out[C.armR]! + 0.16 * k;
    out[C.armL] = out[C.armL]! + 0.16 * k;
  }
}
/** Seconds in which the body gets going. */
const SET_OFF = 0.45;

/** How a foot rolls while it is down: heel first, then flat, then up on the toes. `q` goes from 0 to 1. With `roll` below 1 it stays flatter. */
function tipDown(q: number, speed: number, roll: number) {
  const strike = bySpeed(speed, 0.3, 0.06, -0.04) * ramp(0.1, 0.9, speed);
  const push = bySpeed(speed, 0.72, 0.85, 1);
  const from = bySpeed(speed, 0.52, 0.42, 0.36);
  return roll * (-strike * (1 - ramp(0, 0.2, q)) + push * ramp(0.1, 1.2, speed) * ramp(from, 1.08, q));
}
/** And through the air: heel up behind, toes up in front. */
function tipUp(u: number, speed: number, from: number, roll: number) {
  const strike = bySpeed(speed, 0.3, 0.06, -0.04) * ramp(0.1, 0.9, speed);
  const kick = bySpeed(speed, 0.55, 1.35, 1.7) * ramp(0.2, 1.4, speed) * (0.5 + 0.5 * roll);
  const up = mix(from, kick, ramp(0, 0.38, u));
  return mix(up, -strike * roll, ramp(0.3, 0.92, u));
}
const heightUp = (u: number, speed: number) => {
  const high = bySpeed(speed, 0.055, 0.2, 0.3) * ramp(0, 1, speed) + 0.035;
  return high * sin(PI * u ** 0.85) ** 1.3;
};

/** A small step under someone who stands, a full one for whoever goes on. */
const highUp = (own: Body["own"], u: number, more: number) => mix(0.05 * sin(PI * u), heightUp(u, own.pace) * more, own.stride);

const [v1, v2, v3, v4, v5, v6, v7] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [q1, q2] = [new Quaternion(), new Quaternion()];
const [X, Y, Z] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
/** Turned, then bowed, then tipped. */
const bent = (out: Quaternion, bow: number, yaw: number, roll: number) =>
  out.setFromAxisAngle(Y, yaw).multiply(q1.setFromAxisAngle(X, -bow)).multiply(q1.setFromAxisAngle(Z, roll));
/** A bone whose length runs along -y at rest, pointing along `along`, with its joint across `right`. */
function aim(out: Quaternion, along: Vector3, right: Vector3) {
  const y = v4.copy(along).multiplyScalar(-1);
  const z = v5.crossVectors(right, y).normalize();
  const x = v3.crossVectors(y, z);
  const [m00, m10, m20, m01, m11, m21, m02, m12, m22] = [x.x, x.y, x.z, y.x, y.y, y.z, z.x, z.y, z.z];
  const trace = m00 + m11 + m22;
  if (trace > 0) {
    const s = 0.5 / sqrt(trace + 1);
    out.set((m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s);
  } else if (m00 > m11 && m00 > m22) {
    const s = 2 * sqrt(1 + m00 - m11 - m22);
    out.set(0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s);
  } else if (m11 > m22) {
    const s = 2 * sqrt(1 + m11 - m00 - m22);
    out.set((m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s);
  } else {
    const s = 2 * sqrt(1 + m22 - m00 - m11);
    out.set((m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s);
  }
  return out;
}

/** The shortest a leg gets in the air, from hip to ankle. */
const FOLDED = 0.4;

/** The ankle of a foot that is tipped over its ball or its heel: how far ahead of the flat one, and how high. */
const joint = { fore: 0, up: 0 };
function ankle(tip: number, high: number, tall: number, broad: number) {
  const a = ANKLE * tall;
  if (tip >= 0) {
    const b = BALL * broad;
    joint.fore = b - (b * cos(tip) - a * sin(tip));
    joint.up = b * sin(tip) + a * cos(tip) + high;
  } else {
    const h = HEEL * broad;
    joint.fore = -h + (h * cos(tip) + a * sin(tip));
    joint.up = -h * sin(tip) + a * cos(tip) + high;
  }
}
/** Of each leg: the hip and the ankle inside the model. */
const createLeg = () => ({ h0: 0, h1: 0, h2: 0, x: 0, y: 0, z: 0 });
const LEGS = [createLeg(), createLeg()] as const;
/** Puts the ankle of a foot with this tip into its leg. */
function reachFoot(leg: ReturnType<typeof createLeg>, foot: Foot, root: Body["root"], tip: number, tall: number, broad: number) {
  ankle(tip, foot.high, tall, broad);
  const [x, z] = [foot.x - sin(foot.yaw) * joint.fore - root.x, foot.z - cos(foot.yaw) * joint.fore - root.z];
  const [c, s] = [cos(root.yaw), sin(root.yaw)];
  leg.x = (c * x - s * z) / broad;
  leg.y = (foot.ground + joint.up - root.y) / tall;
  leg.z = (s * x + c * z) / broad;
}
const across = (leg: ReturnType<typeof createLeg>) => hypot(leg.x - leg.h0, leg.z - leg.h2);
const lacks = (leg: ReturnType<typeof createLeg>) => hypot(across(leg), leg.h1 - TUNE.sink * 0.35 - leg.y) - LONGEST;

/** Where a foot belongs under someone who stands, `aside` metres to the right of its line and `back` metres behind. */
const under = (at: { x: number; z: number }, yaw: number, side: number, broad: number, aside = 0, back = 0, out = { x: 0, z: 0 }) => {
  const half = (TUNE.apart / 2) * broad * side + aside;
  out.x = at.x + cos(yaw) * half + sin(yaw) * back;
  out.z = at.z - sin(yaw) * half + cos(yaw) * back;
  return out;
};
const spot = { x: 0, z: 0 };
/** The same for this very moment: feet that walk keep to their line, those of a dancer follow the beat, and dizzy ones stray. Read it at once. */
function home(body: Body, w: Wish, foot: Foot, walking: boolean) {
  const { side } = foot;
  const { yaw } = body.root;
  if (walking) return under(w, yaw, side, w.broad, foot.aside, 0, spot);
  if (w.state === "dance") return under(w, yaw, side, w.broad, danceStep(w.since, side) * w.broad - (TUNE.apart / 2) * w.broad * side, 0, spot);
  const dizzy = body.mood.dizzy.at * body.mood.afoot.at * 0.13;
  return under(w, yaw, side, w.broad, dizzy * wobble(body.mood.time * 0.7 + side * 2), dizzy * wobble(body.mood.time * 0.6 + 4 - side), spot);
}
/** Toes point outward a little. */
const SPLAY = 0.09;
const splayed = (foot: Foot, yaw: number) => yaw - foot.side * SPLAY;
/** How badly a foot wants to be elsewhere. */
function strayed(body: Body, w: Wish, foot: Foot) {
  const { x, z } = home(body, w, foot, false);
  return hypot(foot.x - x, foot.z - z) + abs(wrap(foot.yaw - splayed(foot, body.root.yaw))) * 0.16;
}

/** How far ahead of the body a foot is, the way that one goes. */
const ahead = (foot: Foot, w: Wish) => (foot.x - w.x) * w.vx + (foot.z - w.z) * w.vz;
/** Seconds in which a foot on wet ground slides before it holds. */
const SLIDE = 0.16;

function lift(foot: Foot, clock: number) {
  foot.down = false;
  foot.u = 0;
  foot.left = clock;
  foot.fromX = foot.x;
  foot.fromZ = foot.z;
  foot.fromGround = foot.ground;
  foot.fromYaw = foot.yaw;
  foot.fromTip = foot.tip;
  foot.slide = 99;
}
/** Makes this step a little unlike the others. */
function unlike(foot: Foot, step: number, mood: Mood) {
  foot.aside = 0.008 * chance(step, 1) + mood.care.at * 0.012 * foot.side + mood.dizzy.at * TUNE.stray * (0.85 * chance(step, 2) + 0.25 * foot.side);
  foot.more = 1 + TUNE.vary * chance(step, 3) + mood.dizzy.at * 0.18 * chance(step, 4);
}

/**
 * One frame. `ground` tells how high the ground is at a spot. Works out the hips first,
 * then the feet, and bends the legs between them.
 */
export function stepBody(body: Body, w: Wish, ground: (x: number, z: number) => number, dt: number) {
  const { own, root, feet, mood } = body;
  const feel = w.feel ?? mine;
  const here = ground(w.x, w.z);
  // Somewhere else all of a sudden: stand there.
  if (own.fresh || hypot(w.x - own.x, w.z - own.z) > 1.5 + hypot(w.vx, w.vz) * dt * 2) {
    Object.assign(root, { x: w.x, y: here + w.lift, z: w.z, yaw: w.facing });
    Object.assign(own.floor, spring(here));
    Object.assign(own.turn, spring());
    for (const s of [own.gain, own.bend, own.look]) Object.assign(s, spring());
    own.off.fill(0);
    own.offSpeed.fill(0);
    own.footOff.fill(0);
    for (const foot of feet) Object.assign(foot, createFoot(foot.side), under(w, w.facing, foot.side, w.broad), { yaw: splayed(foot, w.facing), ground: here });
    Object.assign(own, { vx: w.vx, vz: w.vz, airborne: false, state: w.state });
  }
  const jumped = own.fresh;
  own.fresh = false;
  own.x = w.x;
  own.z = w.z;
  // Tired people do everything slower, standing about as well.
  own.time += dt * (1 - 0.4 * mood.tired.at);
  if (dt <= 0) return;

  const speed = hypot(w.vx, w.vz);
  const quick = clamp(speed / TUNE.sprint, 0, 1);
  const carried = Boolean(w.stage);
  const social = w.state === "greet" || w.state === "talk" || w.state === "dance";
  stepMood(mood, feel, speed, w.wants, !carried && !w.steady, social, dt);

  // ---- Turning, with a limit that gets tighter with speed ----
  let turn = wrap(w.facing - root.yaw);
  // Right behind: go on the way it already turns.
  if (abs(turn) > 2.8 && turn * own.turn.speed < 0) turn -= sign(turn) * 2 * PI;
  if (w.stage) {
    // Exactly as told, once what was left of the turn before has faded.
    if (!own.staged) own.stray = -turn;
    own.stray = w.seated != null ? 0 : own.stray * exp(-dt * 8);
    root.yaw = wrap(w.facing + own.stray);
    own.turn.speed = 0;
  } else if (w.steady) {
    root.yaw += turn * (1 - exp(-dt * 14));
    own.turn.speed = 0;
  } else {
    const most = w.state === "pivot" ? TUNE.turnPivot : mix(TUNE.turnSlow, TUNE.turnFast, quick);
    const goal = clamp(turn * TUNE.turnStiff * 0.6, -most, most);
    own.turn.speed += (goal - own.turn.speed) * (1 - exp(-dt * TUNE.turnStiff * 1.6));
    const by = own.turn.speed * dt;
    root.yaw = wrap(root.yaw + (abs(by) > abs(turn) && by * turn > 0 ? turn : by));
  }

  own.staged = Boolean(w.stage);
  /** The same, seen from the body as it is turned right now. */
  const stage = w.stage ? { ...w.stage, yaw: w.stage.yaw + own.stray } : null;

  // ---- The clock of the steps ----
  const flying = w.lift > 0 || w.state === "jump" || w.state === "fall";
  const walking = !flying && !carried && (w.wants || speed > 1.5 || w.state === "pivot");
  const down = downOf(speed);
  const [downR, downL] = [downFor(mood, 1, down), downFor(mood, -1, down)];
  const [half, roll, high] = [halfOf(mood), flatOf(mood), liftOf(mood)];
  const rate = rateOf(speed, w.state, shortOf(mood)) * (1 + TUNE.vary * wobble(own.far * 1.3));
  /** The clock was set anew, so the pose has to go on from where it was. */
  let reset = false;
  own.airTime = flying ? own.airTime + dt : 0;
  if (flying && !own.airborne) {
    own.airborne = true;
    own.leap = ramp(0.8, 2.4, speed);
    // The foot that is on its way goes ahead; with both down, the one behind swings through.
    own.lead = feet[0].down === feet[1].down ? (ahead(feet[0], w) < ahead(feet[1], w) ? 1 : -1) : feet[0].down ? -1 : 1;
  }
  if (!flying && own.airborne) {
    // Back on the ground: each foot stays where it touches, the front one first.
    own.airborne = false;
    reset = true;
    own.hang.fill(0);
    own.tipped.fill(0);
    const first = ahead(feet[0], w) >= ahead(feet[1], w) ? 0 : 1;
    body.clock = first === 0 ? 0.02 : 1.02 - half;
    for (const foot of feet) {
      foot.ground += foot.high;
      foot.high = 0;
      foot.down = true;
      foot.armed = true;
      foot.held = 0;
    }
    // On the run only one foot lands, and the other is already on its way past it. Whoever stops
    // there still has to bring that foot down: it does not get there by itself.
    const other = feet[1 - first]!;
    const running = down < 0.5 && speed > 1.8 && w.wants;
    const floor = ground(other.x, other.z);
    const above = other.ground - floor;
    if (running || above > 0.03) {
      const its = first === 0 ? downL : downR;
      lift(other, its);
      unlike(other, body.steps, mood);
      other.fromGround = other.ground = floor;
      other.u = running ? ((first === 0 ? 0.02 + half : 1.02 - half) - its) / (1 - its) : 0.4;
      if (running) own.stride = 1;
      own.hang[1 - first] = above - highUp(own, other.u, high);
      own.tipped[1 - first] = other.tip - tipUp(other.u, mix(0.3, own.pace, own.stride), other.fromTip, roll);
    }
    body.steps++;
  }
  if (walking) {
    if (own.state === "idle" || (own.state === "coil" && speed < 0.3 && feet[0].down && feet[1].down && !own.stride) || (own.state === "stop" && own.since > 0.1 && feet[0].down && feet[1].down)) {
      // Off from the foot that is further back.
      const [sx, sz] = [-sin(w.facing), -cos(w.facing)];
      const gap = (feet[1].x - feet[0].x) * sx + (feet[1].z - feet[0].z) * sz;
      const first = gap >= 0.01 ? 0 : 1;
      body.clock = part(first ? downL + 0.005 - half : downR + 0.005);
      reset = true;
      if (own.state !== "stop") {
        own.start = 0;
        own.first = first ? -1 : 1;
      }
      for (const foot of feet) foot.armed = true;
    }
    body.clock = part(body.clock + rate * dt);
    own.far += rate * dt;
  }
  own.start += dt;
  own.fastest = max(speed, own.fastest * exp(-dt * 1.4));
  if (w.state === "idle" && own.state !== "idle") own.halt = min(1, own.fastest / 5.5) * (own.state === "stop" ? 1 : 0);
  // How far along the turning round is: from the speed that is still there, or there already.
  const along = -sin(w.facing) * w.vx - cos(w.facing) * w.vz;
  if (w.state === "pivot") {
    if (own.state !== "pivot") {
      own.from = max(1, speed);
      own.way = turn < 0 ? -1 : 1;
      own.round.at = own.round.speed = 0;
    }
    follow(own.round, clamp(0.5 + (0.5 * along) / (along < 0 ? own.from : 2.4), 0, 1.2), 0.05, dt);
  }
  own.since = own.state === w.state ? own.since + dt : 0;

  // ---- The pose, going on from whatever it was when something changes ----
  const { target, off, offSpeed, speed: moved } = own;
  const shown = body.pose;
  const switched = reset || own.state !== w.state;
  wanted(body, w, speed, target);
  bendPose(mood, target, body.clock, speed, root.yaw);
  stepHolds(own, w, dt);
  bendTo(own, target);
  if (switched && !jumped) {
    for (let k = 0; k < CHANNELS; k++) {
      off[k] = shown[k]! - target[k]!;
      offSpeed[k] = clamp(moved[k]!, -8, 8);
    }
  }
  const quickness = 4.7 / TUNE.blend;
  const fade = exp(-quickness * dt);
  for (let k = 0; k < CHANNELS; k++) {
    const j = (offSpeed[k]! + off[k]! * quickness) * dt;
    offSpeed[k] = (offSpeed[k]! - j * quickness) * fade;
    off[k] = (off[k]! + j) * fade;
    const next = target[k]! + off[k]!;
    moved[k] = jumped ? 0 : (next - shown[k]!) / dt;
    shown[k] = next;
  }
  const wasCarried = own.state === "enter" || own.state === "leave" || own.state === "drive" || own.state === "sit";
  const wasFlying = wasCarried || own.state === "jump" || own.state === "fall";
  own.state = w.state;

  // ---- Leaning into speed and bends ----
  const [ax, az] = [(w.vx - own.vx) / dt, (w.vz - own.vz) / dt];
  own.vx = w.vx;
  own.vz = w.vz;
  const [fx, fz] = [-sin(root.yaw), -cos(root.yaw)];
  const gain = flying || carried ? 0 : clamp((ax * fx + az * fz) * TUNE.leanGain, -0.17, 0.17);
  // Turning right round, one leans away from the old way, and that is to the side once the body has begun to turn.
  const left = w.state === "pivot" ? (az * -fx + ax * fz) * TUNE.leanGain * 0.9 : own.turn.speed * speed * TUNE.leanBend;
  const bend = flying || carried ? 0 : clamp(left, -0.2, 0.2);
  follow(own.gain, gain, 0.16, dt);
  follow(own.bend, bend, 0.14, dt);
  follow(own.look, carried || w.steady ? 0 : clamp(turn * 0.55, -0.6, 0.6), 0.1, dt);

  // ---- Feet ----
  const { tall, broad } = w;
  const [dx, dz] = speed > 0.05 ? [w.vx / speed, w.vz / speed] : [fx, fz];
  const brake = w.wants ? 0 : TUNE.brake;
  // A foot in the air when someone stops comes down in its own time.
  own.pace += (speed - own.pace) * (1 - exp(-dt * 14));
  own.stride += ((walking ? 1 : 0) - own.stride) * (1 - exp(-dt * 14));
  for (let i = 0; i < 2; i++) {
    const [foot, other] = [feet[i]!, feet[1 - i]!];
    const its = i ? downL : downR;
    if (flying || carried) {
      // The clip holds the feet.
      let [x, y, z, tip] = [shown[i ? C.xL : C.xR]! * broad, shown[i ? C.yL : C.yR]!, shown[i ? C.zL : C.zR]! * broad, shown[i ? C.tipL : C.tipR]!];
      if (stage) {
        const step = stage.feet[i]!;
        [x, z] = inBody(stage, step[0], step[2]);
        [y, tip] = [step[1], step[3]];
      }
      const [atX, atZ] = [w.x + cos(root.yaw) * x + sin(root.yaw) * z, w.z - sin(root.yaw) * x + cos(root.yaw) * z];
      const o = i * 5;
      const off5 = own.footOff;
      if (!wasFlying) {
        off5[o] = foot.x - atX;
        off5[o + 1] = foot.z - atZ;
        off5[o + 2] = foot.ground + foot.high - (own.floor.at + w.lift + y);
        off5[o + 3] = wrap(foot.yaw - root.yaw);
        off5[o + 4] = foot.tip - tip;
      }
      const melt = exp(-dt * 13);
      for (let k = o; k < o + 5; k++) off5[k]! *= melt;
      foot.x = atX + off5[o]!;
      foot.z = atZ + off5[o + 1]!;
      foot.ground = own.floor.at;
      // It may hang below the body's own ground, where it stood a step down.
      foot.high = w.seated != null ? y + off5[o + 2]! : max(min(0, ground(foot.x, foot.z) - foot.ground), w.lift + y + off5[o + 2]!);
      foot.yaw = root.yaw + off5[o + 3]!;
      foot.tip = tip + off5[o + 4]!;
      foot.down = false;
      foot.u = 1;
      foot.held = 0;
      if (carried) foot.armed = true;
      continue;
    }
    if (wasCarried && !foot.down) {
      // Set down from getting out: it stays where the clip left it.
      foot.down = true;
      foot.ground = ground(foot.x, foot.z);
    }
    const phase = part(body.clock + (i ? half : 0));
    if (foot.down) {
      foot.held += dt;
      foot.ground += (ground(foot.x, foot.z) - foot.ground) * (1 - exp(-dt * 32));
      foot.high *= exp(-dt * 30);
      if (foot.slide < SLIDE) {
        // It shoots ahead, and holds again.
        const by = TUNE.slipFar * (ramp(0, SLIDE, foot.slide + dt) - ramp(0, SLIDE, foot.slide));
        foot.x += foot.slideX * by;
        foot.z += foot.slideZ * by;
      }
      foot.slide += dt;
      const [gx, gz] = [foot.x - w.x, foot.z - w.z];
      const behind = -(gx * dx + gz * dz);
      const stretched = foot.spent || (hypot(gx, gz) > 0.62 * tall && behind > 0) || (hypot(gx, gz) > 0.5 * tall && behind > -0.25 && abs(wrap(foot.yaw - root.yaw)) > 1.25);
      let q = 0;
      if (walking) {
        if (phase < its * 0.9) foot.armed = true;
        q = phase < its ? phase / its : foot.armed ? 1 : 0;
        if (foot.held > 0.05 && ((foot.armed && phase >= its) || stretched || (abs(wrap(foot.yaw - root.yaw)) > 1.25 && other.down))) {
          lift(foot, clamp(phase, its, max(its, 0.6)));
          unlike(foot, body.steps, mood);
        }
      } else {
        // Coming to rest: whichever foot is further off steps under the body, one at a time.
        const [mine, theirs] = [strayed(body, w, foot), strayed(body, w, other)];
        const near = w.state === "dance" ? 0.05 : TUNE.settle;
        if ((mine > near && other.down && mine >= theirs && foot.held > 0.06) || (stretched && (other.down || speed > 2))) lift(foot, 0);
      }
      const goal = walking ? tipDown(q, speed, roll) : 0;
      foot.tip += (goal - foot.tip) * (1 - exp(-dt * (walking ? 38 : 14)));
    }
    if (!foot.down) {
      const time = walking ? (1 - foot.left) / rate : TUNE.settleTime;
      foot.u = min(1, foot.u + dt / max(0.08, time));
      // Where the body will be when it lands, slowing down or not, and a bit ahead of that.
      const soon = (1 - foot.u) * time;
      const { x: standX, z: standZ } = home(body, w, foot, walking);
      let [tx, tz] = [standX, standZ];
      if (w.state === "pivot") {
        // Turning right round: the brake step goes out ahead, the next one the other way.
        const [bx, bz] = [-sin(w.facing), -cos(w.facing)];
        const [gx, gz] = [bx * TUNE.run * 0.7 - w.vx, bz * TUNE.run * 0.7 - w.vz];
        const lack = hypot(gx, gz);
        const t = min(soon, lack / TUNE.pivotPush);
        const [px, pz] = lack > 0.01 ? [(gx / lack) * TUNE.pivotPush, (gz / lack) * TUNE.pivotPush] : [0, 0];
        const [thenX, thenZ] = [w.vx + px * t, w.vz + pz * t];
        const stance = 0.44 * (its / rate);
        const brace = own.round.at < 0.5 ? 0.16 * (1 - ramp(0.25, 0.5, own.round.at)) : 0;
        tx += w.vx * t + 0.5 * px * t * t + thenX * (soon - t + stance) - bx * brace;
        tz += w.vz * t + 0.5 * pz * t * t + thenZ * (soon - t + stance) - bz * brace;
      } else {
        const t = brake ? min(soon, speed / brake) : soon;
        const [run, then] = [speed * t - 0.5 * brake * t * t, max(0, speed - brake * t)];
        const reach = walking ? min(0.4 * tall, 0.44 * (its / rate) * then) * foot.more : 0;
        const far = run + (brake ? min(reach, (then * then) / (2 * brake)) : reach);
        tx += dx * far;
        tz += dz * far;
      }
      const s = ramp(0, 1, foot.u) * 0.75 + foot.u * 0.25;
      // It goes there from where it is, so a change of mind on the way is no jump.
      const before = foot.u - dt / max(0.08, time);
      const s0 = ramp(0, 1, max(0, before)) * 0.75 + max(0, before) * 0.25;
      const share = foot.u >= 1 ? 1 : clamp((s - s0) / max(1e-6, 1 - s0), 0, 1);
      // Told to stop at the very end of a stride, it lands where it is instead of leaping back.
      const [ox, oz] = [(tx - foot.x) * share, (tz - foot.z) * share];
      const most = min(1, ((4 + own.pace * 3.4) * dt) / max(1e-6, hypot(ox, oz)));
      foot.x += ox * most;
      foot.z += oz * most;
      foot.yaw += wrap(splayed(foot, root.yaw) - foot.yaw) * share;
      const next = ground(tx, tz);
      // Up early and down late, and never in one jump when the kerb is only just reached.
      const level = mix(foot.fromGround, next, ramp(next > foot.fromGround ? 0 : 0.45, next > foot.fromGround ? 0.45 : 0.9, foot.u));
      foot.ground += (level - foot.ground) * (1 - exp(-dt * 32));
      const left = exp(-dt * 16);
      const rest = 1 - ramp(0.6, 0.95, foot.u);
      foot.tip = tipUp(foot.u, mix(0.3, own.pace, own.stride), foot.fromTip, roll) + (own.tipped[i]! *= left) * rest;
      foot.high = max(0, highUp(own, foot.u, high) + (own.hang[i]! *= left) * rest);
      if (foot.u >= 1) {
        foot.down = true;
        foot.held = 0;
        foot.high = own.hang[i] = own.tipped[i] = 0;
        foot.armed = !walking || phase < its;
        body.steps++;
        if (walking && w.state !== "pivot" && slips(mood, feel, speed, body.steps)) {
          mood.slipped = foot.slide = 0;
          mood.slipSide = foot.side;
          foot.slideX = dx;
          foot.slideZ = dz;
        }
      }
    }
  }

  // ---- The height of the body: over the ground, and no higher than the legs allow ----
  const low = flying || carried ? here : min(here, max(here - TUNE.sink, min(feet[0].down ? feet[0].ground : here, feet[1].down ? feet[1].ground : here)));
  if (abs(low - own.floor.at) > 1.5) Object.assign(own.floor, spring(low));
  if (w.seated != null) Object.assign(own.floor, spring(w.seated));
  else follow(own.floor, low, flying ? 0.05 : 0.11, dt);
  Object.assign(root, { x: w.x, z: w.z, y: own.floor.at + w.lift });

  const { places, turns } = body;
  bent(turns[B.hips]!, shown[C.bow]! + own.gain.at * 0.5, shown[C.yaw]!, shown[C.roll]! + own.bend.at * 0.35);
  // Leaning from the ankles moves the hips along.
  places[B.hips]!.set(shown[C.px]! - own.bend.at * 0.35, REST[0]![1] + shown[C.py]!, shown[C.pz]! - own.gain.at * 0.5);

  let drop = 0;
  for (let i = 0; i < 2; i++) {
    const [foot, leg] = [feet[i]!, LEGS[i]!];
    const hip = v1.set((i ? -1 : 1) * APART, HIP - REST[0]![1], 0).applyQuaternion(turns[B.hips]!).add(places[B.hips]!);
    leg.h0 = hip.x;
    leg.h1 = hip.y;
    leg.h2 = hip.z;
    reachFoot(leg, foot, root, foot.tip, tall, broad);
    foot.spent = false;
    // Too far behind: up on the toes, as far as that goes.
    if (foot.down && across(leg) > 0.2 && leg.z > leg.h2 && lacks(leg) > 0) {
      let [a, b] = [foot.tip, 1.15];
      for (let n = 0; n < 7; n++) {
        const m = (a + b) / 2;
        reachFoot(leg, foot, root, m, tall, broad);
        if (lacks(leg) > 0) a = m;
        else b = m;
      }
      foot.spent = b > 1.1;
      foot.tip = min(b, foot.tip + dt * 9);
      reachFoot(leg, foot, root, foot.tip, tall, broad);
    }
    const flat = min(across(leg), LONGEST * 0.98);
    const highest = leg.y + sqrt(LONGEST * LONGEST - flat * flat);
    // A foot in the air counts only as it leaves and as it arrives.
    const counts = foot.down ? 1 : flying || carried ? 0 : max(1 - ramp(0, 0.25, foot.u), ramp(0.6, 1, foot.u));
    drop = max(drop, (leg.h1 - highest) * counts);
  }
  // Down at once, so that no leg is too short; up again by degrees.
  drop = max(min(drop, flying ? 0 : 0.34), jumped ? 0 : own.sunk * exp(-dt * 20));
  own.sunk = drop;
  places[B.hips]!.y -= drop;

  // ---- Downwards: two bones between the hip and the ankle, the knee to the front ----
  for (let i = 0; i < 2; i++) {
    const [foot, { h0, h1, h2, x, y, z }] = [feet[i]!, LEGS[i]!];
    const [thigh, shin, sole, toes] = i ? [B.thighL, B.shinL, B.footL, B.toesL] : [B.thighR, B.shinR, B.footR, B.toesR];
    const hip = places[thigh]!.set(h0, h1 - drop, h2);
    // A leg never folds so far that the ankle comes past the hip: the knee would not know where to point.
    const [ax, az] = [x - h0, z - h2];
    const lowest = hip.y - sqrt(max(0, FOLDED * FOLDED - ax * ax - az * az));
    const along = v1.set(x, foot.down ? y : min(y, lowest), z).sub(hip);
    const long = clamp(along.length(), 0.2, LONGEST);
    along.normalize();
    // Knees point between the body and the foot, a touch outward. With the foot right behind them, neither way.
    const yaw = sin(foot.yaw - root.yaw) * 0.6 - foot.side * 0.06 + shown[C.yaw]! * 0.5;
    const right = v2.set(cos(yaw), 0, -sin(yaw));
    // Square to the leg.
    right.addScaledVector(along, -right.dot(along)).normalize();
    const angle = acos(clamp((THIGH * THIGH + long * long - SHIN * SHIN) / (2 * THIGH * long), -1, 1));
    const upper = v6.copy(along).applyAxisAngle(right, angle);
    const knee = places[shin]!.copy(hip).addScaledVector(upper, THIGH);
    const end = places[sole]!.copy(hip).addScaledVector(along, long);
    const lower = v7.copy(end).sub(knee).normalize();
    aim(turns[thigh]!, upper, right);
    aim(turns[shin]!, lower, right);
    const level = wrap(foot.yaw - root.yaw);
    turns[sole]!.setFromAxisAngle(Y, level).multiply(q1.setFromAxisAngle(X, -foot.tip));
    places[toes]!.set(0, -ANKLE, -BALL).applyQuaternion(turns[sole]!).add(end);
    // The toes stay flat while the heel comes up.
    const flat = foot.tip > 0 ? min(foot.tip, 0.9) * (foot.down ? 1 : 1 - ramp(0, 0.35, foot.u)) : 0;
    foot.curl += clamp(flat - foot.curl, -14 * dt, 14 * dt);
    turns[toes]!.copy(turns[sole]!).multiply(q1.setFromAxisAngle(X, foot.curl));
  }
  // ---- Upwards from the hips ----
  const chain = (bone: number, parent: number, bow: number, yaw: number, roll: number) => {
    const [a, b] = [REST[bone]!, REST[parent]!];
    places[bone]!.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]).applyQuaternion(turns[parent]!).add(places[parent]!);
    turns[bone]!.copy(turns[parent]!).multiply(bent(q2, bow, yaw, roll));
  };
  const [g, k] = [own.gain.at, own.bend.at];
  chain(B.spine, B.hips, shown[C.spineBow]! + g * 0.5, shown[C.spineYaw]!, shown[C.spineRoll]! + k * 0.4);
  chain(B.chest, B.spine, shown[C.chestBow]!, shown[C.chestYaw]! + k * 0.25 + own.look.at * 0.3, shown[C.chestRoll]! + k * 0.25);
  chain(B.head, B.chest, shown[C.headBow]! - g * 0.8, shown[C.headYaw]! + k * 0.6 + own.look.at * 0.7, shown[C.headRoll]! - k * 0.7);
  for (const side of [1, -1] as const) {
    const [upper, fore] = side > 0 ? [B.upperArmR, B.foreArmR] : [B.upperArmL, B.foreArmL];
    const [arm, out, twist, elbow] = side > 0 ? [C.armR, C.outR, C.twistR, C.elbowR] : [C.armL, C.outL, C.twistL, C.elbowL];
    const [a, b] = [REST[upper]!, REST[B.chest]!];
    places[upper]!.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]).applyQuaternion(turns[B.chest]!).add(places[B.chest]!);
    turns[upper]!.copy(turns[B.chest]!).multiply(q2.setFromAxisAngle(X, shown[arm]!)).multiply(q2.setFromAxisAngle(Z, shown[out]! * side)).multiply(q2.setFromAxisAngle(Y, shown[twist]! * side));
    const [c, d] = [REST[fore]!, REST[upper]!];
    places[fore]!.set(c[0] - d[0], c[1] - d[1], c[2] - d[2]).applyQuaternion(turns[upper]!).add(places[upper]!);
    turns[fore]!.copy(turns[upper]!).multiply(q2.setFromAxisAngle(X, max(0, shown[elbow]!)));
    hand(body, side > 0 ? 0 : 1, gripFor(body, stage, side > 0 ? 0 : 1, tall, broad), closes(mood, side), jumped || carried ? Infinity : dt);
  }
  carry(body);
}

// ---- Hands ----
const vec = ([x, y, z]: readonly [number, number, number]) => new Vector3(x, y, z);
/** Along the arm at rest, and how long its parts are. */
const ARM = [0, 1].map((i) => {
  const [upper, fore, palm] = [vec(REST[i ? B.upperArmL : B.upperArmR]!), vec(REST[i ? B.foreArmL : B.foreArmR]!), vec(HANDS_REST[i * 3]!)];
  const [a, b] = [fore.clone().sub(upper), palm.clone().sub(fore)];
  const back = (along: Vector3) => aim(new Quaternion(), along.clone().normalize(), new Vector3(1, 0, 0)).invert();
  return { arm: a, upper: a.length(), fore: b.length(), upperBack: back(a), foreBack: back(b), wrist: b, long: a.length() + b.length() };
});
/** From the wrist to the middle of a fist. */
const FIST = 0.082;
const FLAT = { out: 0, down: FIST };
const [h1, h2, h3, h4, h5, h6, h7] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [p1, p2] = [new Quaternion(), new Quaternion()];
const basis = new Matrix4();
const palmOf = new Vector3();

/** The box: its middle, and where the hands are on it. The ribs that hurt. All in the model at rest. */
const BOX = { y: 1.03, z: -0.335, side: 0.175, low: 0.045 };
const RIBS = { x: 0.105, y: 1.12, z: -0.135 };
/** A spot of the model at rest, where a bone has taken it. */
const taken = (body: Body, bone: number, x: number, y: number, z: number, out: Vector3) => {
  const [a, b, c] = REST[bone]!;
  return out.set(x - a, y - b, z - c).applyQuaternion(body.turns[bone]!).add(body.places[bone]!);
};
const held = { x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: 0, hold: 0, close: 0, out: 0, down: 0 };
/** Something else to hold, for whatever the hand is still free. */
function also(hold: number, x: number, y: number, z: number, tx: number, ty: number, tz: number, close: number, thing: { out?: number; down?: number } = {}) {
  const share = clamp(hold, 0, 1) * (1 - held.hold);
  if (share < 1e-4) return;
  held.x += x * share;
  held.y += y * share;
  held.z += z * share;
  held.tx += tx * share;
  held.ty += ty * share;
  held.tz += tz * share;
  held.close += close * share;
  const bar = close > 0.4 ? barOf(close) : FLAT;
  held.out += (thing.out ?? bar.out) * share;
  held.down += (thing.down ?? bar.down) * share;
  held.hold += share;
}
/** Metres that count as another place, and not as one that moves. */
const LEAP = 0.05;
/** Takes over what the wish says the hands hold. */
function stepHolds(own: Body["own"], w: Wish, dt: number) {
  let side = 0;
  for (let i = 0; i < 2; i++) {
    const [told, had] = [w.holds?.[i], own.hands[i]!];
    const { grip } = had;
    follow(had.hold, told ? clamp(told.hold, 0, 1) : 0, 0.13, dt);
    if (!told) continue;
    // Somewhere else all of a sudden: the hand goes there from where it is.
    const [dx, dy, dz] = [grip.x - told.x, grip.y - told.y, grip.z - told.z];
    if (had.hold.at < 0.02) had.x = had.y = had.z = 0;
    else if (hypot(dx, dy, dz) > LEAP) {
      had.x += dx;
      had.y += dy;
      had.z += dz;
    }
    const melt = exp(-dt * 11);
    had.x *= melt;
    had.y *= melt;
    had.z *= melt;
    const turn = had.hold.at < 0.02 ? 1 : 1 - exp(-dt * 14);
    grip.x = told.x;
    grip.y = told.y;
    grip.z = told.z;
    grip.tx = mix(grip.tx, told.tx, turn);
    grip.ty = mix(grip.ty, told.ty, turn);
    grip.tz = mix(grip.tz, told.tz, turn);
    grip.close = mix(grip.close, told.close, turn);
    // Undefined means a bar or a flat hand, which the closing tells.
    grip.out = told.out;
    grip.down = told.down;
    side += (told.x / max(0.2, hypot(told.x, told.z))) * told.hold;
  }
  follow(own.reach, w.stage ? 0 : clamp(w.reach ?? 0, 0, 1), 0.3, dt);
  if (own.reach.at < 0.01) own.low.at = w.reachLow ?? 0.95;
  follow(own.low, w.reachLow ?? 0.95, 0.3, dt);
  follow(own.beside, clamp(side, -1, 1), 0.3, dt);
}
/** Spine and knees go along with a hand that reaches for something: to the front or to the side, and down when it is low. */
function bendTo(own: Body["own"], out: Pose) {
  const much = own.reach.at;
  if (much < 1e-3) return;
  const [deep, side] = [1 - ramp(0.55, 1.2, own.low.at), own.beside.at];
  const front = sqrt(max(0, 1 - side * side));
  const add = (k: number, v: number) => void (out[k] = out[k]! + v * much);
  add(C.py, -0.025 - 0.17 * deep);
  add(C.pz, 0.05 * front * (0.5 + deep));
  add(C.px, -0.04 * side);
  add(C.bow, front * (0.2 + 0.24 * deep));
  add(C.spineBow, front * (0.14 + 0.14 * deep));
  add(C.chestBow, 0.06);
  add(C.roll, -0.05 * side);
  add(C.spineRoll, -side * (0.12 + 0.12 * deep));
  add(C.chestRoll, -side * 0.08);
  add(C.chestYaw, -side * 0.22);
  add(C.spineYaw, -side * 0.12);
  add(C.headYaw, -side * 0.25);
  add(C.headBow, -0.12 * front);
}
/** What a hand is at, inside the model: first what the vehicle or chair says, then what the wish says, then the box, the knee, and the ribs that hurt. */
function gripFor(body: Body, stage: Stage | null, i: 0 | 1, tall: number, broad: number): Grip | null {
  const { mood, places } = body;
  const side = i ? -1 : 1;
  held.x = held.y = held.z = held.tx = held.ty = held.tz = held.close = held.hold = held.out = held.down = 0;
  const told = stage?.hands[i];
  if (stage && told) {
    const [c, s] = [cos(stage.yaw), sin(stage.yaw)];
    const [x, z] = [told.x - stage.x, told.z - stage.z];
    also(told.hold, (x * c - z * s) / broad, told.y / tall, (x * s + z * c) / broad, told.tx * c - told.tz * s, told.ty, told.tx * s + told.tz * c, told.close, told);
  }
  const { grip, hold, x: dx, y: dy, z: dz } = body.own.hands[i];
  also(hold.at, (grip.x + dx) / broad, (grip.y + dy) / tall, (grip.z + dz) / broad, grip.tx, grip.ty, grip.tz, grip.close, grip);
  const [box, knee, ribs] = [holds(mood), onKnee(mood, side), onRibs(mood, side)];
  if (box > 1e-3) {
    const p = taken(body, B.spine, side * BOX.side, BOX.y - BOX.low, BOX.z, h1);
    also(ramp(0, 0.7, box), p.x, p.y, p.z, 0, 1, -0.15, 0.16);
  }
  if (knee > 1e-3) {
    // Just above the knee, and further up the thigh as the back straightens.
    const [hip, joint] = [places[i ? B.thighL : B.thighR]!, places[i ? B.shinL : B.shinR]!];
    const p = h1.copy(joint).lerp(hip, 0.16 + 0.75 * (1 - min(1, mood.bent.at)));
    also(knee, p.x + side * 0.01, p.y + 0.02, p.z - 0.075, -side, 0, -0.35, 0.2);
  }
  if (ribs > 1e-3 && body.own.state !== "greet") {
    const p = taken(body, B.chest, side * RIBS.x, RIBS.y, RIBS.z, h1);
    also(ribs, p.x, p.y, p.z, 0, 1, 0, 0.14);
  }
  if (held.hold < 1e-3) return null;
  for (const k of ["x", "y", "z", "tx", "ty", "tz", "close", "out", "down"] as const) held[k] /= held.hold;
  return held;
}
/** Where the box or the bag is by now. */
function carry(body: Body) {
  const { load, mood, handPlaces, turns } = body;
  const [box, bag] = [holds(mood), mood.bag.at * mood.afoot.at];
  load.much = max(box, bag);
  if (box >= bag) {
    taken(body, B.spine, 0, BOX.y, BOX.z, load.place);
    load.turn.copy(turns[B.spine]!);
  } else {
    // A bag hangs straight down from the fist.
    const palm = BAG > 0 ? 0 : 3;
    load.place.copy(handPlaces[palm]!).add(handPlaces[palm + 1]!).multiplyScalar(0.5);
    load.turn.setFromAxisAngle(Y, body.pose[C.yaw]!);
  }
}

/** Radians per second that an arm turns at most, on foot. The ways into a vehicle are timed as they are. */
const QUICKEST = 26;
/** Holds a bone back that wants to turn faster than that, and remembers where it got. */
function calm(before: Quaternion, now: Quaternion, dt: number) {
  if (before.angleTo(now) > QUICKEST * dt) now.copy(before.rotateTowards(now, QUICKEST * dt));
  else before.copy(now);
}
/** Which way an elbow points: down and out. With the arm along that very line it could be any way, and then it is to the back. */
function poleOf(i: 0 | 1, line: Vector3) {
  h3.set(i ? -0.62 : 0.62, -1, 0.35).normalize();
  h3.z += 1.4 * ramp(0.7, 0.96, h3.dot(line));
  return h3.normalize();
}
/** Bends one arm so that its hand gets to the grip, seen inside the model, and closes the fingers round it. Without a grip they are as `loose` as told. */
function hand(body: Body, i: 0 | 1, grip: Grip | null, loose = 0.12, dt = 0) {
  const { places, turns, handPlaces, handTurns } = body;
  const [upper, fore] = i ? [B.upperArmL, B.foreArmL] : [B.upperArmR, B.foreArmR];
  const { arm, upper: long, fore: short, upperBack, foreBack, wrist, long: whole } = ARM[i]!;
  const [shoulder, elbow] = [places[upper]!, places[fore]!];
  const hold = grip ? clamp(grip.hold, 0, 1) : 0;
  if (grip && hold > 0.001) {
    // A bit too far for the arm: the shoulder goes along, as shoulders do.
    const line = h1.set(grip.x, grip.y, grip.z).sub(shoulder);
    const far = max(1e-6, line.length());
    const by = min(0.05, max(0, far - (whole + FIST) * 0.985)) * hold;
    shoulder.addScaledVector(line, by / far);
    elbow.addScaledVector(line, by / far);
  }
  const at = h1.copy(wrist).applyQuaternion(turns[fore]!).add(elbow);
  if (grip && hold > 0.001) {
    const fist = h2.set(grip.x, grip.y, grip.z);
    // The hand comes from where the elbow is, and that depends on the hand: twice is close enough.
    const pole = poleOf(i, h1.set(grip.x, grip.y, grip.z).sub(shoulder).normalize());
    at.copy(wrist).applyQuaternion(turns[fore]!).add(elbow);
    const from = h4.copy(elbow).lerp(h5.copy(shoulder).addScaledVector(pole, long), hold);
    palmOf.copy(fist);
    for (let n = 0; n < 3; n++) {
      // What is held lies before the palm, not in the bones of the hand.
      const way = h6.copy(palmOf).sub(from).normalize();
      if (grip.out) {
        const back = h7.set(-grip.tx, -grip.ty, -grip.tz);
        back.addScaledVector(way, -back.dot(way)).normalize();
        palmOf.crossVectors(back, way).multiplyScalar((i ? -1 : 1) * grip.out).add(fist);
        way.copy(palmOf).sub(from).normalize();
      }
      const goal = h5.copy(palmOf).addScaledVector(way, -(grip.down ?? FIST));
      goal.lerpVectors(at, goal, hold);
      const line = h6.copy(goal).sub(shoulder);
      const far = clamp(line.length(), 0.12, whole * 0.995);
      line.normalize();
      const out = h7.copy(pole).lerp(h3.copy(elbow).sub(shoulder).normalize(), 1 - hold);
      poleOf(i, line);
      out.addScaledVector(line, -out.dot(line)).normalize();
      const t = (long * long - short * short + far * far) / (2 * far);
      from.copy(shoulder).addScaledVector(line, t).addScaledVector(out, sqrt(max(0, long * long - t * t)));
      if (n) at.copy(shoulder).addScaledVector(line, far);
    }
    const [one, two] = [h5.copy(from).sub(shoulder).normalize(), h6.copy(at).sub(from).normalize()];
    const right = h7.crossVectors(one, two);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    // The elbow is a hinge, but the clip may have twisted the arm another way: that has to fade, too.
    const [was, now] = [turns[upper]!, turns[fore]!];
    was.premultiply(p2.setFromUnitVectors(h3.copy(elbow).sub(shoulder).normalize(), one)).slerp(aim(p1, one, right).multiply(upperBack), ramp(0, 0.7, hold));
    now.premultiply(p2.setFromUnitVectors(h3.copy(wrist).applyQuaternion(now).normalize(), two)).slerp(aim(p1, two, right).multiply(foreBack), ramp(0, 0.7, hold));
    elbow.copy(from);
  }
  if (dt > 0) {
    // An arm that is folded or stretched right along its pole could turn over between two frames. No arm is that quick.
    calm(body.own.arms[i * 3]!, turns[upper]!, dt);
    calm(body.own.arms[i * 3 + 1]!, turns[fore]!, dt);
    elbow.copy(arm).applyQuaternion(turns[upper]!).add(shoulder);
    at.copy(wrist).applyQuaternion(turns[fore]!).add(elbow);
  }
  const palm = i * 3;
  handPlaces[palm]!.copy(at);
  handTurns[palm]!.copy(turns[fore]!);
  if (grip && hold > 0.001) {
    // Fingers point on along the arm; the thumb lies along what is held.
    const down = h5.copy(palmOf).sub(at).normalize();
    const back = h6.set(-grip.tx, -grip.ty, -grip.tz);
    back.addScaledVector(down, -back.dot(down)).normalize();
    const up = down.multiplyScalar(-1);
    basis.makeBasis(h7.crossVectors(up, back), up, back);
    handTurns[palm]!.slerp(p1.setFromRotationMatrix(basis), hold);
  }
  if (dt > 0) calm(body.own.arms[palm + 2]!, handTurns[palm]!, dt);
  // Loose fingers are never quite straight.
  body.closes[i] = mix(loose, grip?.close ?? 0, hold);
  const close = body.closes[i]! * (i ? 1 : -1);
  for (let k = 1; k < 3; k++) {
    const [own, before] = [HANDS_REST[palm + k]!, HANDS_REST[palm + k - 1]!];
    handPlaces[palm + k]!.set(own[0] - before[0], own[1] - before[1], own[2] - before[2]).applyQuaternion(handTurns[palm + k - 1]!).add(handPlaces[palm + k - 1]!);
    handTurns[palm + k]!.copy(handTurns[palm + k - 1]!).multiply(p2.setFromAxisAngle(Z, close * 1.45));
  }
}

/** Hands that just hang on, for scenes that only move the arms. */
export function looseHands(body: Body) {
  hand(body, 0, null);
  hand(body, 1, null);
}

/** The ball of a foot in the world, from its bone: the part that must not slide. */
export function ballOf(body: Body, side: 0 | 1, tall = 1, broad = 1) {
  const p = body.places[side ? B.toesL : B.toesR]!;
  const { x, y, z, yaw } = body.root;
  const [lx, lz] = [p.x * broad, p.z * broad];
  return { x: x + cos(yaw) * lx + sin(yaw) * lz, y: y + p.y * tall, z: z - sin(yaw) * lx + cos(yaw) * lz };
}
