// The player's hands, finger by finger. body.ts says where each wrist is and how the palm is
// turned; this closes four fingers round whatever lies in the palm and brings the thumb
// against them from the other side, so that nothing goes through anything. Modelled by
// scripts/blender/hand.py. Plain maths; Player.tsx draws it.
import { BufferAttribute, BufferGeometry, Matrix4, Quaternion, Vector2, Vector3 } from "three";
import model from "./hand.json" with { type: "json" };

const { atan2, asin, cos, sin, hypot, min, max, PI } = Math;

/** Something round in the hand, or the rounded edge of something flat: how thick, how far from the middle of the palm, and how far from the wrist. */
export interface Thing {
  r: number; out: number; down: number;
  /** Something flat that goes on beyond the tips: they press on it and do not hook round it. */
  flat?: boolean;
}
/** From the middle of the palm to its skin. */
export const PALM = 0.0138;
/** A bar, a bottle or a handle that lies in the closed hand. */
export const round = (r: number): Thing => ({ r, out: r + PALM, down: 0.079 + max(0, r - 0.036) * 1.6 });
/** Something thin between the tips of thumb and fingers. */
export const PINCH: Thing = { r: 0.004, out: 0.05, down: 0.108 };
/** Something flat between the pads, which hangs or stands out beyond the tips. */
export const flat = (r: number): Thing => ({ r, out: 0.027 + r, down: 0.116, flat: true });

const DIGITS = model.digits.map(({ at, way, pad, parts, thick }) => {
  const [root, along, inner] = [new Vector3(...(at as [number, number, number])), new Vector3(...(way as [number, number, number])), new Vector3(...(pad as [number, number, number]))];
  const joints = [root.clone()];
  for (const part of parts) joints.push(joints.at(-1)!.clone().addScaledVector(along, part));
  return { root, along, inner, parts, thick, joints, back: turnTo(new Quaternion(), along, inner).invert() };
});
/** The palm, then three to a digit, the thumb first. */
export const HAND_BONES = 1 + DIGITS.length * 3;

const [e1, e2, e3, m1] = [new Vector3(), new Vector3(), new Vector3(), new Matrix4()];
/** The turn that takes -y to `along` and -x as near to `inner` as it goes. */
function turnTo(into: Quaternion, along: Vector3, inner: Vector3): Quaternion {
  const [x, y, z, m] = [new Vector3(), new Vector3(), new Vector3(), new Matrix4()];
  y.copy(along).negate().normalize();
  x.copy(inner).negate().addScaledVector(y, inner.dot(y)).normalize();
  z.crossVectors(x, y);
  return into.setFromRotationMatrix(m.makeBasis(x, y, z));
}

/** Most that each joint of a finger bends. */
const MOST = [1.5, 1.75, 1.15];
const LOOSE = [[0.12, 0.2, 0.16], [0.14, 0.28, 0.18], [0.2, 0.34, 0.2], [0.26, 0.38, 0.22], [0.32, 0.4, 0.24]] as const;

/** How far the thumb leans to the front, joint by joint: free, against something thick, and straight across from the fingers to pinch something thin. */
const LEAN = { free: [0.644, 0.62, 0.6], held: [0.62, 0.2, 0.02], pinch: [0.1, -0.06, -0.12] };
/** Thinner than this lies between the tips, and is not in the fist. */
const THIN = 0.0155;
const leanOf = ({ r, flat: pressed }: Thing) => (pressed || r < THIN ? LEAN.pinch : LEAN.held);

