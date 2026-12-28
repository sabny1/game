// How a passenger moves: waits, walks to the motorbike, gets on behind the rider, sits, gets off.
// Hips, hands and feet go where they are told, and knees and elbows bend to fit. Works for the
// people of the town and for the player alike: both have the bones of game/body.ts.
import { Euler, Quaternion, Vector3 } from "three";
import { BONES, HANDS_REST, REST } from "../game/body.ts";

export type V3 = readonly [x: number, y: number, z: number];
export interface Pose {
  /** Middle of the hips, and where they point: 0 is ahead, along -z. */
  hip: V3;
  yaw: number;
  /** Radians the back leans forward, and the head looks up from there and aside. */
  bow: number;
  nod: number;
  look: number;
  /** Ankles and wrists, the right one first. */
  feet: readonly [V3, V3];
  /** Heels up. */
  tips: readonly [number, number];
  hands: readonly [V3, V3];
}
export interface Bones {
  places: readonly Vector3[];
  turns: readonly Quaternion[];
}

const B = Object.fromEntries(BONES.map((name, i) => [name, i])) as Record<(typeof BONES)[number], number>;
const rest = REST.map((at) => new Vector3(...at));
const WRIST = new Vector3(...HANDS_REST[0]!);
const between = (a: number, b: number) => rest[b]!.clone().sub(rest[a]!);
const UP = { spine: between(B.hips, B.spine), chest: between(B.spine, B.chest), head: between(B.chest, B.head) };
const SIDES = ([["R", 1], ["L", -1]] as const).map(([end, side]) => {
  const [thigh, shin, foot, toes, upper, fore] = [B[`thigh${end}`], B[`shin${end}`], B[`foot${end}`], B[`toes${end}`], B[`upperArm${end}`], B[`foreArm${end}`]];
  const wrist = new Vector3(WRIST.x * side, WRIST.y, WRIST.z);
  return {
    side, thigh, shin, foot, toes, upper, fore,
    fromHips: between(B.hips, thigh), fromChest: between(B.chest, upper), toToes: between(foot, toes),
    leg: [between(thigh, shin), between(shin, foot)] as const,
    arm: [between(upper, fore), wrist.sub(rest[fore]!)] as const,
  };
});

const euler = new Euler(0, 0, 0, "YXZ");
const turned = (into: Quaternion, pitch: number, yaw: number, roll = 0) => into.setFromEuler(euler.set(pitch, yaw, roll));
const v = () => new Vector3();
const q = () => new Quaternion();
const [hips, spine, chest, from, to, way, pole, joint, dir, was] = [v(), v(), v(), v(), v(), v(), v(), v(), v(), v()];
const [qHips, qSpine, qChest, qLook] = [q(), q(), q(), q()];

/** Points `turn` so that something that hangs along `along` at rest, on a body turned by `body`, goes the way of `dir`. */
function aim(turn: Quaternion, body: Quaternion, along: Vector3, towards: Vector3) {
  was.copy(along).applyQuaternion(body).normalize();
  turn.setFromUnitVectors(was, towards).multiply(body);
}
/** Two bones from `from` to `to`, with the joint between them towards `pole`. */
function limb(bones: Bones, [first, second]: readonly [number, number], [a, b]: readonly [Vector3, Vector3], body: Quaternion) {
  const [la, lb] = [a.length(), b.length()];
  way.copy(to).sub(from);
  const far = Math.max(Math.abs(la - lb) + 0.01, Math.min((la + lb) * 0.995, way.length()));
  way.normalize();
  const along = (la * la - lb * lb + far * far) / (2 * far);
  pole.addScaledVector(way, -pole.dot(way)).normalize();
  joint.copy(from).addScaledVector(way, along).addScaledVector(pole, Math.sqrt(Math.max(0, la * la - along * along)));
  bones.places[first]!.copy(from);
  aim(bones.turns[first]!, body, a, dir.copy(joint).sub(from).normalize());
  bones.places[second]!.copy(joint);
  to.copy(from).addScaledVector(way, far);
  aim(bones.turns[second]!, bones.turns[first]!, b, dir.copy(to).sub(joint).normalize());
}

