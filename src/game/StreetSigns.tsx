// Traffic lights where the map has them, and street name plates at corners.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { CURB_HEIGHT, forward, isGreen, type Road, roadDistance, ROADS, type Signal, SIGNALS } from "./layout.ts";
import { PELICAN } from "./kahuripan.ts";
import { ShapeSet } from "./shapes.ts";
import { PLATE_COLUMNS, streetNames } from "./textures.ts";

/** Main streets that meet a differently named one get a name plate there. */
const PLATES: { road: Road; end: boolean }[] = (() => {
  const meeting = new Map<number, Road[]>();
  for (const road of ROADS) {
    if (road.kind !== 0) continue;
    for (const node of [road.from, road.to]) meeting.set(node, [...(meeting.get(node) ?? []), road]);
  }
  return [...meeting].flatMap(([node, roads]) => {
    const names = [...new Set(roads.map(({ name }) => name))].filter(Boolean);
    if (names.length < 2) return [];
    return names.flatMap((name) => {
      const road = roads.filter((r) => r.name === name).sort((a, b) => b.path.length - a.path.length)[0]!;
      return road.path.length > 24 ? [{ road, end: road.to === node }] : [];
    });
  });
})();
const NAMES = [...new Set(PLATES.map(({ road }) => road.name))];
const ON = [new THREE.Color("#ff2a1a").multiplyScalar(5), new THREE.Color("#ffab1a").multiplyScalar(4), new THREE.Color("#2dff8a").multiplyScalar(3.4)];
const OFF = [new THREE.Color("#2a0705"), new THREE.Color("#2a1c05"), new THREE.Color("#052a15")];

/** How a lamp behaves: with its junction, or blinking amber at a crossing for people on foot. */
type Lamp = { signal: Signal | null; lens: number; matrix: THREE.Matrix4 };

