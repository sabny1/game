// What stands in the scenes of the night job: the engine on its trolley, the box with the switch, the
// shutter of the warehouse, the map on the table, and the light of a torch. Made in scripts/blender/night.py.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { ROADS } from "../../game/layout.ts";
import { onNight } from "../../game/light.ts";
import { preloadModel, useModel } from "../../game/model.ts";
import type { PropDef, ThingDef } from "./catalog.ts";
import { lit } from "./lamp.ts";
import { WAREHOUSE } from "../quests.ts";
import type { Stage } from "./stage.ts";

const MODEL = "/models/night.glb";
/** The missions ask for it when somebody is about to need it. */
export const readyProps = () => preloadModel(MODEL);

const dressed = new WeakMap<THREE.Object3D, Record<string, THREE.Object3D>>();
/** Everything in the file by name, in materials that the lamp of the crew can light. */
function useParts() {
  const { scene } = useModel(MODEL);
  return useMemo(() => {
    let parts = dressed.get(scene);
    if (parts) return parts;
    const own = new Map<THREE.Material, THREE.Material>();
    scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const was = mesh.material as THREE.MeshStandardMaterial;
      if (!own.has(was)) {
        const made = was.clone();
        made.envMapIntensity = 1.35;
        own.set(was, lit(made));
      }
      mesh.material = own.get(was)!;
      mesh.castShadow = mesh.receiveShadow = true;
    });
    dressed.set(scene, (parts = Object.fromEntries(scene.children.map((child) => [child.name, child]))));
    return parts;
  }, [scene]);
}

const smooth = (t: number) => t * t * (3 - 2 * t);
function put(group: THREE.Group, { keys }: PropDef, time: number) {
  let i = 0;
  while (i < keys.length - 2 && time > keys[i + 1]!.t) i++;
  const [a, b] = [keys[i]!, keys[Math.min(i + 1, keys.length - 1)]!];
  const u = b.t > a.t ? smooth(Math.max(0, Math.min(1, (time - a.t) / (b.t - a.t)))) : 0;
  const mix = (p = 0, q = p) => p + (q - p) * u;
  group.position.set(mix(a.at[0], b.at[0]), mix(a.at[1], b.at[1]), mix(a.at[2], b.at[2]));
  group.rotation.set(mix(a.tip, b.tip), mix(a.turn, b.turn), 0, "YXZ");
  group.scale.y = Math.max(0.02, mix(a.size ?? 1, b.size ?? 1));
}

/** The square and the streets round it as somebody would draw them: the real ones, by hand. */
function drawMap() {
  const [w, h, span] = [768, 512, 620];
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#d9c9a3";
  pen.fillRect(0, 0, w, h);
  // Folds and stains of a sheet that was carried around.
  for (let i = 0; i < 260; i++) {
    pen.fillStyle = `rgba(${i % 3 ? "96,70,36" : "255,246,220"},${0.02 + (i % 7) * 0.006})`;
    pen.beginPath();
    pen.arc((i * 197) % w, (i * 131) % h, 8 + ((i * 37) % 60), 0, 7);
    pen.fill();
  }
  pen.strokeStyle = "rgba(80,56,28,.35)";
  for (const x of [w / 3, (w * 2) / 3]) pen.strokeRect(x, -5, 0, h + 10);
  pen.strokeRect(-5, h / 2, w + 10, 0);
  const to = (p: { x: number; z: number }) => [w * 0.44 + ((p.x - WAREHOUSE.x) / span) * w, h * 0.42 + ((p.z - WAREHOUSE.z) / span) * w] as const;
  pen.lineJoin = pen.lineCap = "round";
  for (const { path, width } of ROADS) {
    if (Math.hypot(path.at(0).x - WAREHOUSE.x, path.at(0).z - WAREHOUSE.z) > 900) continue;
    pen.strokeStyle = "#3a2c1c";
    pen.lineWidth = width > 11 ? 7 : 3;
    pen.beginPath();
    for (let d = 0; d <= path.length; d += 9) {
      const [x, y] = to(path.at(d));
      const shake = Math.sin(d * 0.7 + width * 9) * 1.1;
      if (d) pen.lineTo(x + shake, y - shake);
      else pen.moveTo(x, y);
    }
    pen.stroke();
  }
  const [x, y] = to(WAREHOUSE);
  pen.strokeStyle = "#b3201a";
  pen.lineWidth = 7;
  pen.beginPath();
  pen.ellipse(x, y, 40, 33, 0.3, 0.2, 6.9);
  pen.stroke();
  pen.fillStyle = "#b3201a";
  pen.font = "italic bold 38px Georgia, serif";
  pen.fillText("blue doors", x + 48, y - 26);
  const picture = new THREE.CanvasTexture(canvas);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 8;
  return picture;
}
function Table() {
  const [paper, wood, drum] = useMemo(() => [
    lit(new THREE.MeshStandardMaterial({ map: drawMap(), roughness: 0.85 })),
    lit(new THREE.MeshStandardMaterial({ color: "#6b4a2c", roughness: 0.7 })),
    lit(new THREE.MeshStandardMaterial({ color: "#23435c", roughness: 0.45, metalness: 0.55 })),
  ], []);
  useEffect(() => () => {
    paper.map?.dispose();
    for (const material of [paper, wood, drum]) material.dispose();
  }, [paper, wood, drum]);
  return (
    <>
      {[-0.22, 0.22].map((z) => <mesh key={z} material={wood} position={[0, 0.9, z]} castShadow receiveShadow><boxGeometry args={[1.36, 0.045, 0.42]} /></mesh>)}
      <mesh material={drum} position={[0, 0.44, 0]} castShadow receiveShadow><cylinderGeometry args={[0.29, 0.29, 0.87, 36]} /></mesh>
      {[0.12, 0.31, 0.58, 0.85].map((y) => <mesh key={y} material={drum} position={[0, y, 0]} rotation-x={Math.PI / 2}><torusGeometry args={[0.292, 0.011, 8, 40]} /></mesh>)}
      <mesh material={paper} position={[0, 0.927, 0]} rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[1.02, 0.68]} /></mesh>
    </>
  );
}