/** Lays the bones the way a pose says. */
export function lay(bones: Bones, pose: Pose) {
  const { places, turns } = bones;
  hips.set(...pose.hip);
  turned(qHips, -pose.bow * 0.35, pose.yaw);
  turned(qSpine, -pose.bow * 0.7, pose.yaw);
  turned(qChest, -pose.bow, pose.yaw);
  turned(qLook, pose.nod - pose.bow * 0.35, pose.yaw + pose.look);
  spine.copy(UP.spine).applyQuaternion(qHips).add(hips);
  chest.copy(UP.chest).applyQuaternion(qSpine).add(spine);
  places[B.hips]!.copy(hips);
  turns[B.hips]!.copy(qHips);
  places[B.spine]!.copy(spine);
  turns[B.spine]!.copy(qSpine);
  places[B.chest]!.copy(chest);
  turns[B.chest]!.copy(qChest);
  places[B.head]!.copy(UP.head).applyQuaternion(qChest).add(chest);
  turns[B.head]!.copy(qLook);
  SIDES.forEach((s, i) => {
    from.copy(s.fromHips).applyQuaternion(qHips).add(hips);
    to.set(...pose.feet[i]!);
    // Knees point ahead and a little out.
    pole.set(s.side * 0.22 * Math.cos(pose.yaw) - Math.sin(pose.yaw), 0.12, -Math.cos(pose.yaw) - s.side * 0.22 * Math.sin(pose.yaw));
    limb(bones, [s.thigh, s.shin], s.leg, qHips);
    places[s.foot]!.copy(to);
    turned(turns[s.foot]!, -pose.tips[i]!, pose.yaw);
    places[s.toes]!.copy(s.toToes).applyQuaternion(turns[s.foot]!).add(to);
    turned(turns[s.toes]!, -pose.tips[i]! * 0.35, pose.yaw);

    from.copy(s.fromChest).applyQuaternion(qChest).add(chest);
    to.set(...pose.hands[i]!);
    // Elbows hang down, behind and beside.
    pole.set(s.side * 0.55, -0.8, 0.5).applyQuaternion(qChest);
    limb(bones, [s.upper, s.fore], s.arm, qChest);
  });
}

const AXIS = new Vector3(0, 0, 1);
/** Leans the whole body over, as the motorbike under it does. */
export function tilt({ places, turns }: Bones, roll: number) {
  qLook.setFromAxisAngle(AXIS, roll);
  for (const at of places) at.applyQuaternion(qLook);
  for (const turn of turns) turn.premultiply(qLook);
}

/** Hands of the player follow the arm they hang on. */
export function layHands(bones: Bones, handPlaces: readonly Vector3[], handTurns: readonly Quaternion[]) {
  HANDS_REST.forEach((at, i) => {
    const fore = i < 3 ? B.foreArmR : B.foreArmL;
    handPlaces[i]!.set(...at).sub(rest[fore]!).applyQuaternion(bones.turns[fore]!).add(bones.places[fore]!);
    handTurns[i]!.copy(bones.turns[fore]!);
  });
}

// ---- On foot ----

