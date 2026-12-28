// Mouths that open.
// The faces have lips but no gap between them, and no bone for the jaw. Every head comes from one mould
// (scripts/blender/face.py), so the line between the lips is always in the same place. It is cut open there,
// and the shader turns whatever hangs on the jaw. Behind it are teeth and a dark hollow.

import * as THREE from "three";
import { lit } from "./lamp.ts";
import type { Lips } from "./lips.ts";
import { withBones } from "../../game/people.ts";

/** What a mouth does now: x is how far the jaw is down, 0 to 1; y is -1 for "oo" to 1 for "ee". */
export type MouthNow = THREE.Vector2;
interface Mouth {
  value: MouthNow;
  inside?: THREE.Object3D;
}
const mouths = new WeakMap<THREE.Skeleton, Mouth>();
export function mouthOf(skeleton: THREE.Skeleton): Mouth {
  let mouth = mouths.get(skeleton);
  if (!mouth) mouths.set(skeleton, (mouth = { value: new THREE.Vector2() }));
  return mouth;
}
export function setMouth(skeleton: THREE.Skeleton, { open, wide }: Lips) {
  const mouth = mouthOf(skeleton);
  mouth.value.set(open, wide);
  if (mouth.inside) mouth.inside.visible = open > 0.015;
}

const { lerp, smoothstep } = THREE.MathUtils;
/** From the middle of the mouth to its corner, and how high the chin is. */
const [HALF, CHIN] = [0.0225, 1.475];
/** How far the jaw turns at most, and about where. */
const [TURN, HINGE] = [0.17, { y: 1.55, z: 0.005 }];
/** The line between the lips. `smile` is as in face.py. */
const lineAt = (x: number, smile: number) => CHIN + 0.0469 + (0.0018 + 0.003 * smile) * Math.min(1, Math.abs(x) / HALF) ** 2;

/** How much a place on a face goes with the jaw, up with the upper lip, sideways, and forward. `side` is 1 above the cut and -1 below it. */
export function mouthWeights(x: number, y: number, z: number, side: 1 | -1, smile = 0): [number, number, number, number] {
  const [front, wide] = [-z, Math.abs(x)];
  const down = lineAt(x, smile) - y;
  const gap = wide < HALF ? (1 - (wide / HALF) ** 2) ** 0.6 : 0;
  // Past the corners there is no cut, and the cheek is drawn along instead.
  const beyond = smoothstep(wide, HALF * 0.9, HALF + 0.016);
  const own = side < 0 ? gap : 0;
  const base = smoothstep(down, -0.014 * beyond, 0.022);
  // The corners come down a little too, with the ends of the upper lip, or it would be a grin.
  const drawn = 0.34 * Math.min(1, wide / HALF) ** 3 * Math.exp(-((Math.max(0, wide - HALF) / 0.012) ** 2)) * Math.exp(-((Math.min(0, down) / 0.012) ** 2));
  const lower = own + (1 - own) * base;
  const jaw = (lower + (1 - lower) * drawn) * smoothstep(front, -0.005, 0.045) * (1 - smoothstep(wide, 0.048, 0.066)) * smoothstep(y, 1.425, 1.468);
  const face = smoothstep(front, 0.03, 0.06);
  const near = (range: number) => Math.exp(-((down / range) ** 2));
  return [
    jaw,
    side > 0 ? gap * Math.exp(-Math.max(0, -down) / 0.007) * face : 0,
    Math.sign(x) * Math.min(1, wide / HALF) * Math.exp(-((Math.max(0, wide - HALF) / 0.014) ** 2)) * near(0.014) * face,
    near(0.01) * (1 - smoothstep(wide, HALF, HALF + 0.01)) * face,
  ];
}
/** The same sums as in the shader below, for tests. */
export function moved([x, y, z]: readonly [number, number, number], [jaw, up, side, out]: readonly number[], open: number, wide: number): [number, number, number] {
  const a = open * TURN * jaw!;
  const [dy, dz] = [y - HINGE.y, z - HINGE.z];
  const tall = HINGE.y + dy * Math.cos(a) + dz * Math.sin(a);
  const deep = HINGE.z + dz * Math.cos(a) - dy * Math.sin(a);
  return [x + side! * wide * (wide < 0 ? 0.0085 : 0.005), tall + up! * (open * 0.0034 + Math.min(1, open * 4) * Math.max(0, -wide) * 0.0022) + Math.abs(side!) * Math.max(0, wide) * 0.002, deep - out! * Math.max(0, -wide) * 0.0065];
}
const HEAD = /* glsl */ `attribute vec4 jaw;\nuniform vec2 mouth;\nvarying vec3 spot;`;
const MOVE = /* glsl */ `{
  float a = mouth.x * ${TURN.toFixed(3)} * jaw.x;
  vec2 d = transformed.yz - vec2(${HINGE.y.toFixed(3)}, ${HINGE.z.toFixed(3)});
  transformed.y += d.x * (cos(a) - 1.0) + d.y * sin(a) + jaw.y * (mouth.x * 0.0034 + min(1.0, mouth.x * 4.0) * max(0.0, -mouth.y) * 0.0022) + abs(jaw.z) * max(0.0, mouth.y) * 0.002;
  transformed.z += d.y * (cos(a) - 1.0) - d.x * sin(a) - jaw.w * max(0.0, -mouth.y) * 0.0065;
  transformed.x += jaw.z * mouth.y * (mouth.y < 0.0 ? 0.0085 : 0.005);
}`;
/** Makes a material move the faces it is on. */
export function talking<T extends THREE.Material>(material: T, mouth: { value: MouthNow }, skin = true): T {
  const [compile, key] = [material.onBeforeCompile, material.customProgramCacheKey()];
  material.onBeforeCompile = (shader, gl) => {
    compile.call(material, shader, gl);
    shader.uniforms.mouth = mouth;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>\n${HEAD}`).replace("#include <begin_vertex>", `#include <begin_vertex>\n${MOVE}\nspot = position;`);
    // Between open lips one sees the back of the cheeks, where it is dark.
    if (skin) shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 spot;").replace("#include <opaque_fragment>", "if (!gl_FrontFacing && spot.y > 1.44 && spot.y < 1.6 && spot.z < 0.03 && abs(spot.x) < 0.072) outgoingLight *= 0.04;\n#include <opaque_fragment>");
    // Rounded lips cover the teeth and leave them in the dark.
    else shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec2 mouth;").replace("#include <opaque_fragment>", "outgoingLight *= 1.0 - 0.85 * max(0.0, -mouth.y);\n#include <opaque_fragment>");
  };
  material.customProgramCacheKey = () => `${key}talks${skin}`;
  return material;
}