/** Bends a finger so that its pad comes to lie at `u`, `v`: the first joint, and the other two together. */
function curl({ root, parts }: (typeof DIGITS)[number], u: number, v: number): number[] {
  let [best, angles] = [Infinity, [0, 0, 0]];
  for (let a = 0; a <= 1.35; a += 0.045)
    for (let b = 0.1; b <= 1.7; b += 0.045) {
      const now = [a, a + b, a + b * 1.6];
      let [x, y] = [-root.x, -root.y];
      parts.forEach((part, k) => ((x += sin(now[k]!) * part), (y += cos(now[k]!) * part)));
      const off = hypot(x - u, y - v);
      if (off < best) [best, angles] = [off, now];
    }
  return angles;
}
const known = new Map<string, number[][]>();
/** The same as `lay`, worked out once for each thing. The thumb has three more numbers: how far each joint leans. */
export function wrap(thing: Thing): number[][] {
  const key = `${thing.r} ${thing.out} ${thing.down} ${thing.flat ?? ""}`;
  let angles = known.get(key);
  if (!angles) known.set(key, (angles = lay(thing)));
  return angles;
}

/** The angles, each from straight on, that lay every digit round this thing. A finger is a chain of straight parts, and each lies against it if it can. */
function lay(thing: Thing): number[][] {
  const { r, out, down, flat: pressed } = thing;
  const lean = leanOf(thing);
  return DIGITS.map((finger, digit) => {
    const { root, parts, thick } = finger;
    // Something thin: the pads meet the thumb from the other side.
    if (digit && !pressed && r < THIN) return curl(finger, out + (r + thick[3]!) * 0.94, down + (r + thick[3]!) * 0.34);
    // Seen from the front of the hand: u to the inside of the palm, v towards the tips.
    let [u, v] = [-root.x, -root.y];
    // The thumb comes from the side of the wrist, the fingers go round the far side.
    const way = digit === 0 ? 1 : -1;
    let heading = digit === 0 ? 0.42 : 0;
    const bends = parts.map((full, k) => {
      // What leans to the front is shorter seen from here.
      const part = digit === 0 ? full * cos(lean[k]!) : full;
      const [toU, toV] = [out - u, down - v];
      const far = hypot(toU, toV);
      const round = r + (thick[k]! + thick[k + 1]!) / 2;
      let goal = atan2(toU, toV) + way * asin(min(1, round / far));
      // Past it already: hook round it.
      while (goal - heading > PI) goal -= 2 * PI;
      while (goal - heading < -PI) goal += 2 * PI;
      const bend = digit === 0 ? max(k === 0 ? -0.5 : -1.15, min(k === 0 ? 0.95 : 0.2, goal - heading)) : max(0, min(pressed && k ? 0.3 : MOST[k]!, goal - heading));
      heading += bend;
      u += sin(heading) * part;
      v += cos(heading) * part;
      return heading;
    });
    return digit === 0 ? [...bends, ...lean] : bends;
  });
}
/** The bar that a grip means when it only says how far the fingers close. */
export const barOf = (close: number): Thing => round(0.012 + 0.03 * max(0, 0.95 - close));
/** Relaxed, or closed round a bar as far as `close` says, for grips that name nothing in particular. */
export function closed(close: number): number[][] {
  if (close > 0.4) return wrap(barOf(close));
  const more = max(0, close - 0.1) * 1.4;
  return LOOSE.map(([a, b, c], digit) => (digit === 0 ? [0.42, 0.36, 0.3, ...LEAN.free] : [a + more, a + b + more * 2, a + b + c + more * 2.6]));
}

/**
 * Places every bone. `angles` are those of `wrap` or `closed`, `firm` is 1 with the thumb
 * against something. `wrist` and `turn` are those of the palm; `side` 1 is the left hand.
 */
