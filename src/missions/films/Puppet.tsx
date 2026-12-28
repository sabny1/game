// One of the townsfolk for a scene, with wrists and fingers that move (hands.ts).
import { useMemo } from "react";
import * as THREE from "three";
import { useAccount } from "../../account/account.ts";
import { KIND, type Kind } from "../../chain/toko.ts";
import { BONES } from "../../game/body.ts";
import { createFigureMaterial, type Figure, useClothes, usePlayer, useTownsfolk, withBones, withHands } from "../../game/people.ts";
import { placeKey } from "../../game/mend.ts";
import { type Body, buildOf } from "../../shop/fit.ts";
import { type Garment, PIECES, useWardrobe } from "../../shop/wardrobe.ts";
import { lit } from "./lamp.ts";
import { createInnerMouth, cutMouth, mouthOf, talking } from "./mouth.ts";
import { cutSleeves } from "./sleeves.ts";
import { PER_HAND, pullsAt, PUPPET } from "./hands.ts";

export function createPuppet() {
  const bones = PUPPET.map(({ name, rest }) => {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(...rest);
    return bone;
  });
  return new THREE.Skeleton(bones, PUPPET.map(({ rest: [x, y, z] }) => new THREE.Matrix4().makeTranslation(-x, -y, -z)));
}

const name = (what: string) => PUPPET.findIndex((bone) => bone.name === what);
const { smoothstep } = THREE.MathUtils;
/** Skin that belongs to two bones goes to the one between them as far as it belongs to both. */
const share = (a: number, b: number) => [Math.max(0, a - b), 2 * Math.min(a, b), Math.max(0, b - a)] as const;

/** Arms, wrists and fingers on bones of their own. The rest of the body stays as it is in the streets. */
function withArms(shape: THREE.BufferGeometry) {
  const made = withBones(shape, false);
  const [spots, rig, index, weight] = ["position", "rig", "skinIndex", "skinWeight"].map((what) => made.getAttribute(what)) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
  const bare = made.getAttribute("bare");
  const sides = ["R", "L"].map((end) => ({ chest: name("chest"), upper: name(`upperArm${end}`), fore: name(`foreArm${end}`), shoulder: name(`shoulder${end}`), elbow: name(`elbow${end}`), turn: name(`turn${end}`) }));
  for (let i = 0; i < spots.count; i++) {
    const [x, y, z] = [spots.getX(i), spots.getY(i), spots.getZ(i)];
    const arm = THREE.MathUtils.clamp(rig.getX(i), 0, 1);
    if (arm < 0.01) continue;
    const left = x < 0;
    const { chest, upper, fore, shoulder, elbow, turn } = sides[left ? 1 : 0]!;
    const pulls: [number, number][] = [];
    if (bare.getX(i) && y < 0.905) {
      for (const [bone, much] of pullsAt(x, y, z)) pulls.push([bone < 0 ? turn : BONES.length + (left ? PER_HAND : 0) + bone, much]);
    } else {
      // Cloth that hangs wide round the elbow stays with the upper arm for longer than the skin in it.
      const middle = smoothstep(y, 0.885, 1.372);
      const [cx, cz] = [0.247 - 0.082 * middle, -0.012 + 0.04 * middle];
      const wide = smoothstep(Math.hypot(Math.abs(x) - cx, z - cz), 0.055, 0.085);
      const bend = 1.1 - wide * 0.03;
      const [above, between, below] = share(smoothstep(y, bend - 0.085, bend + 0.085), 1 - smoothstep(y, bend - 0.085, bend + 0.085));
      // Below the elbow the skin turns with the wrist, more and more.
      const turned = 1 - smoothstep(y, 0.9, 1.04);
      const others: [number, number][] = [];
      for (let k = 0; k < 4; k++) {
        const bone = index.getComponent(i, k);
        const much = weight.getComponent(i, k);
        if (much > 0 && bone !== upper && bone !== fore) others.push([bone, much]);
      }
      const body = others.reduce((sum, [, much]) => sum + much, 0);
      const own = Math.max(0, 1 - body);
      // Where the sleeve is sewn on, half of it goes with each.
      const [trunk, seam, sleeve] = share(body, own);
      for (const [bone, much] of others) pulls.push([bone, (much / Math.max(1e-4, body)) * trunk]);
      pulls.push([y > 1.15 ? shoulder : chest, seam], [upper, sleeve * above], [elbow, sleeve * between], [fore, sleeve * below * (1 - turned)], [turn, sleeve * below * turned]);
    }
    pulls.sort((a, b) => b[1] - a[1]);
    const most = pulls.slice(0, 4);
    const all = most.reduce((sum, [, much]) => sum + much, 0) || 1;
    for (let k = 0; k < 4; k++) {
      const [bone, much] = most[k] ?? [0, 0];
      index.setComponent(i, k, bone);
      weight.setComponent(i, k, much / all);
    }
  }
  return made;
}