function plan() {
  const metal = new ShapeSet();
  const lamps: Lamp[] = [];
  const positions: number[] = [];
  const uvs: number[] = [];
  for (const signal of SIGNALS) {
    // On the left of the lane it controls, looking back at the drivers.
    const left = forward(signal.heading + Math.PI / 2);
    const out = signal.width / 2 + 0.8;
    const frame = new THREE.Matrix4()
      .makeRotationY(signal.heading)
      .setPosition(signal.x + left.x * out, CURB_HEIGHT, signal.z + left.z * out);
    const post = new ShapeSet(frame);
    // A tall pole with an arm over the lane, as on Malang's wide junctions.
    post.cylinder(0.07, 0.1, 5.6, { at: [0, 2.8, 0], colour: "#c9a227" }, 8);
    post.box([3.4, 0.1, 0.1], { at: [1.7, 5.5, 0], colour: "#c9a227" });
    for (const [px, py] of [[0, 2.9], [3.1, 5.4]] as const) {
      post.box([0.36, 1.06, 0.2], { at: [px, py, 0.08], colour: "#17191a" });
      for (let lens = 0; lens < 3; lens++) {
        const y = py + 0.33 - lens * 0.33;
        post.box([0.28, 0.02, 0.16], { at: [px, y + 0.13, 0.25], colour: "#17191a" });
        lamps.push({ signal, lens, matrix: new THREE.Matrix4().makeTranslation(px, y, 0.185).premultiply(frame) });
      }
    }
    metal.include(post);
  }
  for (const { x, z, facing } of PELICAN) {
    // Grey posts, with lamps lying flat on the arm as at the army's gate.
    const frame = new THREE.Matrix4().makeRotationY(facing).setPosition(x, CURB_HEIGHT, z);
    const post = new ShapeSet(frame);
    post.cylinder(0.08, 0.11, 5.7, { at: [0, 2.85, 0], colour: "#8f959a" }, 10);
    post.box([4.2, 0.1, 0.1], { at: [2.1, 5.6, 0], colour: "#8f959a" });
    post.box([1.06, 0.36, 0.2], { at: [3.4, 5.6, 0.1], colour: "#17191a" });
    post.box([0.36, 1.06, 0.2], { at: [0, 3, 0.12], colour: "#17191a" });
    post.box([0.5, 0.5, 0.03], { at: [0, 2.1, 0.1], colour: "#0b4ea8" });
    post.box([0.3, 0.3, 0.01], { at: [0, 2.1, 0.12], colour: "#eef1f3" });
    for (const k of [-0.5, 0, 0.5]) for (let y = 0; y < 4; y++) post.cylinder(0.06, 0.06, 0.22, { at: [k - 0.5, 0.11 + y * 0.22, 0.25], colour: y % 2 ? "#e0a52c" : "#17191a" }, 8);
    for (let lens = 0; lens < 3; lens++) {
      for (const at of [[3.07 + lens * 0.33, 5.6, 0.205], [0, 3.33 - lens * 0.33, 0.225]] as const) lamps.push({ signal: null, lens, matrix: new THREE.Matrix4().makeTranslation(at[0], at[1], at[2]).premultiply(frame) });
    }
    metal.include(post);
  }
  for (const { road, end } of PLATES) {
    const at = road.path.at(end ? road.path.length - 11 : 11);
    const heading = at.heading + (end ? 0 : Math.PI);
    const left = forward(heading + Math.PI / 2);
    const spot = (side: number) => ({
      x: at.x + left.x * side * (road.width / 2 + 0.7),
      z: at.z + left.z * side * (road.width / 2 + 0.7),
    });
    {
      const { x, z } = spot(-1);
      // Where two halves of a street meet, the far side of one is the middle of the other.
      if (roadDistance(x, z) < 0.2) continue;
      const frame = new THREE.Matrix4().makeRotationY(heading).setPosition(x, CURB_HEIGHT, z);
      const post = new ShapeSet(frame);
      post.cylinder(0.035, 0.035, 2.75, { at: [0, 1.37, 0], colour: "#8b8f90" }, 8);
      post.box([1.9, 0.42, 0.03], { at: [0, 2.55, 0], colour: "#0b5a4c" });
      metal.include(post);
      const cell = NAMES.indexOf(road.name);
      const rows = Math.ceil(NAMES.length / PLATE_COLUMNS);
      const row = Math.floor(cell / PLATE_COLUMNS);
      const [u0, u1] = [(cell % PLATE_COLUMNS) / PLATE_COLUMNS, ((cell % PLATE_COLUMNS) + 1) / PLATE_COLUMNS];
      const [v0, v1] = [1 - (row + 1) / rows, 1 - row / rows];
      const point = new THREE.Vector3();
      for (const face of [1, -1]) {
        for (const [px, py, u, v] of [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, -1, u0, v0], [1, 1, u1, v1], [-1, 1, u0, v1]] as const) {
          point.set(px * 0.93 * face, 2.55 + py * 0.19, 0.02 * face).applyMatrix4(frame);
          positions.push(point.x, point.y, point.z);
          uvs.push(u, v);
        }
      }
    }
  }
  const plates = new THREE.BufferGeometry();
  plates.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  plates.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  plates.computeVertexNormals();
  return { metal: metal.build(), plates, lamps };
}

export function StreetSigns() {
  const { metal, plates, lamps, glow, materials } = useMemo(() => {
    const planned = plan();
    const glow = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.105, 16),
      new THREE.MeshBasicMaterial({ toneMapped: true }),
      planned.lamps.length,
    );
    glow.frustumCulled = false;
    planned.lamps.forEach(({ matrix }, i) => glow.setMatrixAt(i, matrix));
    return {
      ...planned,
      glow,
      materials: {
        metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 }),
        plate: new THREE.MeshStandardMaterial({ map: streetNames(NAMES), roughness: 0.5 }),
      },
    };
  }, []);

  const last = useRef(-1);
  useFrame(({ clock }) => {
    const time = clock.elapsedTime;
    if (time - last.current < 0.25) return;
    last.current = time;
    lamps.forEach(({ signal, lens }, i) => {
      if (!signal) {
        glow.setColorAt(i, (lens === 1 && time % 1 < 0.5 ? ON : OFF)[lens]!);
        return;
      }
      const go = isGreen(signal, time);
      // Amber shows for the last moments of green.
      const soon = go && !isGreen(signal, time + 1.8);
      const lit = lens === (soon ? 1 : go ? 2 : 0);
      glow.setColorAt(i, (lit ? ON : OFF)[lens]!);
    });
    glow.instanceColor!.needsUpdate = true;
  });

  return (
    <>
      <mesh geometry={metal} material={materials.metal} castShadow />
      <mesh geometry={plates} material={materials.plate} />
      <primitive object={glow} />
    </>
  );
}