type Corner = number[];
const between = (a: Corner, b: Corner, u: number): Corner => a.map((v, i) => lerp(v, b[i]!, u));
/** Cuts the lips of a figure apart. Gives nothing if it has no face, like a shirt. */
export function cutMouth(shape: THREE.BufferGeometry, smile = 0): THREE.BufferGeometry | null {
  const names = Object.keys(shape.attributes).sort((a, b) => Number(b === "position") - Number(a === "position"));
  const all = names.map((name) => shape.getAttribute(name));
  const count = shape.index ? shape.index.count : all[0]!.count;
  const index = (k: number) => (shape.index ? shape.index.getX(k) : k);
  const kept = new Map<number, Corner>();
  const corner = (i: number): Corner => {
    const made = kept.get(i) ?? all.flatMap((of) => Array.from({ length: of.itemSize }, (_, n) => of.getComponent(i, n)));
    kept.set(i, made);
    return made;
  };
  let faces: Corner[][] = [];
  /** Corners of everything that is not near a mouth, which is nearly all: copied as they are. */
  const rest: number[] = [];
  const close = ([x, y, z]: Corner) => Math.abs(x!) < 0.042 && y! > 1.486 && y! < 1.552 && -z! > 0.045;
  const at = all[0]!;
  for (let k = 0; k < count; k += 3) {
    const three = [index(k), index(k + 1), index(k + 2)] as const;
    const [low, high] = [Math.min(at.getY(three[0]), at.getY(three[1]), at.getY(three[2])), Math.max(at.getY(three[0]), at.getY(three[1]), at.getY(three[2]))];
    if (high < 1.486 || low > 1.552) {
      rest.push(...three);
      continue;
    }
    const spots = three.map((i) => [at.getX(i), at.getY(i), at.getZ(i)]);
    if (spots.some(close) || close([0, 1, 2].map((n) => (spots[0]![n]! + spots[1]![n]! + spots[2]![n]!) / 3))) faces.push(three.map(corner));
    else rest.push(...three);
  }
  if (faces.length < 20) return null;
  // The faces are made of large flat pieces: smaller ones, so that lips can bend. Edges are halved, so neighbours still fit.
  for (let round = 0; round < 3; round++)
    faces = faces.flatMap((three) => {
      const halves = three.map((a, i) => {
        const b = three[(i + 1) % 3]!;
        const half = between(a, b, 0.5);
        return close(half) && Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!) > 0.0055 ? half : null;
      });
      const cut = halves.filter(Boolean).length;
      if (!cut) return [three];
      const at = cut === 1 ? halves.findIndex(Boolean) : cut === 2 ? (halves.findIndex((h) => !h) + 1) % 3 : 0;
      const [a, b, c] = [0, 1, 2].map((i) => three[(at + i) % 3]!) as [Corner, Corner, Corner];
      const [ab, bc, ca] = [0, 1, 2].map((i) => halves[(at + i) % 3]!) as [Corner, Corner, Corner];
      if (cut === 1) return [[a, ab, c], [ab, b, c]];
      if (cut === 2) return [[ab, b, bc], [a, ab, bc], [a, bc, c]];
      return [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]];
    });
  const over = (c: Corner) => c[1]! - lineAt(c[0]!, smile);
  const sides: [Corner[], 1 | -1][] = [];
  for (const three of faces) {
    const lips = three.every(([, , z]) => -z! > 0.06) && three.some(([x]) => Math.abs(x!) < HALF);
    if (!lips) {
      sides.push([three, over(three[0]!) + over(three[1]!) + over(three[2]!) > 0 ? 1 : -1]);
      continue;
    }
    const [up, down]: [Corner[], Corner[]] = [[], []];
    three.forEach((a, i) => {
      const b = three[(i + 1) % 3]!;
      const [fa, fb] = [over(a), over(b)];
      if (fa >= 0) up.push(a);
      if (fa <= 0) down.push(a);
      // From the lower one to the higher, so that both neighbours get the very same spot.
      if (fa * fb < 0) for (const part of [up, down]) part.push(fa < fb ? between(a, b, fa / (fa - fb)) : between(b, a, fb / (fb - fa)));
    });
    if (up.length > 2) sides.push([up, 1]);
    if (down.length > 2) sides.push([down, -1]);
  }
  // Corners that triangles share stay shared, as long as they are on the same side of the cut.
  const size = rest.length + sides.reduce((sum, [poly]) => sum + (poly.length - 2) * 3, 0);
  const order = new Uint32Array(size);
  const [old, fresh] = [new Int32Array(at.count * 2).fill(-1), [new Map<Corner, number>(), new Map<Corner, number>()] as const];
  let total = 0;
  const made = all.map((of) => new Float32Array(size * of.itemSize));
  const jaw = new Float32Array(size * 4);
  let n = 0;
  for (let k = 0; k < rest.length; k += 3) {
    const side = at.getY(rest[k]!) > CHIN + 0.047 ? 1 : -1;
    for (const i of [rest[k]!, rest[k + 1]!, rest[k + 2]!]) {
      const place = i * 2 + (side > 0 ? 1 : 0);
      if (old[place]! >= 0) {
        order[total++] = old[place]!;
        continue;
      }
      old[place] = order[total++] = n;
      all.forEach((of, m) => {
        for (let d = 0; d < of.itemSize; d++) made[m]![n * of.itemSize + d] = of.getComponent(i, d);
      });
      if (at.getY(i) > 1.35) jaw.set(mouthWeights(at.getX(i), at.getY(i), at.getZ(i), side, smile), n * 4);
      n++;
    }
  }
  for (const [poly, side] of sides)
    for (let k = 1; k < poly.length - 1; k++)
      for (const c of [poly[0]!, poly[k]!, poly[k + 1]!]) {
        const places = fresh[side > 0 ? 1 : 0]!;
        const known = places.get(c);
        order[total++] = known ?? n;
        if (known !== undefined) continue;
        places.set(c, n);
        let from = 0;
        all.forEach((of, m) => {
          for (let d = 0; d < of.itemSize; d++) made[m]![n * of.itemSize + d] = c[from + d]!;
          from += of.itemSize;
        });
        jaw.set(mouthWeights(c[0]!, c[1]!, c[2]!, side, smile), n * 4);
        n++;
      }
  const out = new THREE.BufferGeometry();
  names.forEach((name, m) => out.setAttribute(name, new THREE.BufferAttribute(made[m]!.slice(0, n * all[m]!.itemSize), all[m]!.itemSize)));
  out.setAttribute("jaw", new THREE.BufferAttribute(jaw.slice(0, n * 4), 4));
  return out.setIndex(new THREE.BufferAttribute(order, 1));
}