const AROUND = 14;
const WRIST_UP = [0.838, 0.856, 0.872, 0.888, 0.905, 0.94] as const;
/**
 * Marks bare hands, which are pieces of their own, joined to no cloth. Under a long sleeve the skin was
 * cut away and left in rags. It gets a whole tube there, or one looks into the cuff as soon as the wrist bends.
 */
function withWrists(shape: THREE.BufferGeometry, skin?: THREE.Vector2) {
  const [spots, rig, at] = [shape.getAttribute("position"), shape.getAttribute("rig"), shape.index!];
  const ids = new Map<number, number>();
  const spot = Array.from({ length: spots.count }, (_, i) => {
    const key = placeKey(spots, i);
    if (!ids.has(key)) ids.set(key, ids.size);
    return ids.get(key)!;
  });
  const up = Array.from({ length: ids.size }, (_, i) => i);
  const top = (i: number) => {
    while (up[i] !== i) i = up[i]!;
    return i;
  };
  for (let i = 0; i < at.count; i += 3) for (const k of [1, 2]) up[top(spot[at.getX(i + k)]!)] = top(spot[at.getX(i)]!);
  const pieces = new Map<number, { low: number; high: number; all: number[] }>();
  spot.forEach((id, i) => {
    const key = top(id);
    const piece = pieces.get(key) ?? { low: 9, high: 0, all: [] };
    pieces.set(key, piece);
    piece.low = Math.min(piece.low, spots.getY(i));
    piece.high = Math.max(piece.high, spots.getY(i));
    piece.all.push(i);
  });
  const bare = new Array<number>(spots.count).fill(0);
  const rags = new Set<number>();
  const more = { position: [] as number[], normal: [] as number[], uv: [] as number[], rig: [] as number[] };
  const corners: number[] = [];
  for (const { low, high, all } of pieces.values()) {
    if (low > 0.8 || high > 1.35 || all.some((i) => rig.getX(i) < 0.5)) continue;
    for (const i of all) bare[i] = 1;
    if (high > 1.07 || !skin) continue;
    for (const i of all) if (spots.getY(i) > 0.925) rags.add(i);
    /** What there is of a kind around this height. */
    const around = (of: Iterable<number>, y: number, near: number) => {
      const ring = new THREE.Box3();
      for (const i of of) if (Math.abs(spots.getY(i) - y) < near) ring.expandByPoint(new THREE.Vector3().fromBufferAttribute(spots, i));
      return { middle: ring.getCenter(new THREE.Vector3()), size: ring.getSize(new THREE.Vector3()) };
    };
    const tube = (heights: readonly number[], hand: number, look: (side: number, y: number, front: number) => [number, number], at_: (y: number) => { x: number; z: number; wide: number; deep: number }) =>
      heights.forEach((y, row) => {
        const first = spots.count + more.position.length / 3;
        const { x, z, wide, deep } = at_(y);
        for (let k = 0; k <= AROUND; k++) {
          const [c, d] = [Math.cos((k / AROUND) * Math.PI * 2), Math.sin((k / AROUND) * Math.PI * 2)];
          more.position.push(x + c * wide, y, z + d * deep);
          more.normal.push(c / wide, 0, d / deep);
          more.uv.push(...look(c * wide + d * deep * 0.4, y, d));
          more.rig.push(1, 0);
          bare.push(hand);
          if (row && k) corners.push(first + k, first + k - AROUND - 2, first + k - 1, first + k, first + k - AROUND - 1, first + k - AROUND - 2);
        }
      });
    const { middle, size } = around(all, 0.862, 0.014);
    // It starts inside the hand, and gets a little thicker towards the elbow.
    // A small plain patch of the picture, but never a single dot of it: folds are lit by how it runs.
    tube(WRIST_UP, 1, (side, y, front) => [skin.x + side * 0.05, skin.y + (y - 0.9) * 0.03 + front * 0.0006], (y) => {
      const wide = (y < 0.85 ? 0.7 : 0.93 + (y - 0.86) * 1.1) / 2;
      return { x: middle.x, z: middle.z + (y - 0.86) * 0.08, wide: size.x * wide, deep: size.z * wide };
    });
  }
  for (const name of ["position", "normal", "uv", "rig"] as const) {
    const old = shape.getAttribute(name);
    const values = more[name];
    if (name === "normal") for (let i = 0; i < values.length; i += 3) new THREE.Vector3(values[i], 0, values[i + 2]).normalize().toArray(values, i);
    const all = new Float32Array(old.count * old.itemSize + values.length);
    for (let i = 0; i < old.count; i++) for (let k = 0; k < old.itemSize; k++) all[i * old.itemSize + k] = old.getComponent(i, k);
    all.set(values, old.count * old.itemSize);
    shape.setAttribute(name, new THREE.BufferAttribute(all, old.itemSize));
  }
  const kept: number[] = [];
  for (let i = 0; i < at.count; i += 3) {
    const three = [at.getX(i), at.getX(i + 1), at.getX(i + 2)];
    if (!three.some((k) => rags.has(k))) kept.push(...three);
  }
  shape.setIndex([...kept, ...corners]);
  // They get new ones, for all corners.
  shape.deleteAttribute("skinIndex");
  shape.deleteAttribute("skinWeight");
  return shape.setAttribute("bare", new THREE.Float32BufferAttribute(bare, 1));
}