function Prop({ stage, prop }: { stage: Stage; prop: PropDef }) {
  const group = useRef<THREE.Group>(null);
  const parts = useParts();
  const own = useMemo(() => (parts[prop.kind] ? parts[prop.kind]!.clone() : null), [parts, prop.kind]);
  useFrame(() => {
    if (!group.current) return;
    group.current.visible = stage.time >= (prop.from ?? -1) && stage.time < (prop.until ?? Infinity);
    put(group.current, prop, stage.time);
  }, 0.4);
  return (
    <>
      <group ref={group}>{own ? <primitive object={own} /> : prop.kind === "map" ? <Table /> : null}</group>
      {/* Behind the shutter it is black. */}
      {prop.kind === "shutter" && (
        <mesh position={[prop.keys[0]!.at[0], 1.32, prop.keys[0]!.at[2] - 0.045]}><planeGeometry args={[2.94, 2.64]} /><meshBasicMaterial color="#030405" /></mesh>
      )}
    </>
  );
}
export const Props = ({ stage, props }: { stage: Stage; props: readonly PropDef[] }) => props.map((prop, i) => <Prop key={i} stage={stage} prop={prop} />);

const [eye, goal, ahead] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(0, 0, 1)];
const dusk = { value: 0 };
onNight((on) => (dusk.value = on));
/** A torch and the light it throws through the damp air. Its holder stands in the group around it. */
export function Torch({ stage, thing }: { stage: Stage; thing: ThingDef }) {
  const group = useRef<THREE.Group>(null);
  const parts = useParts();
  const beam = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { night: dusk },
    vertexShader: "varying float far; varying vec3 n; varying vec3 v; void main() { far = position.z; vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalMatrix * normal; v = -p.xyz; gl_Position = projectionMatrix * p; }",
    fragmentShader: "varying float far; varying vec3 n; varying vec3 v; uniform float night; void main() { float edge = pow(abs(dot(normalize(n), normalize(v))), 1.6); gl_FragColor = vec4(vec3(1.0, 0.93, 0.78) * edge * pow(1.0 - far / 5.0, 2.2) * 0.34 * night, 1.0); }",
  }), []);
  const cone = useMemo(() => new THREE.CylinderGeometry(0.95, 0.03, 5, 40, 1, true).translate(0, 2.5, 0).rotateX(Math.PI / 2), []);
  useEffect(() => () => {
    beam.dispose();
    cone.dispose();
  }, [beam, cone]);
  useFrame(() => {
    const own = group.current;
    const aim = thing.aim && stage.find(thing.aim);
    if (!own?.parent || !aim) return;
    own.parent.updateMatrix();
    eye.setFromMatrixPosition(own.parent.matrix);
    goal.copy(aim).sub(eye).applyQuaternion(own.parent.quaternion.clone().invert()).normalize();
    own.quaternion.setFromUnitVectors(ahead, goal);
  }, 0.7);
  const torch = useMemo(() => parts["torch"]!.clone(), [parts]);
  return (
    <group ref={group}>
      <primitive object={torch} />
      <mesh geometry={cone} material={beam} position={[0, 0, 0.08]} renderOrder={4} />
    </group>
  );
}