export function poseHand(bones: readonly Matrix4[], side: 0 | 1, wrist: Vector3, turn: Quaternion, angles: readonly number[][], firm: number, size = 1) {
  const palm = m1.compose(wrist, turn, e1.setScalar(size));
  bones[0]!.copy(palm);
  DIGITS.forEach(({ joints, parts, back, along }, digit) => {
    const at = e2.copy(joints[0]!);
    // Fingers keep a bit of their spread.
    const spread = along.z * (1 - 0.5 * firm);
    for (let k = 0; k < 3; k++) {
      const heading = angles[digit]![k]!;
      const lean = digit === 0 ? angles[0]![3 + k]! : 0;
      const way = new Vector3(-sin(heading) * cos(lean), -cos(heading) * cos(lean), digit === 0 ? -sin(lean) : spread * cos(heading)).normalize();
      // Fingers touch with their inside. The thumb turns its pad towards what it holds.
      const inner = digit === 0 ? e3.set(cos(heading) * (0.35 - 1.35 * firm) - (1 - firm), sin(heading) * -(0.35 - 1.35 * firm), 0.95 * (1 - firm) + 0.25 * firm) : e3.set(-cos(heading), sin(heading), 0);
      const q = turnTo(new Quaternion(), way, inner).multiply(back);
      const from = joints[k]!;
      const bone = bones[1 + digit * 3 + k]!;
      bone.makeRotationFromQuaternion(q);
      bone.setPosition(at.clone().sub(from.clone().applyQuaternion(q)));
      bone.premultiply(palm);
      at.addScaledVector(way, parts[k]!);
    }
  });
  // The left one is the right one in a mirror, but its palm turns as it is told.
  if (side) {
    const mirror = new Matrix4().makeScale(-1, 1, 1);
    const flip = new Matrix4().copy(palm).multiply(mirror).multiply(palm.clone().invert());
    for (const bone of bones) bone.premultiply(flip).multiply(mirror);
  }
}

/** The end of a digit, seen from the wrist of the right hand: 0 is the thumb. For tests, and for what lies between the tips. */
export function tipOf(angles: readonly number[][], digit: number): Vector2 {
  const { root, parts } = DIGITS[digit]!;
  const at = new Vector2(-root.x, -root.y);
  parts.forEach((part, k) => at.add(new Vector2(sin(angles[digit]![k]!), cos(angles[digit]![k]!)).multiplyScalar(part)));
  return at;
}
/** Every joint and end of a digit in that same plane, with its thickness there. */
export function chainOf(angles: readonly number[][], digit: number): { u: number; v: number; r: number }[] {
  const { root, parts, thick } = DIGITS[digit]!;
  let [u, v] = [-root.x, -root.y];
  return [{ u, v, r: thick[0]! }, ...parts.map((part, k) => ((u += sin(angles[digit]![k]!) * part), (v += cos(angles[digit]![k]!) * part), { u, v, r: thick[k + 1]! }))];
}

const bytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
/** One hand, seen from its wrist. */
export function handShape(side: 0 | 1): BufferGeometry {
  const shape = new BufferGeometry();
  const mirror = side ? -1 : 1;
  const spots = Float32Array.from(new Int16Array(bytes(model.spots).buffer), (v, i) => (v / 150000) * (i % 3 === 0 ? mirror : 1));
  const normals = Float32Array.from(new Int8Array(bytes(model.normals).buffer), (v, i) => (v / 127) * (i % 3 === 0 ? mirror : 1));
  const [pairs, shares] = [bytes(model.bones), bytes(model.shares)];
  const [index, weight] = [new Uint16Array(model.count * 4), new Float32Array(model.count * 4)];
  for (let i = 0; i < model.count; i++) {
    index.set([pairs[i * 2]!, pairs[i * 2 + 1]!, 0, 0], i * 4);
    weight.set([1 - shares[i]! / 255, shares[i]! / 255, 0, 0], i * 4);
  }
  const faces = new Uint16Array(bytes(model.index).buffer);
  if (side) for (let i = 0; i < faces.length; i += 3) [faces[i + 1], faces[i + 2]] = [faces[i + 2]!, faces[i + 1]!];
  shape.setAttribute("position", new BufferAttribute(spots, 3));
  shape.setAttribute("normal", new BufferAttribute(normals, 3));
  shape.setAttribute("tint", new BufferAttribute(Float32Array.from(bytes(model.tints), (v) => v / 100), 3));
  shape.setAttribute("shine", new BufferAttribute(Float32Array.from(bytes(model.shine)), 1));
  shape.setAttribute("skinIndex", new BufferAttribute(index, 4));
  shape.setAttribute("skinWeight", new BufferAttribute(weight, 4));
  shape.setIndex(new BufferAttribute(faces, 1));
  return shape;
}