/** Cutting takes a while for each of them, so it is done once and kept for all scenes, and before the first one: see Ready.tsx. */
const shapes = new WeakMap<Figure, { shape: THREE.BufferGeometry; talks: boolean }>();
/** The same in steps, with a picture of the game between two of them. `trousers` and `smile` as in dressed(). */
export function* making(figure: Figure, trousers = false, smile = 0): Generator<undefined, { shape: THREE.BufferGeometry; talks: boolean }> {
  const kept = shapes.get(figure);
  if (kept) return kept;
  const plain = withHands(figure.near, trousers);
  yield;
  let made = { shape: plain, talks: false };
  if (!trousers) {
    const wrists = withWrists(figure.near.clone(), (plain.userData as { skin?: THREE.Vector2 }).skin);
    yield;
    const whole = cutSleeves(wrists);
    yield;
    const face = cutMouth(whole, smile);
    yield;
    made = { shape: withArms(face ?? whole), talks: Boolean(face) };
  }
  shapes.set(figure, made);
  return made;
}
export function shapeOf(figure: Figure, trousers: boolean, smile: number) {
  const steps = making(figure, trousers, smile);
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}

/** In the streets the player's hands are models of their own, and the ones of the figure are left out. Here they stay. */
export function withOwnHands(material: THREE.Material) {
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, gl) => {
    compile.call(material, shader, gl);
    shader.vertexShader = shader.vertexShader.replace("varying float hand;", "attribute float bare;\nvarying float hand;").replace(/hand = rig\.x[^;]*;/, "hand = bare;");
    shader.fragmentShader = shader.fragmentShader
      .replace(/if \(hand < [\d.]+\) discard;/, "")
      .replace(/if \(hand < bareTo\) cloth = [^;]*;/, "if (hand > 0.0) cloth = mix(cloth, textureLod(map, skin, 0.0), hand * smoothstep(0.215, 0.26, cloth.a));");
  };
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `${key}in-a-scene`;
}

