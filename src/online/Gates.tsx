// The two gates of the villa: dark iron bars that swing into the garden for whoever holds its deed.
// And the short walls that close the yards of the other houses beside the house.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { fromHome, HOME } from "../game/home.ts";
import { yardSides } from "../game/photo-houses.ts";
import { GATE_FLOOR, GATE_Z, LEAVES, villa } from "./gates.ts";

const TALL = 1.75;
/** One wing with its hinge at 0, reaching along +x. */
function wing(wide: number) {
  const bar = (x: number, y: number, w: number, h: number, deep: number) => new THREE.BoxGeometry(w, h, deep).translate(x, y, 0);
  const parts = [bar(0.03, TALL / 2, 0.06, TALL, 0.06), bar(wide - 0.03, TALL / 2, 0.05, TALL - 0.1, 0.05)];
  for (const y of [0.14, 0.62, TALL - 0.16]) parts.push(bar(wide / 2, y, wide, 0.05, 0.045));
  // Closed below, bars above.
  parts.push(bar(wide / 2, 0.38, wide - 0.08, 0.44, 0.018));
  const count = Math.round(wide / 0.125);
  for (let i = 1; i < count; i++) parts.push(bar((wide * i) / count, 1.15, 0.018, 1.08, 0.018));
  const whole = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return whole;
}

const [HIGH, THICK] = [1.9, 0.14];
/** One shape for all of them: they never move. */
function sideWalls() {
  const parts = yardSides().map(([a, b]) => {
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    return new THREE.BoxGeometry(long + 0.1, HIGH, THICK).rotateY(-Math.atan2(b.z - a.z, b.x - a.x)).translate((a.x + b.x) / 2, GATE_FLOOR + HIGH / 2 - 0.05, (a.z + b.z) / 2);
  });
  const whole = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return whole;
}
function SideWalls() {
  const [shape, plaster] = useMemo(() => [sideWalls(), new THREE.MeshStandardMaterial({ color: "#d8d0c0", roughness: 0.92 })] as const, []);
  useEffect(() => () => (shape.dispose(), plaster.dispose()), [shape, plaster]);
  return <mesh geometry={shape} material={plaster} receiveShadow />;
}

export function Gates() {
  return (
    <>
      <SideWalls />
      <VillaGates />
    </>
  );
}
function VillaGates() {
  const group = useRef<THREE.Group>(null);
  const [shapes, iron] = useMemo(() => [LEAVES.map(({ x0, x1, wings }) => wing((x1 - x0) / wings.length - 0.03)), new THREE.MeshStandardMaterial({ color: "#1d2022", roughness: 0.5, metalness: 0.45 })] as const, []);
  useEffect(() => () => {
    for (const shape of shapes) shape.dispose();
    iron.dispose();
  }, [shapes, iron]);
  useFrame(({ camera }) => {
    const all = group.current;
    if (!all) return;
    all.visible = Math.hypot(camera.position.x - HOME.x, camera.position.z - HOME.z) < 130;
    let k = 0;
    LEAVES.forEach(({ wings }, i) => {
      const far = THREE.MathUtils.smoothstep(villa.open[i]!, 0, 1) * 1.62;
      for (const side of wings) all.children[k++]!.rotation.y = side === 1 ? far : Math.PI - far;
    });
  });
  const at = fromHome(0, GATE_Z);
  return (
    <group ref={group} position={[at.x, GATE_FLOOR, at.z]} rotation-y={HOME.facing}>
      {LEAVES.flatMap(({ x0, x1, wings }, i) => wings.map((side) => <mesh key={`${i}${side}`} geometry={shapes[i]!} material={iron} position={[side === 1 ? x0 : x1, 0, 0]} castShadow receiveShadow />))}
    </group>
  );
}
