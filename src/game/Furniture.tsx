// Draws what kayutangan.ts and gardens.ts placed. Models: scripts/blender/kayutangan.py and gardens.py.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useGLTF } from "@react-three/drei";
import { createActorMaterial, useActorShapes } from "./actors.ts";
import { leafMaterial, useBushes } from "./foliage.ts";
import type { Planted } from "./gardens.ts";
import { GATE, type Onlooker, type Thing } from "./kayutangan.ts";
import { CURB_HEIGHT, LANDMARKS, type Point } from "./layout.ts";
import { onLight } from "./light.ts";
import { quality } from "./pace.ts";
import { createFigureMaterial, useTownsfolk } from "./people.ts";
import { SIGN_FONT, signCanvas } from "./textures.ts";

const MODELS = ["/models/kayutangan.glb", "/models/gardens.glb"] as const;
for (const path of MODELS) useGLTF.preload(path, false, true);

/** Metres to which each thing is drawn in full, and to which it is drawn at all. */
const REACH: Partial<Record<Thing, [number, number]>> = {
  lamp: [30, 210], bench: [24, 90], "plants-a": [70, 70], "plants-b": [70, 70], gate: [60, 260], locomotive: [60, 260], clock: [40, 200], cart: [30, 130], stall: [30, 130],
  tuft: [20, 85], hedge: [22, 170], shrub: [22, 170], bush: [24, 190], croton: [16, 120], tub: [26, 130], urn: [26, 150], agave: [60, 90], cycad: [26, 110], bowl: [40, 130], rail: [26, 170], fence: [40, 200], flag: [90, 320], globes: [40, 160],
  hut: [70, 260], mast: [900, 900], "ijen-lamp": [34, 220], idjen: [90, 260], post: [30, 90], chalkboard: [40, 90], globe: [40, 120],
};
/** Leaves are seen from both sides. */
const LEAFY = /plants|agave|cycad/;
/** These wear drawn twigs. */
const TWIGGY = /tuft|hedge|shrub|bush|croton/;

function standing({ x, z, facing, size = 1, lift = 0 }: Planted) {
  return new THREE.Matrix4().makeRotationY(facing).scale(new THREE.Vector3(size, size, size)).setPosition(x, CURB_HEIGHT + lift, z);
}

function instances(geometry: THREE.BufferGeometry, material: THREE.Material, most: number, shadow: boolean) {
  const mesh = new THREE.InstancedMesh(geometry, material, most);
  mesh.frustumCulled = false;
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  mesh.count = 0;
  return mesh;
}

/** A printed or painted flat board in front of something. */
function board(width: number, height: number, pixels: number, glow: number, paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, clear = false) {
  const map = signCanvas(pixels, Math.round((pixels * height) / width), paint);
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.7, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0, transparent: clear, polygonOffset: clear, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  if (glow) onLight((lamps) => (material.emissiveIntensity = lamps * glow));
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
}