type Look = Parameters<typeof createFigureMaterial>[1] & object;
/** One figure, or one garment, on the bones of createPuppet(). */
function dressed(figure: Figure, skeleton: THREE.Skeleton, look: Look, trousers = false, smile = 0) {
  const { skin } = withHands(figure.near, trousers).userData as { skin?: THREE.Vector2 };
  const material = createFigureMaterial(figure, { ...look, ...(skin && { skin: { value: skin } }) });
  if (skin) {
    // Cloth next to a hand in the picture runs over its edges; a cuff itself stays cloth.
    withOwnHands(material);
  }
  const { shape, talks } = shapeOf(figure, trousers, smile);
  lit(material);
  if (talks) talking(material, mouthOf(skeleton));
  const made = new THREE.SkinnedMesh(shape, material);
  if (talks) made.add(createInnerMouth(skeleton, smile));
  made.frustumCulled = false;
  made.castShadow = made.receiveShadow = true;
  made.bind(skeleton, new THREE.Matrix4());
  return made;
}
const Bones = ({ skeleton }: { skeleton: THREE.Skeleton }) => skeleton.bones.map((bone) => <primitive key={bone.name} object={bone} />);

/** `who` is a name from LOOKS in crowd.ts. Suspends until the models are there. It faces -z in the group around it. */
export function Puppet({ who, skeleton, colour = "#ffffff" }: { who: string; skeleton: THREE.Skeleton; colour?: string }) {
  const figure = useTownsfolk()[who];
  if (!figure) throw new Error(`Nobody is called ${who}`);
  const mesh = useMemo(() => dressed(figure, skeleton, { dye: { value: new THREE.Color(colour) } }), [figure, skeleton, colour]);
  return (
    <group>
      <Bones skeleton={skeleton} />
      <primitive object={mesh} />
    </group>
  );
}

/** As in Player.tsx: centimetres around and long, the height they hang from, and where their sleeves end. */
const CUT: Record<Kind, { around: number; length: number; from: number; sleeve: number }> = {
  [KIND.Tee]: { around: 114, length: 70, from: 1.42, sleeve: 1.1 },
  [KIND.Shirt]: { around: 113, length: 74, from: 1.42, sleeve: 0.9 },
  [KIND.Sweater]: { around: 116, length: 69, from: 1.42, sleeve: 0.9 },
  [KIND.Trousers]: { around: 82, length: 103, from: 0.98, sleeve: 0 },
};
function Worn({ garment: { kind, rgb, size }, body, skeleton }: { garment: Garment; body: Body; skeleton: THREE.Skeleton }) {
  const figure = useClothes()[PIECES[kind]]!;
  const mesh = useMemo(() => {
    const { tall, broad } = buildOf(body);
    const cut = CUT[kind];
    const around = Math.max(size.around, kind === KIND.Trousers ? body.waist : body.chest + 8);
    const wider = (around / broad - cut.around) / 100 / (2 * Math.PI);
    const fit = new THREE.Vector4(THREE.MathUtils.clamp(wider, -0.02, 0.09), THREE.MathUtils.clamp(size.length / cut.length / tall, 0.8, 1.25), cut.from, cut.sleeve);
    return dressed(figure, skeleton, { dye: { value: new THREE.Color(rgb) }, fit: { value: fit } }, kind === KIND.Trousers);
  }, [figure, skeleton, kind, rgb, size, body]);
  return <primitive object={mesh} />;
}
const PLAIN = new THREE.Color("#4a4c52");
/** How much the corners of their mouths are up, as in scripts/blender/mains.py. */
export const SMILES = { man: 0.8, woman: 1 };
/** The player as they are dressed, with the hands and sleeves that everybody has in a scene. */
export function PlayerPuppet({ skeleton }: { skeleton: THREE.Skeleton }) {
  const who = useAccount((s) => s.character) ?? "man";
  const figures = usePlayer(who);
  const { body, top, bottom } = useWardrobe();
  const own = useMemo(() => {
    const on = (name: string) => dressed(figures[name]!, skeleton, { dye: { value: PLAIN } }, name === "own-bottom", SMILES[who]);
    return { self: on("self"), top: on("own-top"), bottom: on("own-bottom") };
  }, [figures, skeleton, who]);
  return (
    <group>
      <Bones skeleton={skeleton} />
      <primitive object={own.self} />
      {top ? <Worn garment={top} body={body} skeleton={skeleton} /> : <primitive object={own.top} />}
      {bottom ? <Worn garment={bottom} body={body} skeleton={skeleton} /> : <primitive object={own.bottom} />}
    </group>
  );
}
