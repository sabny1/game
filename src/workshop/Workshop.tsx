// The workshop of the missions, on Jalan Kawi. Its model and plan come from scripts/blender/workshop.py;
// state.ts says how it stands. Nothing of it is loaded until somebody comes near.
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { leafMaterial, useBushes } from "../game/foliage.ts";
import { CURB_HEIGHT } from "../game/layout.ts";
import { onLight } from "../game/light.ts";
import type { Obstacle } from "../game/ride.ts";
import { createRooms, WARM, WHITE } from "../game/rooms.ts";
import { toFloats } from "../game/shapes.ts";
import { live } from "../game/world.ts";
import { codeOf, createMaterial, type Kind, kindOf } from "./materials.ts";
import { SITE, toObstacles } from "./place.ts";
import plan from "./plan.json" with { type: "json" };
import { paintCalendar, paintNotice, paintSign, picture } from "./signs.ts";
import { useWorkshop } from "./state.ts";

const MODEL = "/models/workshop.glb";
const NEAR = 420;
const INSIDE = 65;

const frame = { value: new THREE.Vector4(SITE.x, SITE.z, Math.cos(SITE.facing), Math.sin(SITE.facing)) };
/** Light of the lamps, and whether they are on at all. */
const lamp = { value: 0.1 };
const on = { value: 0 };

const TUBES = [[-3.3, 2.9, -2.0], [-3.3, 2.9, -6.4], [0.55, 2.9, -2.0], [0.55, 2.9, -6.4], [3.7, 2.9, -5.6]] as const;
const inRoom = createRooms(frame, lamp, "p.x < -5.5 || p.x > 5.5 || p.z < -9.0 || (p.y > 3.86 && p.z > -0.1) || p.y > 4.95 || p.z > 6.5 ? 1.0 : -1.0", [
  // The front and the yard catch what falls out of the bays.
  {
    where: "p.z > -0.09",
    lamps: [[-1.37, 2.7, 0.4, 0.42], [2.45, 2.7, 0.4, 0.42], [-3.3, 1.5, 0.5, 0.22], [0.55, 1.5, 0.5, 0.3]],
    colour: WARM, bounce: 0.02, openings: [],
    sky: "(p.x < -1.5 && p.z < 3.4 && p.y < 3.1 ? 0.62 : p.x > -1.4 && p.z < 0.9 && p.y < 3.4 ? 0.8 : 1.0)",
  },
  { where: "p.x > 2.42 && p.z > -3.2 && p.y < 2.63", lamps: [[2.9, 1.05, -0.65, 0.16], [4.2, 2.4, -1.9, 0.2]], colour: WARM, bounce: 0.22, openings: [[3.3, 1.6, -0.1, 1.1]] },
  { lamps: TUBES.map(([x, y, z]) => [x, y, z, 0.5] as const), colour: WHITE, bounce: 0.16, openings: [[-3.3, 1.55, -0.1, 9], [0.55, 1.55, -0.1, 9]] },
]);

/** One shape for each kind of surface, in metres (packing left its scale on the nodes): paints go into the corners, so a piece takes a few draw calls. */
function fuse(node: THREE.Object3D) {
  const lists = new Map<Kind, THREE.BufferGeometry[]>();
  node.updateMatrixWorld(true);
  node.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const from = mesh.material as THREE.MeshStandardMaterial;
    const kind = kindOf(from.name);
    const shape = toFloats(mesh.geometry, ["position", "normal"]).applyMatrix4(mesh.matrixWorld);
    const count = shape.getAttribute("position").count;
    const colour = new Float32Array(count * 4);
    const code = codeOf(from.name, from);
    for (let i = 0; i < count; i++) colour.set([from.color.r, from.color.g, from.color.b, code], i * 4);
    shape.setAttribute("color", new THREE.BufferAttribute(colour, 4));
    lists.set(kind, [...(lists.get(kind) ?? []), shape]);
  });
  return [...lists].map(([kind, shapes]) => [kind, mergeGeometries(shapes)!] as const);
}

function useBuilding() {
  const { scene } = useGLTF(MODEL, false, true);
  return useMemo(() => {
    const materials = new Map<string, THREE.Material>();
    const materialOf = (kind: Kind, rolls: boolean) => {
      const key = `${kind}${rolls}`;
      let material = materials.get(key);
      // What is rolled up above the lintel is out of sight.
      if (!material) materials.set(key, (material = inRoom(createMaterial(kind, frame, on, rolls ? `if (own.y > ${(plan.head + 0.02).toFixed(2)}) discard;` : ""))));
      return material;
    };
    const pieces: Record<string, THREE.Group> = {};
    for (const node of scene.children) {
      const piece = new THREE.Group();
      const rolls = node.name.startsWith("door");
      for (const [kind, shape] of fuse(node)) {
        const mesh = new THREE.Mesh(shape, materialOf(kind, rolls));
        mesh.castShadow = kind !== "glass" && kind !== "glow";
        mesh.receiveShadow = true;
        piece.add(mesh);
      }
      pieces[node.name] = piece;
    }
    return pieces;
  }, [scene]);
}

