import { modelFile } from "./model.ts";
import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useState } from "react";
import * as THREE from "three";
import { Houses, Pictures, type Surfaces } from "./Houses.tsx";
import art from "./kampung-art.json" with { type: "json" };
import { LANES } from "./kampung.ts";
import { readyFor } from "./warm.ts";

/** The middle of the kampung, and from how far it is fetched and drawn, in metres. */
const MIDDLE = { x: 118, z: 592 };
const FETCH = 260;
const DRAWN = 170;

/** Paving for the lanes, a hair above the ground. */
function pave() {
  const [positions, laid]: [number[], number[]] = [[], []];
  const put = (x: number, y: number, z: number, u: number, v: number) => {
    positions.push(x, y, z);
    laid.push(u, v);
  };
  LANES.forEach(({ width, points }, number) => {
    const half = width / 2;
    const y = 0.012 + (number % 5) * 0.002;
    // Which way is sideways at every bend, and how far the corner reaches.
    const sides = points.map((_, i) => {
      const [a, b, c] = [points[Math.max(0, i - 1)]!, points[i]!, points[Math.min(points.length - 1, i + 1)]!];
      const way = (p: typeof a, q: typeof a) => {
        const long = Math.hypot(q.x - p.x, q.z - p.z) || 1;
        return { x: -(q.z - p.z) / long, z: (q.x - p.x) / long };
      };
      const [m, n] = [i ? way(a, b) : way(b, c), i < points.length - 1 ? way(b, c) : way(a, b)];
      const sum = { x: m.x + n.x, z: m.z + n.z };
      const long = Math.hypot(sum.x, sum.z) || 1;
      const reach = half / Math.max(0.5, (sum.x * m.x + sum.z * m.z) / long);
      return { x: (sum.x / long) * reach, z: (sum.z / long) * reach };
    });
    let along = 0;
    points.slice(1).forEach((b, i) => {
      const a = points[i]!;
      const next = along + Math.hypot(b.x - a.x, b.z - a.z);
      const [s, t] = [sides[i]!, sides[i + 1]!];
      for (const way of [1, -1]) {
        const corner = [
          [a.x, a.z, along, half],
          [b.x, b.z, next, half],
          [b.x + t.x * way, b.z + t.z * way, next, 0],
          [a.x + s.x * way, a.z + s.z * way, along, 0],
        ] as const;
        for (const k of way === 1 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) put(corner[k]![0], y, corner[k]![1], corner[k]![2], corner[k]![3]);
      }
      along = next;
    });
    // Plain blocks where lanes meet.
    for (const p of [points[0]!, points.at(-1)!]) {
      for (let k = 0; k < 14; k++) {
        const [t0, t1] = [(k / 14) * Math.PI * 2, ((k + 1) / 14) * Math.PI * 2];
        for (const [r, t] of [[0, 0], [half, t0], [half, t1]] as const) put(p.x + Math.sin(t) * r, 0.026, p.z + Math.cos(t) * r, p.x + Math.sin(t) * r + 500, 50 + p.z + Math.cos(t) * r);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("laidAt", new THREE.Float32BufferAttribute(laid, 2));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return geometry;
}

/** The lanes behind the gates. Nothing of it is fetched before someone comes near. */
export function Kampung({ surfaces }: { surfaces: Surfaces }) {
  const [near, setNear] = useState(false);
  const paving = useMemo(() => (near ? pave() : null), [near]);
  useFrame(({ camera, gl }) => {
    if (!near && (readyFor(gl, 1) || Math.hypot(camera.position.x - MIDDLE.x, camera.position.z - MIDDLE.z) < FETCH)) setNear(true);
  });
  if (!paving) return null;
  return (
    <Suspense fallback={null}>
      <mesh geometry={paving} material={surfaces.lanes} receiveShadow />
      <Houses path={modelFile("kampung")} surfaces={surfaces} reach={DRAWN} />
      <Pictures spots={art} sheet="/textures/kampung-art.webp" />
    </Suspense>
  );
}
