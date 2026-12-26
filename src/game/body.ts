// The player's skeleton: blends the clips, puts the feet on the ground and keeps them there.
// Plain maths on top of three's vectors, so that tests can measure the feet without a browser.
import { Matrix4, Quaternion, Vector3 } from "three";
import { C, CHANNELS, type ClipName, CLIPS, createPose, type Pose } from "./clips.ts";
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
}
const createFoot = (side: 1 | -1): Foot => ({ side, down: true, x: 0, z: 0, ground: 0, yaw: 0, tip: 0, high: 0, fromX: 0, fromZ: 0, fromGround: 0, fromYaw: 0, fromTip: 0, u: 0, left: 0.6, armed: true, held: 0, spent: false });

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
}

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
  pose: Pose;
  /** Steps taken, for the sound of them. */
  steps: number;
  /** How hard the last landing was, 0 to 1. */
  bump: number;
  own: {
    fresh: boolean;
    /** 1 on the move, 0 at rest, and the speed the feet are lifted for: both without leaps. */
    stride: number; pace: number;
    time: number; state: State; since: number;
    target: Pose; off: Pose; offSpeed: Pose; speed: Pose;
    floor: ReturnType<typeof spring>; turn: ReturnType<typeof spring>; gain: ReturnType<typeof spring>; bend: ReturnType<typeof spring>;
    vx: number; vz: number; x: number; z: number; airborne: boolean; sunk: number;
    footOff: Float64Array;
    /** Was told where to be in the last step, and how far it is still turned from that. */
    staged: boolean; stray: number;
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
  pose: createPose(),
  steps: 0,
  bump: 0,
  own: {
    fresh: true, stride: 0, pace: 0, time: 0, state: "idle", since: 0,
    target: createPose(), off: createPose(), offSpeed: createPose(), speed: createPose(),
    floor: spring(), turn: spring(), gain: spring(), bend: spring(), vx: 0, vz: 0, x: 0, z: 0, airborne: false, sunk: 0,
    footOff: new Float64Array(10), staged: false, stray: 0,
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
/** Cycles per second: the clip runs as fast as the ground goes by. */
const rateOf = (speed: number, state: State) => max(state === "pivot" ? 1.7 : state === "stop" ? 1.5 : TUNE.slowest, speed / bySpeed(speed, TUNE.cycleWalk, TUNE.cycleRun, TUNE.cycleSprint));

/** From what one sits in to the body in it: to its right, and back. */
const inBody = ({ x, z, yaw }: Stage, px: number, pz: number): [number, number] => [(px - x) * cos(yaw) - (pz - z) * sin(yaw), (px - x) * sin(yaw) + (pz - z) * cos(yaw)];
function gripOf(stage: Stage | null | undefined, i: 0 | 1): Grip | null {
  const grip = stage?.hands[i];
  if (!stage || !grip) return null;
  const [x, z] = inBody(stage, grip.x, grip.z);
  const [tx, tz] = inBody({ ...stage, x: 0, z: 0 }, grip.tx, grip.tz);
  return { ...grip, x, z, tx, tz };
}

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
  if (w.state === "jump" || w.state === "fall") return void add(w.state, w.since, 1);
  // Standing, walking, running and sprinting by the real speed, on one clock.
  const moving = ramp(0.05, TUNE.walk * 0.75, speed);
  const running = ramp(TUNE.walk * 1.15, TUNE.run * 0.95, speed);
  const sprinting = ramp(TUNE.run * 1.05, TUNE.sprint * 0.97, speed);
  const over = w.state === "land" ? 0.75 * (1 - ramp(TUNE.land * 0.5, TUNE.land, w.since)) : w.state === "stop" ? ramp(1.8, 4.5, speed) * 0.85 : w.state === "pivot" ? 0.7 : 0;
  const rest = 1 - over;
  add("idle", own.time, rest * (1 - moving));
  add("walk", clock, rest * moving * (1 - running));
  add("run", clock, rest * moving * running * (1 - sprinting));
  add("sprint", clock, rest * moving * running * sprinting);
  if (over) add(w.state === "land" ? "land" : w.state === "stop" ? "stop" : "pivot", w.since, over);
}

/** How a foot rolls while it is down: heel first, then flat, then up on the toes. `q` goes from 0 to 1. */
function tipDown(q: number, speed: number) {
  const strike = bySpeed(speed, 0.3, 0.06, -0.04) * ramp(0.1, 0.9, speed);
  const push = bySpeed(speed, 0.72, 0.85, 1);
  const from = bySpeed(speed, 0.52, 0.42, 0.36);
  return -strike * (1 - ramp(0, 0.2, q)) + push * ramp(0.1, 1.2, speed) * ramp(from, 1.08, q);
}
/** And through the air: heel up behind, toes up in front. */
function tipUp(u: number, speed: number, from: number) {
  const strike = bySpeed(speed, 0.3, 0.06, -0.04) * ramp(0.1, 0.9, speed);
  const kick = bySpeed(speed, 0.55, 1.35, 1.7) * ramp(0.2, 1.4, speed);
  const up = mix(from, kick, ramp(0, 0.38, u));
  return mix(up, -strike, ramp(0.3, 0.92, u));
}
const heightUp = (u: number, speed: number) => {
  const high = bySpeed(speed, 0.055, 0.2, 0.3) * ramp(0, 1, speed) + 0.035;
  return high * sin(PI * u ** 0.85) ** 1.3;
};

const [v1, v2, v3, v4, v5] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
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

/** The ankle of a foot that is tipped over its ball or its heel: how far ahead of the flat one, and how high. */
/** The shortest a leg gets in the air, from hip to ankle. */
const FOLDED = 0.4;

function ankle(tip: number, high: number, tall: number, broad: number): [number, number] {
  const a = ANKLE * tall;
  if (tip >= 0) {
    const b = BALL * broad;
    return [b - (b * cos(tip) - a * sin(tip)), b * sin(tip) + a * cos(tip) + high];
  }
  const h = HEEL * broad;
  return [-h + (h * cos(tip) + a * sin(tip)), -h * sin(tip) + a * cos(tip) + high];
}

/** Where a foot belongs under someone who stands. */
const under = (root: Body["root"], side: number, broad: number) => {
  const half = (TUNE.apart / 2) * broad * side;
  return { x: root.x + cos(root.yaw) * half, z: root.z - sin(root.yaw) * half };
};

function lift(foot: Foot, clock: number) {
  foot.down = false;
  foot.u = 0;
  foot.left = clock;
  [foot.fromX, foot.fromZ, foot.fromGround, foot.fromYaw, foot.fromTip] = [foot.x, foot.z, foot.ground, foot.yaw, foot.tip];
}

/**
 * One frame. `ground` tells how high the ground is at a spot. Works out the hips first,
 * then the feet, and bends the legs between them.
 */
export function stepBody(body: Body, w: Wish, ground: (x: number, z: number) => number, dt: number) {
  const { own, root, feet } = body;
  const here = ground(w.x, w.z);
  // Somewhere else all of a sudden: stand there.
  if (own.fresh || hypot(w.x - own.x, w.z - own.z) > 1.5 + hypot(w.vx, w.vz) * dt * 2) {
    Object.assign(root, { x: w.x, y: here + w.lift, z: w.z, yaw: w.facing });
    Object.assign(own.floor, spring(here));
    Object.assign(own.turn, spring());
    for (const s of [own.gain, own.bend]) Object.assign(s, spring());
    own.off.fill(0);
    own.offSpeed.fill(0);
    own.footOff.fill(0);
    for (const foot of feet) Object.assign(foot, createFoot(foot.side), under(root, foot.side, w.broad), { yaw: w.facing, ground: here });
    Object.assign(own, { vx: w.vx, vz: w.vz, airborne: false, state: w.state });
  }
  const jumped = own.fresh;
  own.fresh = false;
  own.x = w.x;
  own.z = w.z;
  own.time += dt;
  if (dt <= 0) return;

  const speed = hypot(w.vx, w.vz);
  const quick = clamp(speed / TUNE.sprint, 0, 1);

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
  const carried = Boolean(w.stage);
  const walking = !flying && !carried && (w.wants || speed > 1.5 || w.state === "pivot");
  const down = downOf(speed);
  const rate = rateOf(speed, w.state);
  if (flying && !own.airborne) own.airborne = true;
  if (!flying && own.airborne) {
    // Back on the ground: each foot stays where it touches, the front one first.
    own.airborne = false;
    const ahead = (f: Foot) => (f.x - w.x) * w.vx + (f.z - w.z) * w.vz;
    const first = ahead(feet[0]) >= ahead(feet[1]) ? 0 : 1;
    body.clock = first === 0 ? 0.02 : 0.52;
    for (const foot of feet) {
      foot.ground += foot.high;
      foot.high = 0;
      foot.down = true;
      foot.armed = true;
      foot.held = 0;
    }
    body.steps++;
  }
  if (walking) {
    if (own.state === "idle" || (own.state === "stop" && own.since > 0.1 && feet[0].down && feet[1].down)) {
      // Off from the foot that is further back.
      const back = (f: Foot) => (f.x - w.x) * -sin(w.facing) + (f.z - w.z) * -cos(w.facing);
      const first = back(feet[0]) <= back(feet[1]) - 0.01 ? 0 : 1;
      body.clock = part(down + 0.005 - first * 0.5);
      for (const foot of feet) foot.armed = true;
    }
    body.clock = part(body.clock + rate * dt);
  }
  own.since = own.state === w.state ? own.since + dt : 0;

  // ---- The pose, going on from whatever it was when something changes ----
  const { target, off, offSpeed, speed: moved } = own;
  const shown = body.pose;
  const switched = own.state !== w.state;
  wanted(body, w, speed, target);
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
  const wasFlying = own.state === "jump" || own.state === "fall" || own.state === "enter" || own.state === "leave" || own.state === "drive" || own.state === "sit";
  own.state = w.state;

  // ---- Leaning into speed and bends ----
  const [ax, az] = [(w.vx - own.vx) / dt, (w.vz - own.vz) / dt];
  own.vx = w.vx;
  own.vz = w.vz;
  const [fx, fz] = [-sin(root.yaw), -cos(root.yaw)];
  const gain = flying || carried ? 0 : clamp((ax * fx + az * fz) * TUNE.leanGain, -0.13, 0.13);
  const bend = flying || carried ? 0 : clamp(own.turn.speed * speed * TUNE.leanBend, -0.2, 0.2);
  follow(own.gain, gain, 0.16, dt);
  follow(own.bend, bend, 0.14, dt);

  // ---- Feet ----
  const { tall, broad } = w;
  const [dx, dz] = speed > 0.05 ? [w.vx / speed, w.vz / speed] : [fx, fz];
  const brake = w.wants ? 0 : TUNE.brake;
  // A foot in the air when someone stops comes down in its own time.
  own.pace += (speed - own.pace) * (1 - exp(-dt * 14));
  own.stride += ((walking ? 1 : 0) - own.stride) * (1 - exp(-dt * 14));
  for (const [i, foot] of feet.entries()) {
    const other = feet[1 - i]!;
    if (flying || carried) {
      // The clip holds the feet.
      let [x, y, z, tip] = [shown[i ? C.xL : C.xR]! * broad, shown[i ? C.yL : C.yR]!, shown[i ? C.zL : C.zR]! * broad, shown[i ? C.tipL : C.tipR]!];
      if (stage) {
        const step = stage.feet[i]!;
        [x, z] = inBody(stage, step[0], step[2]);
        [y, tip] = [step[1], step[3]];
      }
      const at = { x: w.x + cos(root.yaw) * x + sin(root.yaw) * z, z: w.z - sin(root.yaw) * x + cos(root.yaw) * z };
      const o = i * 5;
      const off5 = own.footOff;
      if (!wasFlying) {
        off5[o] = foot.x - at.x;
        off5[o + 1] = foot.z - at.z;
        off5[o + 2] = foot.ground + foot.high - (own.floor.at + w.lift + y);
        off5[o + 3] = wrap(foot.yaw - root.yaw);
        off5[o + 4] = foot.tip - tip;
      }
      const melt = exp(-dt * 13);
      for (let k = o; k < o + 5; k++) off5[k]! *= melt;
      foot.x = at.x + off5[o]!;
      foot.z = at.z + off5[o + 1]!;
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
    if (wasFlying && !foot.down) {
      // Set down from getting out: it stays where the clip left it.
      foot.down = true;
      foot.ground = ground(foot.x, foot.z);
    }
    const phase = part(body.clock + i * 0.5);
    const stand = under({ ...root, x: w.x, z: w.z }, foot.side, broad);
    if (foot.down) {
      foot.held += dt;
      foot.ground += (ground(foot.x, foot.z) - foot.ground) * (1 - exp(-dt * 32));
      foot.high *= exp(-dt * 30);
      const [gx, gz] = [foot.x - w.x, foot.z - w.z];
      const behind = -(gx * dx + gz * dz);
      const stretched = foot.spent || (hypot(gx, gz) > 0.62 * tall && behind > 0) || (hypot(gx, gz) > 0.5 * tall && behind > -0.25 && abs(wrap(foot.yaw - root.yaw)) > 1.25);
      let q = 0;
      if (walking) {
        if (phase < down * 0.9) foot.armed = true;
        q = phase < down ? phase / down : foot.armed ? 1 : 0;
        if (foot.held > 0.05 && ((foot.armed && phase >= down) || stretched || (abs(wrap(foot.yaw - root.yaw)) > 1.25 && other.down))) lift(foot, clamp(phase, down, max(down, 0.6)));
      } else {
        // Coming to rest: whichever foot is further off steps under the body, one at a time.
        const far = (f: Foot) => {
          const s = under({ ...root, x: w.x, z: w.z }, f.side, broad);
          return hypot(f.x - s.x, f.z - s.z) + abs(wrap(f.yaw - root.yaw)) * 0.16;
        };
        const mine = far(foot);
        if ((mine > TUNE.settle && other.down && mine >= far(other) && foot.held > 0.06) || (stretched && (other.down || speed > 2))) lift(foot, 0);
      }
      const goal = walking ? tipDown(q, speed) : 0;
      foot.tip += (goal - foot.tip) * (1 - exp(-dt * (walking ? 38 : 14)));
    }
    if (!foot.down) {
      const time = walking ? (1 - foot.left) / rate : TUNE.settleTime;
      foot.u = min(1, foot.u + dt / max(0.08, time));
      // Where the body will be when it lands, slowing down or not, and a bit ahead of that.
      const soon = (1 - foot.u) * time;
      const t = brake ? min(soon, speed / brake) : soon;
      const [run, then] = [speed * t - 0.5 * brake * t * t, max(0, speed - brake * t)];
      const reach = walking ? min(0.4 * tall, 0.44 * (down / rate) * then) : 0;
      const ahead = run + (brake ? min(reach, (then * then) / (2 * brake)) : reach);
      const [tx, tz] = [stand.x + dx * ahead, stand.z + dz * ahead];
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
      foot.yaw += wrap(root.yaw - foot.yaw) * share;
      const next = ground(tx, tz);
      // Up early and down late, and never in one jump when the kerb is only just reached.
      const level = mix(foot.fromGround, next, ramp(next > foot.fromGround ? 0 : 0.45, next > foot.fromGround ? 0.45 : 0.9, foot.u));
      foot.ground += (level - foot.ground) * (1 - exp(-dt * 32));
      foot.tip = tipUp(foot.u, mix(0.3, own.pace, own.stride), foot.fromTip);
      foot.high = mix(0.05 * sin(PI * foot.u), heightUp(foot.u, own.pace), own.stride);
      if (foot.u >= 1) {
        foot.down = true;
        foot.held = 0;
        foot.high = 0;
        foot.armed = !walking || phase < down;
        body.steps++;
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

  const [cy, sy] = [cos(root.yaw), sin(root.yaw)];
  /** Of each leg: the hip and the ankle inside the model. */
  let drop = 0;
  const legs = feet.map((foot, i) => {
    const hip = v1.set((i ? -1 : 1) * APART, HIP - REST[0]![1], 0).applyQuaternion(turns[B.hips]!).add(places[B.hips]!);
    const [h0, h1, h2] = [hip.x, hip.y, hip.z];
    const at = (tip: number): [number, number, number] => {
      const [fore, up] = ankle(tip, foot.high, tall, broad);
      const [x, z] = [foot.x - sin(foot.yaw) * fore - root.x, foot.z - cos(foot.yaw) * fore - root.z];
      return [(cy * x - sy * z) / broad, (foot.ground + up - root.y) / tall, (sy * x + cy * z) / broad];
    };
    const flat = (p: [number, number, number]) => hypot(p[0] - h0, p[2] - h2);
    let spot = at(foot.tip);
    foot.spent = false;
    // Too far behind: up on the toes, as far as that goes.
    if (foot.down && flat(spot) > 0.2 && spot[2] > h2) {
      const lacks = (p: [number, number, number]) => hypot(flat(p), h1 - TUNE.sink * 0.35 - p[1]) - LONGEST;
      if (lacks(spot) > 0) {
        let [a, b] = [foot.tip, 1.15];
        for (let n = 0; n < 7; n++) {
          const m = (a + b) / 2;
          if (lacks(at(m)) > 0) a = m;
          else b = m;
        }
        foot.spent = b > 1.1;
        foot.tip = min(b, foot.tip + dt * 9);
        spot = at(foot.tip);
      }
    }
    const across = min(flat(spot), LONGEST * 0.98);
    const highest = spot[1] + sqrt(LONGEST * LONGEST - across * across);
    // A foot in the air counts only as it leaves and as it arrives.
    const counts = foot.down ? 1 : flying || carried ? 0 : max(1 - ramp(0, 0.25, foot.u), ramp(0.6, 1, foot.u));
    drop = max(drop, (h1 - highest) * counts);
    return { h0, h1, h2, spot };
  });
  // Down at once, so that no leg is too short; up again by degrees.
  drop = max(min(drop, flying ? 0 : 0.34), jumped ? 0 : own.sunk * exp(-dt * 20));
  own.sunk = drop;
  places[B.hips]!.y -= drop;

  // ---- Upwards from the hips ----
  const chain = (bone: number, parent: number, bow: number, yaw: number, roll: number) => {
    const [a, b] = [REST[bone]!, REST[parent]!];
    places[bone]!.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]).applyQuaternion(turns[parent]!).add(places[parent]!);
    turns[bone]!.copy(turns[parent]!).multiply(bent(q2, bow, yaw, roll));
  };
  const [g, k] = [own.gain.at, own.bend.at];
  chain(B.spine, B.hips, shown[C.spineBow]! + g * 0.5, shown[C.spineYaw]!, shown[C.spineRoll]! + k * 0.4);
  chain(B.chest, B.spine, shown[C.chestBow]!, shown[C.chestYaw]! + k * 0.25, shown[C.chestRoll]! + k * 0.25);
  chain(B.head, B.chest, shown[C.headBow]! - g * 0.8, shown[C.headYaw]! + k * 0.6, shown[C.headRoll]! - k * 0.7);
  for (const side of [1, -1]) {
    const [upper, fore] = side > 0 ? [B.upperArmR, B.foreArmR] : [B.upperArmL, B.foreArmL];
    const [arm, out, twist, elbow] = side > 0 ? [C.armR, C.outR, C.twistR, C.elbowR] : [C.armL, C.outL, C.twistL, C.elbowL];
    const [a, b] = [REST[upper]!, REST[B.chest]!];
    places[upper]!.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]).applyQuaternion(turns[B.chest]!).add(places[B.chest]!);
    turns[upper]!.copy(turns[B.chest]!).multiply(q2.setFromAxisAngle(X, shown[arm]!)).multiply(q2.setFromAxisAngle(Z, shown[out]! * side)).multiply(q2.setFromAxisAngle(Y, shown[twist]! * side));
    const [c, d] = [REST[fore]!, REST[upper]!];
    places[fore]!.set(c[0] - d[0], c[1] - d[1], c[2] - d[2]).applyQuaternion(turns[upper]!).add(places[upper]!);
    turns[fore]!.copy(turns[upper]!).multiply(q2.setFromAxisAngle(X, max(0, shown[elbow]!)));
    hand(body, side > 0 ? 0 : 1, gripOf(stage, side > 0 ? 0 : 1), tall, broad);
  }

  // ---- Downwards: two bones between the hip and the ankle, the knee to the front ----
  for (const [i, { h0, h1, h2, spot }] of legs.entries()) {
    const foot = feet[i]!;
    const [thigh, shin, sole, toes] = i ? [B.thighL, B.shinL, B.footL, B.toesL] : [B.thighR, B.shinR, B.footR, B.toesR];
    const hip = places[thigh]!.set(h0, h1 - drop, h2);
    // A leg never folds so far that the ankle comes past the hip: the knee would not know where to point.
    const [ax, az] = [spot[0] - h0, spot[2] - h2];
    const lowest = hip.y - sqrt(max(0, FOLDED * FOLDED - ax * ax - az * az));
    const along = v1.set(spot[0], foot.down ? spot[1] : min(spot[1], lowest), spot[2]).sub(hip);
    const long = clamp(along.length(), 0.2, LONGEST);
    along.normalize();
    // Knees point between the body and the foot, a touch outward. With the foot right behind them, neither way.
    const yaw = sin(foot.yaw - root.yaw) * 0.6 - foot.side * 0.06 + shown[C.yaw]! * 0.5;
    const right = v2.set(cos(yaw), 0, -sin(yaw));
    // Square to the leg.
    right.addScaledVector(along, -right.dot(along)).normalize();
    const angle = acos(clamp((THIGH * THIGH + long * long - SHIN * SHIN) / (2 * THIGH * long), -1, 1));
    const upper = v3.copy(along).applyAxisAngle(right, angle);
    const knee = places[shin]!.copy(hip).addScaledVector(upper, THIGH);
    const end = places[sole]!.copy(hip).addScaledVector(along, long);
    const lower = new Vector3().copy(end).sub(knee).normalize();
    const straight = new Vector3().copy(upper);
    aim(turns[thigh]!, straight, right);
    aim(turns[shin]!, lower, right);
    const level = wrap(foot.yaw - root.yaw);
    turns[sole]!.setFromAxisAngle(Y, level).multiply(q1.setFromAxisAngle(X, -foot.tip));
    places[toes]!.set(0, -ANKLE, -BALL).applyQuaternion(turns[sole]!).add(end);
    // The toes stay flat while the heel comes up.
    const curl = foot.tip > 0 ? min(foot.tip, 0.9) * (foot.down ? 1 : 1 - ramp(0, 0.35, foot.u)) : 0;
    turns[toes]!.copy(turns[sole]!).multiply(q1.setFromAxisAngle(X, curl));
  }
}

// ---- Hands ----
const vec = ([x, y, z]: readonly [number, number, number]) => new Vector3(x, y, z);
/** Along the arm at rest, and how long its parts are. */
const ARM = [0, 1].map((i) => {
  const [upper, fore, palm] = [vec(REST[i ? B.upperArmL : B.upperArmR]!), vec(REST[i ? B.foreArmL : B.foreArmR]!), vec(HANDS_REST[i * 3]!)];
  const [a, b] = [fore.clone().sub(upper), palm.clone().sub(fore)];
  const back = (along: Vector3) => aim(new Quaternion(), along.clone().normalize(), new Vector3(1, 0, 0)).invert();
  return { upper: a.length(), fore: b.length(), upperBack: back(a), foreBack: back(b), wrist: b, long: a.length() + b.length() };
});
/** From the wrist to the middle of a fist. */
const FIST = 0.082;
const [h1, h2, h3, h4, h5, h6, h7] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [p1, p2] = [new Quaternion(), new Quaternion()];
const basis = new Matrix4();

/** Bends one arm so that its hand gets to the grip, and closes the fingers round it. */
function hand(body: Body, i: 0 | 1, grip: Grip | null, tall: number, broad: number) {
  const { places, turns, handPlaces, handTurns } = body;
  const [upper, fore] = i ? [B.upperArmL, B.foreArmL] : [B.upperArmR, B.foreArmR];
  const { upper: long, fore: short, upperBack, foreBack, wrist, long: whole } = ARM[i]!;
  const [shoulder, elbow] = [places[upper]!, places[fore]!];
  const hold = grip ? clamp(grip.hold, 0, 1) : 0;
  const at = h1.copy(wrist).applyQuaternion(turns[fore]!).add(elbow);
  if (grip && hold > 0.001) {
    const fist = h2.set(grip.x / broad, grip.y / tall, grip.z / broad);
    // The hand comes from where the elbow is, and that depends on the hand: twice is close enough.
    const pole = h3.set(i ? -0.62 : 0.62, -1, 0.35).normalize();
    const from = h4.copy(elbow).lerp(h5.copy(shoulder).addScaledVector(pole, long), hold);
    for (let n = 0; n < 2; n++) {
      const goal = h5.copy(fist).addScaledVector(h6.copy(fist).sub(from).normalize(), -FIST);
      goal.lerpVectors(at, goal, hold);
      const line = h6.copy(goal).sub(shoulder);
      const far = clamp(line.length(), 0.12, whole * 0.995);
      line.normalize();
      const out = h7.copy(pole).lerp(h3.copy(elbow).sub(shoulder).normalize(), 1 - hold);
      h3.set(i ? -0.62 : 0.62, -1, 0.35).normalize();
      out.addScaledVector(line, -out.dot(line)).normalize();
      const t = (long * long - short * short + far * far) / (2 * far);
      from.copy(shoulder).addScaledVector(line, t).addScaledVector(out, sqrt(max(0, long * long - t * t)));
      if (n) at.copy(shoulder).addScaledVector(line, far);
    }
    const [one, two] = [h5.copy(from).sub(shoulder).normalize(), h6.copy(at).sub(from).normalize()];
    const right = h7.crossVectors(one, two);
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    elbow.copy(from);
    turns[upper]!.copy(aim(p1, one, right)).multiply(upperBack);
    turns[fore]!.copy(aim(p1, two, right)).multiply(foreBack);
  }
  const palm = i * 3;
  handPlaces[palm]!.copy(at);
  handTurns[palm]!.copy(turns[fore]!);
  if (grip && hold > 0.001) {
    // Fingers point on along the arm; the thumb lies along what is held.
    const down = h5.set(grip.x / broad, grip.y / tall, grip.z / broad).sub(at).normalize();
    const back = h6.set(-grip.tx, -grip.ty, -grip.tz);
    back.addScaledVector(down, -back.dot(down)).normalize();
    const up = down.multiplyScalar(-1);
    basis.makeBasis(h7.crossVectors(up, back), up, back);
    handTurns[palm]!.slerp(p1.setFromRotationMatrix(basis), hold);
  }
  // Loose fingers are never quite straight.
  const close = mix(0.12, grip?.close ?? 0, hold) * (i ? 1 : -1);
  for (let k = 1; k < 3; k++) {
    const [own, before] = [HANDS_REST[palm + k]!, HANDS_REST[palm + k - 1]!];
    handPlaces[palm + k]!.set(own[0] - before[0], own[1] - before[1], own[2] - before[2]).applyQuaternion(handTurns[palm + k - 1]!).add(handPlaces[palm + k - 1]!);
    handTurns[palm + k]!.copy(handTurns[palm + k - 1]!).multiply(p2.setFromAxisAngle(Z, close * 1.45));
  }
}

/** Hands that just hang on, for scenes that only move the arms. */
export function looseHands(body: Body) {
  hand(body, 0, null, 1, 1);
  hand(body, 1, null, 1, 1);
}

/** The ball of a foot in the world, from its bone: the part that must not slide. */
export function ballOf(body: Body, side: 0 | 1, tall = 1, broad = 1) {
  const p = body.places[side ? B.toesL : B.toesR]!;
  const { x, y, z, yaw } = body.root;
  const [lx, lz] = [p.x * broad, p.z * broad];
  return { x: x + cos(yaw) * lx + sin(yaw) * lz, y: y + p.y * tall, z: z - sin(yaw) * lx + cos(yaw) * lz };
}