/** Text stretched to a given width and height, for tall narrow letters. */
const stretched = (ctx: CanvasRenderingContext2D, text: string, x: number, y: number, wide: number, high: number) => {
  ctx.font = `800 100px ${SIGN_FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(wide / ctx.measureText(text).width, high / 72);
  ctx.fillText(text, 0, 0);
  ctx.restore();
};
/** The name over the lane: yellow and white letters on brown planks. */
const nameBoard = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  ctx.fillStyle = "#8a4d22";
  ctx.fillRect(0, 0, w, h);
  for (let k = 0; k < 90; k++) {
    ctx.fillStyle = `rgba(${k % 2 ? "176,106,56" : "60,28,10"},0.14)`;
    ctx.fillRect(0, (k * 37) % h, w, 1 + (k % 4));
  }
  ctx.fillStyle = "rgba(40,18,8,0.6)";
  for (let k = 1; k < 5; k++) ctx.fillRect(0, (h * k) / 5, w, 2);
  ctx.fillStyle = "#1c120b";
  stretched(ctx, "KAMPOENG HERITAGE", w / 2 + 3, h * 0.31 + 3, w * 0.6, h * 0.16);
  stretched(ctx, "KAJOETANGAN", w / 2 + 5, h * 0.9 + 4, w * 0.68, h * 0.51);
  ctx.fillStyle = "#f0b429";
  stretched(ctx, "KAMPOENG HERITAGE", w / 2, h * 0.31, w * 0.6, h * 0.16);
  ctx.fillStyle = "#f4f1e8";
  stretched(ctx, "KAJOETANGAN", w / 2, h * 0.9, w * 0.68, h * 0.51);
};
const laneBoard = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  ctx.fillStyle = "#2a1c18";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#2b3f77";
  for (const x of [0.045, 0.925]) ctx.fillRect(w * x, h * 0.3, w * 0.03, h * 0.4);
  ctx.fillStyle = "#b9b1a4";
  stretched(ctx, "JL. JENDRAL BASUKI RAHMAT GG. 4", w / 2, h * 0.7, w * 0.8, h * 0.4);
};
/** Letters laid in dark stone, for whoever comes from the street. */
const mosaic = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  ctx.clearRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(38,36,34,0.88)";
  ctx.font = `800 ${h * 0.4}px ${SIGN_FONT}`;
  ctx.fillText("KAMPOENG HERITAGE", w / 2, h * 0.28, w * 0.96);
  ctx.fillText("JL. BASUKI RAHMAT", w / 2, h * 0.74, w * 0.8);
};
const MENU = [["SEMPOL", "#f3b61b", "#8c1a14"], ["CILOK", "#c62f22", "#ffe9a8"], ["PENTOL", "#1d5f9c", "#ffffff"], ["ES TEH", "#2e7a3a", "#f3ffe0"], ["TAHU PETIS", "#7a1f3d", "#ffe3c2"]] as const;

interface Group {
  at: (Point & { matrix: THREE.Matrix4; tint?: THREE.Color })[];
  near: number;
  far: number;
  meshes: readonly [THREE.InstancedMesh, THREE.InstancedMesh];
}

/** Things that stand still: in full nearby, simpler further on, not at all beyond. */
export function Furniture({ things }: { things: Partial<Record<Thing, Planted[]>> }) {
  const street = useActorShapes(MODELS[0]);
  const gardens = useActorShapes(MODELS[1]);
  const bushes = useBushes();
  const groups = useMemo((): Group[] => {
    const shapes = { ...street, ...gardens, ...bushes };
    const glow = { value: 5 };
    const material = createActorMaterial({ glow, street: true });
    const leafy = createActorMaterial({ glow, leaves: true, street: true });
    material.side = leafy.side = THREE.DoubleSide;
    return (Object.entries(things) as [Thing, Planted[]][]).map(([thing, list]): Group => {
      const [near, far] = REACH[thing] ?? [25, 90];
      const look = TWIGGY.test(thing) ? leafMaterial("leaves") : LEAFY.test(thing) ? leafy : material;
      const at = list.map((stand) => ({ ...stand, matrix: standing(stand), tint: stand.tint ? new THREE.Color(stand.tint) : undefined }));
      const most = Math.min(1600, list.length);
      const meshes = [
        instances(shapes[thing]!, look, most, !/tuft|plants|agave/.test(thing)),
        instances(shapes[`${thing}-low`] ?? shapes[`${thing}-far`]!, look, most, false),
      ] as const;
      if (look === leafMaterial("leaves") || at.some(({ tint }) => tint)) for (const mesh of meshes) mesh.setColorAt(0, new THREE.Color());
      return { at, near, far, meshes };
    });
  }, [things, street, gardens, bushes]);
  return <Standing groups={groups} />;
}

/** People who stand and watch the street. */
export function Onlookers({ people }: { people: readonly Onlooker[] }) {
  const figures = useTownsfolk();
  const groups = useMemo((): Group[] => {
    const models = [...new Set(people.map(({ model }) => model))];
    return models.map((model): Group => {
      const figure = figures[model]!;
      const list = people.filter((person) => person.model === model);
      const mesh = instances(figure.near, createFigureMaterial(figure), list.length, true);
      const far = instances(figure.far, mesh.material as THREE.Material, list.length, true);
      for (const m of [mesh, far]) m.setColorAt(0, new THREE.Color());
      return { at: list.map((person) => ({ ...person, matrix: standing(person), tint: new THREE.Color(person.colour) })), near: 26, far: 90, meshes: [mesh, far] };
    });
  }, [people, figures]);
  return <Standing groups={groups} />;
}

function Standing({ groups }: { groups: readonly Group[] }) {
  const seen = useMemo(() => ({ x: Infinity, z: 0, reach: 0 }), []);
  useEffect(() => {
    seen.x = Infinity;
  }, [groups, seen]);
  useFrame(({ camera }) => {
    const { x, z } = camera.position;
    if (Math.hypot(x - seen.x, z - seen.z) < 1.5 && seen.reach === quality.reach) return;
    Object.assign(seen, { x, z, reach: quality.reach });
    const scale = Math.max(0.6, quality.reach);
    for (const { at, near, far, meshes } of groups) {
      const [close, away] = [near * scale, far * scale];
      meshes[0].count = meshes[1].count = 0;
      for (const item of at) {
        const [dx, dz] = [Math.abs(item.x - x), Math.abs(item.z - z)];
        if (dx > away || dz > away) continue;
        const gap = Math.hypot(dx, dz);
        if (gap > away) continue;
        const mesh = meshes[gap < close ? 0 : 1];
        if (mesh.count === mesh.instanceMatrix.count) continue;
        mesh.setMatrixAt(mesh.count, item.matrix);
        if (item.tint ?? mesh.instanceColor) mesh.setColorAt(mesh.count, item.tint ?? PLAIN);
        mesh.count++;
      }
      for (const mesh of meshes) {
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
  });
  return groups.flatMap(({ meshes }) => meshes.map((mesh) => <primitive key={mesh.uuid} object={mesh} />));
}
const PLAIN = new THREE.Color("#5d7a2a");

/** Names on the gate of the kampung and on the snack carts. */
export function KayutanganBoards({ things }: { things: Partial<Record<Thing, Planted[]>> }) {
  const boards = useMemo(() => {
    const group = new THREE.Group();
    const gate = new THREE.Group();
    gate.position.set(GATE.x, CURB_HEIGHT, GATE.z);
    gate.rotation.y = GATE.facing;
    const name = board(2.66, 0.66, 1024, 0.5, nameBoard);
    name.position.set(0, 3.23, 0.946);
    const lane = board(3.2, 0.38, 1024, 0.4, laneBoard);
    lane.position.set(0, 2.4, 0.086);
    const floor = board(3.6, 0.98, 1024, 0, mosaic, true);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.014, 2.0);
    floor.receiveShadow = true;
    gate.add(name, lane, floor);
    group.add(gate);
    (things.cart ?? []).forEach(({ x, z, facing }, k) => {
      const [text, back, front] = MENU[k % MENU.length]!;
      const label = board(1.4, 0.18, 512, 1.1, (ctx, w, h) => {
        ctx.fillStyle = back;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = front;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `800 ${h * 0.72}px ${SIGN_FONT}`;
        ctx.fillText(text, w / 2, h * 0.55);
      });
      label.position.set(x + Math.sin(facing) * 0.418, CURB_HEIGHT + 2.14, z + Math.cos(facing) * 0.418);
      label.rotation.y = facing;
      group.add(label);
    });
    group.traverse((object) => {
      object.updateMatrix();
      object.matrixAutoUpdate = false;
    });
    return group;
  }, [things]);

  useFrame(({ camera: { position: { x, z } } }) => {
    boards.visible = Math.hypot(x - GATE.x, z - GATE.z) < 420;
  });
  return <primitive object={boards} />;
}

/** Jets of water in the Tugu's pond. */
export function Fountains() {
  const jets = useMemo(() => {
    const plane = new THREE.PlaneGeometry(1.5, 3.6, 1, 6).translate(0, 1.8, 0);
    const material = new THREE.MeshStandardMaterial({ color: "#dfe9ee", roughness: 0.4, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const time = { value: 0 };
    material.onBeforeCompile = (shader) => {
      shader.uniforms.time = time;
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vJet;\nvarying float vOwn;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvJet = uv;\nvOwn = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vJet;\nvarying float vOwn;\nuniform float time;\nfloat drop(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }")
        .replace(
          "#include <map_fragment>",
          /* glsl */ `
          float x = abs(vJet.x - 0.5) * 2.0, y = vJet.y;
          // Up the middle and down around it, as beads of water.
          float core = (1.0 - smoothstep(0.03, 0.1 + y * 0.12, x)) * (1.0 - smoothstep(0.75, 1.0, y));
          float rim = 0.12 + 0.8 * sqrt(max(0.0, 1.0 - y));
          float veil = (1.0 - smoothstep(0.0, 0.32, abs(x - rim))) * smoothstep(1.0, 0.8, y);
          vec2 up = vec2(floor(vJet.x * 26.0), floor(y * 24.0 - time * 7.0 + vOwn));
          vec2 down = vec2(floor(vJet.x * 34.0), floor(y * 26.0 + time * 5.0 + vOwn));
          diffuseColor.a = clamp(core * (0.35 + 0.65 * drop(up)) + veil * step(0.62, drop(down)) * 0.6, 0.0, 1.0) * 0.62;`,
        );
    };
    const spots = [...Array.from({ length: 12 }, (_, k) => [18.5, (k + 0.5) / 12] as const), ...Array.from({ length: 8 }, (_, k) => [11.2, k / 8] as const)];
    const mesh = new THREE.InstancedMesh(plane, material, spots.length * 2);
    const { x, z } = LANDMARKS.tugu;
    spots.forEach(([r, turn], k) => {
      for (const side of [0, 1]) {
        mesh.setMatrixAt(k * 2 + side, new THREE.Matrix4().makeRotationY(k + (side * Math.PI) / 2).setPosition(x + r * Math.sin(turn * Math.PI * 2), CURB_HEIGHT - 0.5, z + r * Math.cos(turn * Math.PI * 2)));
      }
    });
    mesh.computeBoundingSphere();
    return { mesh, time };
  }, []);
  useFrame(({ camera: { position }, clock }) => {
    jets.mesh.visible = Math.hypot(position.x, position.z) < 160;
    jets.time.value = clock.elapsedTime;
  });
  return <primitive object={jets.mesh} />;
}