/** Pots stand in the model; what grows in them is the same as everywhere in town. */
function Greens({ look }: { look: "before" | "after" }) {
  const shapes = useBushes();
  const herds = useMemo(() => {
    const wanted = plan.greens.filter(({ when }) => when === "always" || when === look);
    return [...new Set(wanted.map(({ thing }) => thing))].map((thing) => {
      const list = wanted.filter((green) => green.thing === thing);
      const mesh = new THREE.InstancedMesh(shapes[thing]!, leafMaterial("leaves"), list.length);
      const [matrix, turn, tall] = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3()];
      list.forEach(({ x, y, z, size }, i) => {
        turn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, i * 2.1 + x);
        mesh.setMatrixAt(i, matrix.compose(new THREE.Vector3(x, y, z), turn, tall.setScalar(size)));
        // Nobody waters them while the place is shut.
        mesh.setColorAt(i, new THREE.Color(look === "before" ? "#8d8a35" : ["#5d7a2a", "#6d8a2c", "#7a4a2c"][i % 3]));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    });
  }, [shapes, look]);
  useEffect(() => () => herds.forEach((mesh) => mesh.dispose()), [herds]);
  return herds.map((mesh) => <primitive key={mesh.uuid} object={mesh} />);
}

function usePictures(look: "before" | "after") {
  return useMemo(() => {
    const hang = (map: THREE.Texture, w: number, h: number, x: number, y: number, z: number, tilt = 0) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), inRoom(new THREE.MeshStandardMaterial({ map, roughness: 0.85, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 })));
      mesh.position.set(x, y, z);
      mesh.rotation.z = tilt;
      mesh.receiveShadow = true;
      return mesh;
    };
    return {
      outside: [hang(picture(2048, 400, (ctx) => paintSign(ctx, look === "before" ? 0.62 : 0.24)), 4.5, 0.88, 0, 4.72, 0.008)],
      inside: [hang(picture(512, 720, paintCalendar), 0.44, 0.62, 0.12, 2.12, -8.842, 0.012), hang(picture(640, 360, paintNotice), 0.62, 0.35, 0.92, 2.02, -8.842, -0.015)],
    };
  }, [look]);
}

function Building() {
  const { open, look, style } = useWorkshop();
  const pieces = useBuilding();
  const pictures = usePictures(look);
  const inner = useRef<THREE.Group>(null);
  const doors = useRef<[number, number]>([open[0], open[1]]);
  const camera = useThree((state) => state.camera);
  const night = useRef(0);

  useEffect(() => onLight((lamps) => void (night.current = lamps)), []);
  useFrame((_, dt) => {
    // The current is cut "before": one weak bulb is all there is.
    const want = look === "after" ? 1 : 0.12;
    on.value += (want - on.value) * Math.min(1, dt * 3);
    lamp.value = on.value * (0.38 + night.current * 0.42);
    doors.current.forEach((at, i) => {
      const left = open[i]! - at;
      // A motor pulls them up in about four seconds.
      doors.current[i] = at + Math.sign(left) * Math.min(Math.abs(left), dt * 0.26);
      pieces[i ? "door-b" : "door-a"]!.position.y = doors.current[i]! * (plan.head - 0.16);
    });
    if (inner.current) inner.current.visible = Math.hypot(camera.position.x - SITE.x, camera.position.z - SITE.z) < INSIDE;
  });

  useEffect(() => {
    const boxes: Obstacle[] = toObstacles(open);
    live.placed.push(...boxes);
    return () => void (live.placed = live.placed.filter((box) => !boxes.includes(box)));
  }, [open]);

  return (
    <group position={[SITE.x, CURB_HEIGHT, SITE.z]} rotation-y={SITE.facing}>
      <primitive object={pieces.shell!} />
      <primitive object={pieces["door-a"]!} />
      <primitive object={pieces["door-b"]!} />
      {look === "after" && <primitive object={pieces.after!} />}
      {look === "after" && style && <primitive key={style} object={pieces[style]!} />}
      <Greens look={look} />
      {pictures.outside.map((mesh) => <primitive key={mesh.uuid} object={mesh} />)}
      <group ref={inner}>
        <primitive object={pieces.inside!} />
        {look === "before" && <primitive object={pieces.before!} />}
        {pictures.inside.map((mesh) => <primitive key={mesh.uuid} object={mesh} />)}
      </group>
    </group>
  );
}

export function Workshop() {
  const [near, setNear] = useState(false);
  useFrame(({ camera }) => {
    const away = Math.hypot(camera.position.x - SITE.x, camera.position.z - SITE.z);
    // A margin, so that nobody on the line makes it come and go.
    if (near !== away < (near ? NEAR + 40 : NEAR)) setNear(!near);
  });
  return near ? <Suspense fallback={null}><Building /></Suspense> : null;
}