const ANKLE = 0.085;
/** Metres that one foot carries, and how much of each step it is on the ground. */
const [STEP, DOWN] = [0.54, 0.6];
/** Metres for both feet. */
export const CYCLE = STEP / DOWN;
const ramp = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function step(phase: number, side: number, much: number): { at: V3; tip: number } {
  const t = ((phase % 1) + 1) % 1;
  const reach = (STEP / 2) * much;
  if (t < DOWN) return { at: [side * 0.09, ANKLE + 0.045 * ramp(0.72, 1, t / DOWN) * much, -reach + 2 * reach * (t / DOWN)], tip: 0.42 * ramp(0.7, 1, t / DOWN) * much };
  const u = (t - DOWN) / (1 - DOWN);
  return { at: [side * 0.085, ANKLE + (0.045 * (1 - u) + 0.085 * Math.sin(Math.PI * u)) * much, reach - 2 * reach * ramp(-0.1, 1.05, u)], tip: (0.42 * (1 - ramp(0, 0.5, u)) - 0.2 * ramp(0.6, 1, u)) * much };
}
export interface Walk {
  /** Metres walked. */
  far: number;
  /** 0 stands, 1 walks. */
  much: number;
  time: number;
  /** 1 with a hand up to be seen. */
  wave: number;
  look: number;
}
/** Standing or walking on flat ground, looking along -z. */
export function onFoot({ far, much, time, wave, look }: Walk): Pose {
  const phase = far / CYCLE;
  const [right, left] = [step(phase, 1, much), step(phase + 0.5, -1, much)];
  const breath = Math.sin(time * 1.9);
  // Standing, the weight goes slowly from one leg to the other.
  const lazy = Math.sin(time * 0.55) * 0.022 * (1 - much);
  const swing = Math.sin(phase * Math.PI * 2 + 0.35) * 0.17 * much;
  const hang = (side: number): V3 => [side * (0.235 + 0.01 * breath) + lazy, 0.885 + Math.abs(swing) * 0.12, -0.03 + side * swing];
  const [x, y, z] = hang(1);
  const up: V3 = [0.36 + Math.sin(time * 6.5) * 0.09, 1.72, -0.2];
  // Up past the chest, not through it.
  const w = ramp(0, 1, wave);
  const arc = Math.sin(Math.PI * w) * 0.14;
  return {
    hip: [lazy, 0.94 - 0.036 * much - 0.012 * Math.cos((phase - 0.05) * Math.PI * 4) * much, 0],
    yaw: Math.sin(phase * Math.PI * 2) * 0.05 * much,
    bow: 0.035 * much + 0.01 * breath,
    nod: 0.02 * breath,
    look,
    feet: [right.at, left.at],
    tips: [right.tip, left.tip],
    hands: [[x + (up[0] - x) * w + arc * 0.6, y + (up[1] - y) * w, z + (up[2] - z) * w - arc], hang(-1)],
  };
}

// ---- Behind the rider ----

/** Of a motorbike: where its rider's hips are, over the ground and behind the middle. */
export interface Saddle {
  high: number;
  back: number;
}
/** Metres between the two, and how far beside the motorbike one stands before getting on. */
const [BEHIND, OUT] = [0.33, 0.66];
export const besideOf = ({ back }: Saddle) => ({ out: OUT, back: back + BEHIND + 0.03 });
/** Which way one looks there, from where the motorbike points. */
export const TURNED = 1.05;

