// What stands in the closed streets on a race night: steel barriers along the kerbs, red and white
// ones across the side streets with a patrol car behind each of the wide ones, and the finish line.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { createActorMaterial, painted, useActorShapes } from "../game/actors.ts";
import { CURB_HEIGHT, forward } from "../game/layout.ts";
import { arena } from "./arena.ts";
import { nightTrack, railSpots, sideStreets } from "./circuit.ts";
import { Chequers } from "./Signs.tsx";

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const merge = (parts: THREE.BufferGeometry[]) => {
  const whole = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  return whole;
};
/** 2.2 metres of steel fence on two feet. */
const fence = () => merge([
  box(2.2, 0.045, 0.045, 0, 1.06, 0), box(2.2, 0.04, 0.04, 0, 0.2, 0), box(0.045, 1.06, 0.045, -1.08, 0.53, 0), box(0.045, 1.06, 0.045, 1.08, 0.53, 0),
  box(0.05, 0.04, 0.6, -0.8, 0.02, 0), box(0.05, 0.04, 0.6, 0.8, 0.02, 0),
  ...Array.from({ length: 13 }, (_, i) => box(0.02, 0.86, 0.02, -0.93 + i * 0.155, 0.63, 0)),
]);
/** Two metres of road barrier. Colours are painted on the corners. */
function plank() {
  const parts: THREE.BufferGeometry[] = [];
  const paint = (shape: THREE.BufferGeometry, colour: string) => {
    const { r, g, b } = new THREE.Color(colour);
    const count = shape.getAttribute("position").count;
    parts.push(shape.setAttribute("color", new THREE.BufferAttribute(new Float32Array(Array.from({ length: count }, () => [r, g, b]).flat()), 3)));
  };
  for (const y of [0.95, 0.6]) for (let i = 0; i < 6; i++) paint(box(1.96 / 6, 0.2, 0.04, -0.98 + (i + 0.5) * (1.96 / 6), y, 0), i % 2 ? "#e8e4da" : "#c02318");
  for (const x of [-0.8, 0.8]) paint(box(0.06, 1.1, 0.06, x, 0.55, 0), "#d8d4c8"), paint(box(0.08, 0.05, 0.7, x, 0.03, 0), "#33363a");
  return merge(parts);
}

const [FENCES, NEAR] = [170, 95];
export function Arena() {
  const [shut, setShut] = useState(false);
  useFrame(() => {
    if (arena.shut !== shut) setShut(arena.shut);
  });
  return shut ? <Closed /> : null;
}

function Closed() {
  const rides = useActorShapes("/models/vehicles.glb");
  const tools = useMemo(() => {
    const steel = new THREE.MeshStandardMaterial({ color: "#9aa2a6", roughness: 0.45, metalness: 0.6 });
    const wood = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    const body = createActorMaterial({ roll: { value: new THREE.Vector2() } });
    const [red, blue] = ["#ff2a1a", "#2a55ff"].map((c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
    return { steel, wood, body, red: red!, blue: blue!, fence: fence(), plank: plank(), light: box(0.52, 0.12, 0.24, 0, 0, 0) };
  }, []);
  useEffect(() => () => Object.values(tools).forEach((one) => one.dispose()), [tools]);

  const fences = useRef<THREE.InstancedMesh>(null);
  const since = useRef(1);
  const at = useMemo(() => new THREE.Object3D(), []);
  const planks = useMemo(() => {
    const spots = sideStreets().flatMap(({ x, z, heading, width }) => {
      const across = forward(heading + Math.PI / 2);
      const count = Math.max(1, Math.floor((width - 0.6) / 2.15));
      return Array.from({ length: count }, (_, i) => ({ x: x + across.x * (i - (count - 1) / 2) * 2.15, z: z + across.z * (i - (count - 1) / 2) * 2.15, heading }));
    });
    const mesh = new THREE.InstancedMesh(tools.plank, tools.wood, spots.length);
    spots.forEach(({ x, z, heading }, i) => {
      at.position.set(x, 0, z);
      at.rotation.set(0, heading, 0);
      at.updateMatrix();
      mesh.setMatrixAt(i, at.matrix);
    });
    mesh.computeBoundingSphere();
    mesh.castShadow = true;
    return mesh;
  }, [tools, at]);
  useEffect(() => () => void planks.dispose(), [planks]);

  useFrame(({ camera, clock }, delta) => {
    const beat = Math.floor(clock.elapsedTime * 3.2) % 2 === 0;
    tools.red.color.set(beat ? "#ff2a1a" : "#3a0a08");
    tools.blue.color.set(beat ? "#0a1238" : "#2a55ff");
    const mesh = fences.current;
    if (!mesh || (since.current += delta) < 0.4) return;
    since.current = 0;
    let count = 0;
    for (const { x, z, heading } of railSpots()) {
      if (Math.abs(x - camera.position.x) > NEAR || Math.abs(z - camera.position.z) > NEAR || count >= FENCES) continue;
      at.position.set(x, CURB_HEIGHT * 0.9, z);
      at.rotation.set(0, heading + Math.PI / 2, 0);
      at.updateMatrix();
      mesh.setMatrixAt(count++, at.matrix);
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  });

  const wide = useMemo(() => sideStreets().filter(({ width }) => width > 7), []);
  const shape = useMemo(() => painted(rides["suv"]!, "#d9dcdc"), [rides]);
  useEffect(() => () => shape.dispose(), [shape]);
  const { path, length } = nightTrack();
  return (
    <>
      <instancedMesh ref={fences} args={[tools.fence, tools.steel, FENCES]} frustumCulled={false} />
      <primitive object={planks} />
      <Chequers path={path} d={0} />
      <Chequers path={path} d={length - 1} />
      {wide.map(({ x, z, heading }) => {
        const out = forward(heading);
        return (
          <group key={`${x},${z}`} position={[x + out.x * 3.4, 0, z + out.z * 3.4]} rotation-y={heading + Math.PI / 2 - 0.25}>
            <mesh geometry={shape} material={tools.body} castShadow receiveShadow />
            <mesh geometry={tools.light} material={tools.red} position={[-0.3, 1.86, 0.1]} />
            <mesh geometry={tools.light} material={tools.blue} position={[0.3, 1.86, 0.1]} />
          </group>
        );
      })}
    </>
  );
}
