// The inside of a house that somebody bought: rooms, furniture and the light in them. Only loaded
// and drawn while the owner is in it.
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useModel } from "./model.ts";
import { doorAhead } from "../online/doors.ts";
import { homeOf } from "../online/homes.ts";
import { coverings, paintings } from "./furnishings.ts";
import { type Inside, type InsideKind, kindOf, placeOf } from "./interiors.ts";
import { CURB_HEIGHT } from "./layout.ts";
import { onLight } from "./light.ts";
import { createRooms, furnish, type Room, tiled, WARM } from "./rooms.ts";
import { arrive, isLowPower } from "./world.ts";

const warm = (where: string | undefined, lamps: Room["lamps"], openings: Room["openings"], bounce = 0.42): Room => ({ ...(where && { where }), lamps, colour: WARM, bounce, openings });
/** Lamps and windows as they stand in the models, by scripts/blender/interiors.py. The upper floor begins at 3.1 metres. */
const LIGHT: Record<InsideKind, Room[]> = {
  small: [
    warm("p.x > 1.5 && p.z < 0.7", [[3, 2.4, -1.2, 0.55], [1.87, 0.8, -3.6, 0.12], [4.13, 0.8, -3.6, 0.12]], [[2.9, 1.6, -4.2, 2.6], [4.6, 1.65, -1.8, 2.1]]),
    warm("p.x > 1.5", [[3, 2.9, 2.4, 0.7]], [[3, 1.87, 4.2, 0.9]], 0.5),
    warm(undefined, [[-2.4, 2.4, 1.9, 0.55], [-1.6, 2.4, -1.55, 0.55], [-3.66, 1.7, 3.6, 0.2]], [[-2.5, 1.6, 4.2, 3.6], [-2.2, 1.7, -4.2, 1.6], [-4.6, 1.65, -0.9, 1.9]]),
  ],
  family: [
    warm("p.x > 1.9 && p.z < -0.85", [[4, 2.4, -2.4, 0.55], [2.7, 0.8, -4.6, 0.12], [5.3, 0.8, -4.6, 0.12]], [[4, 1.6, -5.2, 2.9]]),
    warm("p.x > 1.9 && p.z < 1.45", [[4, 2.9, 0.3, 0.7]], [[6.2, 1.9, 0.25, 0.6]], 0.5),
    warm("p.x > 1.9", [[3.7, 2.4, 3.2, 0.6]], [[4, 1.6, 5.2, 2.9]]),
    warm(undefined, [[-3.5, 2.4, 2.6, 0.6], [0.7, 2.4, 3.4, 0.5], [-3.2, 2.4, -2.5, 0.45], [-2.2, 2.4, -2.5, 0.45], [-5.26, 1.7, 4.4, 0.2]], [[-3.5, 1.5, 5.2, 6.6], [-2.7, 1.7, -5.2, 1.9], [-6.2, 1.65, -1.6, 2.1]]),
  ],
  tall: [
    warm("p.y > 3.1 && p.x < -1.0 && p.z < 0.9", [[-4, 5.5, -1.8, 0.6], [-5.33, 4, -4.8, 0.12], [-2.67, 4, -4.8, 0.12]], [[-3.9, 4.6, -5.6, 5.6]]),
    warm("p.y > 3.1 && p.x < -1.0", [[-4, 6, 3.2, 0.7]], [[-4.6, 5, 5.6, 1.1]], 0.5),
    warm("p.y > 3.1 && p.x < 3.2", [[0.5, 5.5, 1, 0.5], [0.8, 5.5, -4, 0.5]], [[0.3, 4.7, 5.6, 3.5]]),
    warm("p.y > 3.1 && p.z < -0.4", [[5.1, 5.5, -2.6, 0.55]], [[5, 4.8, -5.6, 2.8]]),
    warm("p.y > 3.1", [[5, 5.5, 2.4, 0.6]], [[5.1, 4.8, 5.6, 3], [7, 4.8, 2.4, 2.8]]),
    warm("p.x > 3.2", [[5.1, 2.4, 0.4, 0.5], [5.1, 2.4, 1.5, 0.5], [5, 2.4, -3.2, 0.55]], [[5.1, 1.5, 5.6, 4], [5.3, 1.7, -5.6, 1.5], [7, 1.6, 1.6, 2.8]]),
    warm(undefined, [[-4, 2.4, 2.4, 0.6], [-3.8, 2.4, -2.6, 0.5], [0.8, 2.4, 3.8, 0.5], [0.8, 2.4, -3.4, 0.5], [-1.56, 1.7, -4.6, 0.2]], [[-4, 1.4, 5.6, 10], [-3.9, 1.4, -5.6, 8], [-7, 1.65, -2.2, 2.1]]),
  ],
};
const model = (kind: InsideKind) => `/models/house-${kind}.glb`;
const kept = new Map<InsideKind, THREE.Object3D>();
const lamp = { value: 0.7 };
let art: ReturnType<typeof paintings> | undefined;