/** Teeth, a tongue and the dark behind them. */
export function innerMouth(smile = 0): THREE.BufferGeometry {
  const [position, normal, colour, jaw, index]: number[][] = [[], [], [], [], []] as number[][];
  /** A curved band: `u` runs from one corner to the other, `v` from its top to its bottom. */
  const band = (across: number, rows: number, at: (u: number, v: number) => [number, number, number], look: (u: number, v: number) => [number, number, number], goes: number) => {
    const first = position!.length / 3;
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= across; i++) {
        const [u, v] = [(i / across) * 2 - 1, j / rows];
        const [x, y, z] = at(u, v);
        position!.push(x, y, z);
        normal!.push(...new THREE.Vector3(u * 0.7, 0.1, -1).normalize().toArray());
        colour!.push(...look(u, v));
        jaw!.push(goes, 0, 0, 0);
        if (i && j) {
          const k = first + j * (across + 1) + i;
          index!.push(k, k - across - 2, k - 1, k, k - across - 1, k - across - 2);
        }
      }
  };
  const middle = lineAt(0, smile);
  // A bowl, with its edges close behind the skin. It stays where it is, so it is large enough for a jaw that is right down.
  band(12, 8, (u, v) => [u * 0.0242, middle + 0.013 - v * 0.043, -(0.0625 - 0.018 * (1 - u ** 4) * Math.sin(Math.PI * Math.min(1, Math.max(0, v * 1.15 - 0.03))) ** 0.5)], () => [0.02, 0.006, 0.006], 0);
  const teeth = (u: number, v: number, down: boolean): [number, number, number] => {
    // Darker towards the cheeks and the gums, with a hint of the gaps in between.
    const light = (1 - 0.65 * u * u) * (down ? 0.55 : 0.8) * (0.72 + 0.28 * Math.sin(Math.min(1, v * 1.6) * Math.PI * 0.5));
    return [0.62 * light, 0.56 * light, 0.47 * light];
  };
  band(14, 2, (u, v) => [u * 0.0185, middle + 0.0095 - v * (0.0112 - 0.002 * u * u), -(0.0752 - 17 * (u * 0.0185) ** 2)], (u, v) => teeth(u, v, false), 0);
  band(12, 2, (u, v) => [u * 0.0165, middle - 0.0008 - v * 0.009, -(0.0725 - 17 * (u * 0.0165) ** 2)], (u, v) => teeth(u, 1 - v, true), 1);
  band(8, 5, (u, v) => [u * 0.0125, middle - 0.0105 + 0.0075 * Math.sin(v * 2.2) * (1 - 0.6 * u * u), -(0.05 + v * 0.0195 - 0.004 * u * u)], (u, v) => [(0.1 + v * 0.2) * (1 - 0.4 * u * u), 0.02 + v * 0.045, 0.02 + v * 0.04], 0.85);
  const made = new THREE.BufferGeometry();
  for (const [name, values, size] of [["position", position, 3], ["normal", normal, 3], ["color", colour, 3], ["jaw", jaw, 4]] as const) made.setAttribute(name, new THREE.Float32BufferAttribute(values!, size));
  made.setAttribute("rig", new THREE.Float32BufferAttribute(new Float32Array((position!.length / 3) * 2), 2));
  return withBones(made.setIndex(index!), false);
}
/** Behind closed lips there is nothing to see of it. */
export function createInnerMouth(skeleton: THREE.Skeleton, smile = 0) {
  const mouth = mouthOf(skeleton);
  const mesh = new THREE.SkinnedMesh(innerMouth(smile), talking(lit(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), mouth, false));
  mesh.frustumCulled = false;
  // A hollow gets no light of its own.
  mesh.receiveShadow = true;
  mesh.bind(skeleton, new THREE.Matrix4());
  mouth.inside = mesh;
  return mesh;
}