type Key = readonly [u: number, hipX: number, hipY: number, hipZ: number, yaw: number, bow: number, ox: number, oy: number, oz: number, nx: number, ny: number, nz: number, hold: number];
/** Got on from the right: `o` is the foot over the seat, `n` the one that stays near. */
const KEYS: readonly Key[] = [
  [0, 0.66, 0.94, 0.03, 1.05, 0.03, 0.615, ANKLE, 0.108, 0.705, ANKLE, -0.048, 0],
  [0.2, 0.58, 0.93, 0.03, 0.8, 0.12, 0.61, ANKLE, 0.108, 0.42, 0.32, -0.03, 0.6],
  [0.36, 0.42, 0.99, 0.03, 0.45, 0.24, 0.57, 0.14, 0.14, 0.25, 0.36, -0.05, 1],
  [0.54, 0.24, 1.17, 0.05, 0.15, 0.3, 0.44, 0.62, 0.41, 0.25, 0.36, -0.05, 1],
  [0.7, 0.1, 1.2, 0.05, 0, 0.3, -0.02, 1.06, 0.47, 0.25, 0.36, -0.05, 1],
  [0.86, 0.02, 1.08, 0.02, 0, 0.2, -0.34, 0.66, 0.13, 0.25, 0.36, -0.05, 1],
  [1, 0, 0.97, 0, 0, 0.1, -0.25, 0.36, -0.05, 0.25, 0.36, -0.05, 1],
];
/** A smooth line through the numbers of all keys. */
function through(u: number, column: number): number {
  let i = 0;
  while (i < KEYS.length - 2 && u > KEYS[i + 1]![0]) i++;
  const [a, b] = [KEYS[i]!, KEYS[i + 1]!];
  const [before, after] = [KEYS[i - 1] ?? a, KEYS[i + 2] ?? b];
  const span = b[0] - a[0];
  const t = Math.max(0, Math.min(1, (u - a[0]) / span));
  const slope = (p: Key, q: Key) => (q === p ? 0 : (q[column]! - p[column]!) / (q[0] - p[0]));
  const [m, n] = [i === 0 ? 0 : slope(before, b) * span, i + 2 >= KEYS.length ? 0 : slope(a, after) * span];
  const [t2, t3] = [t * t, t * t * t];
  return (2 * t3 - 3 * t2 + 1) * a[column]! + (t3 - 2 * t2 + t) * m + (3 * t2 - 2 * t3) * b[column]! + (t3 - t2) * n;
}

/**
 * Getting on, `u` from 0 beside the motorbike to 1 in the seat, as seen from the motorbike. `side` is 1
 * for its right. `floor` is how much higher the ground is there than under the wheels. `sway` leans in
 * the seat, `look` turns the head.
 */
export function astride(u: number, side: 1 | -1, { high, back }: Saddle, { floor = 0, sway = 0, bump = 0, look = 0 } = {}): Pose {
  const [hipX, hipY, hipZ, yaw, bow, ox, oy, oz, nx, ny, nz, hold] = Array.from({ length: 12 }, (_, i) => through(u, i + 1)) as [number, number, number, number, number, number, number, number, number, number, number, number];
  // The keys were made for a seat of 0.88 m, and count from it.
  const near = ramp(0.2, 0.8, u);
  const up = (high - 0.88) * near + floor * (1 - ramp(0, 0.4, u));
  const z = (v: number) => v + back + BEHIND;
  const low = floor * (1 - ramp(0, 0.4, u));
  const over: V3 = [ox * side, oy + low + (high - 0.88) * ramp(0.5, 0.7, u) * (1 - ramp(0.8, 1, u)), z(oz)];
  const stays: V3 = [nx * side, ny + floor * (1 - ramp(0, 0.2, u)), z(nz)];
  const hip: V3 = [hipX * side + sway * 0.05 * near, hipY + up + bump * near, z(hipZ)];
  // Hands: beside the body at first, then on the rider's shoulders, and round the waist once seated.
  const seated = ramp(0.84, 1, u);
  const hands = ([1, -1] as const).map((s): V3 => {
    const [c, n] = [Math.cos(yaw * side), Math.sin(yaw * side)];
    const hang: V3 = [hip[0] + c * s * 0.24, 0.885 + low, hip[2] - n * s * 0.24];
    const shoulder: V3 = [s * 0.17, high + 0.5, back + 0.06];
    const waist: V3 = [s * 0.185, high + 0.17 + bump * 0.6, back - 0.02];
    const t = ramp(0, 1, hold);
    return [0, 1, 2].map((k) => hang[k]! + (shoulder[k]! + (waist[k]! - shoulder[k]!) * seated - hang[k]!) * t) as never;
  });
  const feet = side === 1 ? ([stays, over] as const) : ([over, stays] as const);
  return { hip, yaw: yaw * side, bow, nod: 0.06, look, feet, tips: [0, 0], hands: hands as never };
}