function build(inside: Inside, scene: THREE.Object3D): THREE.Object3D {
  const known = kept.get(inside.kind);
  if (known) return known;
  const [w, d] = inside.plan.half as [number, number];
  const frame = { value: new THREE.Vector4(inside.x, inside.z, 1, 0) };
  const inRoom = createRooms(frame, lamp, `abs(p.x) > ${w.toFixed(2)} || abs(p.z) > ${d.toFixed(2)} || p.y > ${inside.plan.stair ? "6.2" : "3.1"} ? 1.0 : -1.0`, LIGHT[inside.kind]);
  const names = new Set<string>();
  scene.traverse((object) => (object as THREE.Mesh).isMesh && names.add(((object as THREE.Mesh).material as THREE.Material).name));
  const all = { ...coverings(frame), tile: tiled(frame, 0.4, "#cfc6b4", 0.1, false), "tile-wall": tiled(frame, 0.2, "#d4dbd8", 0.06, true), terrazzo: tiled(frame, 0.8, "#c9bfae", 0.05, false) };
  const covers = Object.fromEntries(Object.entries(all).filter(([name]) => names.has(name)).map(([name, material]) => [name, inRoom(material)]));
  const root = furnish(scene, covers, inRoom);
  art ??= paintings();
  for (const [x, y, z, wide, high, turn, name, glows] of inside.plan.hung as [number, number, number, number, number, number, keyof typeof art, number][]) {
    const map = art[name];
    const material = glows
      ? new THREE.MeshStandardMaterial({ color: "#000000", roughness: 0.25, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.8 })
      : inRoom(new THREE.MeshStandardMaterial({ map, roughness: 0.7 }));
    const picture = new THREE.Mesh(new THREE.PlaneGeometry(wide, high), material);
    picture.position.set(x, y, z);
    picture.rotation.y = turn;
    root.add(picture);
  }
  kept.set(inside.kind, root);
  return root;
}

/** Builds the shaders for the picture the game really draws into; any other would be built twice. */
function compile(gl: THREE.WebGLRenderer, root: THREE.Object3D, camera: THREE.Camera, world: THREE.Scene) {
  const target = isLowPower ? null : new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  const before = gl.getRenderTarget();
  gl.setRenderTarget(target);
  const all = gl.compileAsync(root, camera, world);
  gl.setRenderTarget(before);
  return all.finally(() => target?.dispose());
}

/** Somebody who comes home finds the house ready: it is made while they are still outside. */
export function InteriorAhead() {
  const [kind, setKind] = useState<InsideKind | null>(null);
  useEffect(() => {
    const look = setInterval(() => {
      const home = doorAhead();
      if (home) setKind(kindOf(home));
    }, 1000);
    return () => clearInterval(look);
  }, []);
  return kind && <Suspense fallback={null}><Ahead key={kind} kind={kind} /></Suspense>;
}
function Ahead({ kind }: { kind: InsideKind }) {
  const { scene } = useModel(model(kind));
  const { gl, scene: world, camera } = useThree();
  useEffect(() => {
    compile(gl, build(placeOf(kind), scene), camera, world).catch(() => {});
  }, [kind, scene, gl, world, camera]);
  return null;
}

export function Interior({ house }: { house: number }) {
  const inside = placeOf(kindOf(homeOf(house)!));
  const { scene } = useModel(model(inside.kind));
  const root = useMemo(() => build(inside, scene), [inside, scene]);
  const { gl, scene: world, camera } = useThree();
  useEffect(() => onLight((lamps) => void (lamp.value = 0.32 + lamps * 0.5)), []);
  // Everything is made ready behind the curtain, so nothing stutters on the first look.
  const ready = useRef(false);
  const frames = useRef(0);
  useEffect(() => {
    const done = () => void (ready.current = true);
    compile(gl, root, camera, world).then(done, done);
  }, [gl, world, camera, root]);
  useFrame(() => void (ready.current && ++frames.current === 8 && arrive()));
  return <primitive object={root} position={[inside.x, CURB_HEIGHT, inside.z]} />;
}
