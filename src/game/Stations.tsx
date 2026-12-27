// Draws the petrol stations and charging points of stations.ts: the models of
// scripts/blender/station.py, their names and prices, nozzles on their hoses, and the shop.
// Only the nearest one of each kind has all its detail.
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { createActorMaterial, useActorShapes } from "./actors.ts";
import { PRICE, rupiah, stock, tankOf } from "./fuel.ts";
import { hands } from "./hands.ts";
import { day, onLight } from "./light.ts";
import { Mart } from "./Mart.tsx";
import { fuse } from "./shapes.ts";
import { martLamp } from "./shelter.ts";
import { createStationMaterial, createStationRooms, type Matter, matterOf, wearOf } from "./stationLook.ts";
import { HOLDERS, nearestStation, type Station, STATION_NAMES, STATIONS } from "./stations.ts";
import { liveTexture, SIGN_FONT } from "./textures.ts";
import type { Tank } from "./vehicles.ts";
import { live } from "./world.ts";

type Kind = Tank["kind"];
const KINDS: Kind[] = ["petrol", "battery"];
const [NEAR, FAR] = [75, 480];
const NEAR_MODEL = "/models/station-near.glb";
export const STATION_MODEL = "/models/station.glb";
const TEAL = "#0f5f59";
/** Each kind's near model stands at one station at a time: x, z, and the cosine and sine of the way it faces. */
export const frames = { petrol: { value: new THREE.Vector4() }, battery: { value: new THREE.Vector4() } };
onLight((lamps) => void (martLamp.value = 0.8 + lamps * 0.2));
export const inStation = { petrol: createStationRooms("petrol", frames.petrol, martLamp), battery: createStationRooms("battery", frames.battery, martLamp) };

// ---- Signs ----

function sign(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const face = liveTexture(width, height);
  const redraw = (draw: (ctx: CanvasRenderingContext2D) => void) =>
    face.redraw((ctx) => {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      draw(ctx);
    });
  redraw(paint);
  const material = new THREE.MeshStandardMaterial({ map: face.texture, emissiveMap: face.texture, emissive: "#ffffff", emissiveIntensity: 0, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2 });
  return Object.assign(material, { redraw });
}
/** Marks of our own: a road over a hill, or a plug that is also a leaf. */
function mark(ctx: CanvasRenderingContext2D, kind: Kind, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.strokeStyle = kind === "petrol" ? "#f2a33a" : "#7fe3c6";
  ctx.lineWidth = 0.3;
  ctx.lineCap = "round";
  ctx.beginPath();
  if (kind === "petrol") ctx.arc(0, 0.3, 1, Math.PI * 1.08, Math.PI * 1.92), ctx.moveTo(-0.62, 0.3), ctx.lineTo(0.62, 0.3);
  else ctx.moveTo(-0.42, -1), ctx.lineTo(-0.42, -0.35), ctx.moveTo(0.42, -1), ctx.lineTo(0.42, -0.35), ctx.moveTo(-0.85, -0.28), ctx.lineTo(0.85, -0.28), ctx.arc(0, -0.28, 0.85, 0, Math.PI);
  ctx.stroke();
  ctx.restore();
}
const text = (ctx: CanvasRenderingContext2D, words: string, x: number, y: number, size: number, ink: string, weight = 700, most?: number) => {
  ctx.fillStyle = ink;
  ctx.font = `${weight} ${size}px ${SIGN_FONT}`;
  ctx.fillText(words, x, y, most);
};
const board = (kind: Kind) =>
  sign(384, kind === "petrol" ? 1510 : 1690, (ctx) => {
    const petrol = kind === "petrol";
    ctx.fillStyle = petrol ? TEAL : "#0c1716";
    ctx.fillRect(0, 0, 384, 1700);
    mark(ctx, kind, 192, 170, 78);
    text(ctx, petrol ? "LAJU" : "SETRUM", 192, 350, petrol ? 132 : 92, "#fbf8f0", 800, 350);
    // Prices behind glass, one field each.
    const rows = petrol ? [["Petrol", rupiah(PRICE.petrol).slice(3), "per litre", "#2f8f4e"]] : [["Fast charge", rupiah(PRICE.battery).slice(3), "per kWh", "#1c8f77"]];
    rows.forEach(([name, price, unit, colour]) => {
      ctx.fillStyle = "#efece4";
      ctx.fillRect(22, 470, 340, 330);
      ctx.fillStyle = colour!;
      ctx.fillRect(22, 470, 340, 88);
      text(ctx, name!, 192, 517, 54, "#ffffff", 700, 320);
      text(ctx, price!, 192, 650, 124, "#141a19", 800, 320);
      text(ctx, unit!, 192, 752, 42, "#3c4644", 600);
    });
    (petrol ? ["Laju Mart", "Air for tyres", "Toilets"] : ["Solar roof", "Benches", "Open to all"]).forEach((words, i) => {
      ctx.fillStyle = "rgb(255 255 255 / 0.1)";
      ctx.fillRect(22, 850 + i * 128, 340, 108);
      text(ctx, words, 192, 906 + i * 128, 52, "#fbf8f0", 600, 316);
    });
    text(ctx, "24", 192, 1300, 120, "#f2a33a", 800);
    text(ctx, "hours", 192, 1390, 50, "#fbf8f0", 600);
  });
const band = (words: string, back: string, ink: string) =>
  sign(1024, 164, (ctx) => {
    ctx.fillStyle = back;
    ctx.fillRect(0, 0, 1024, 164);
    text(ctx, words, 512, 88, 138, ink, 800, 1000);
  });
/** Figures on a pump: what it cost, how much went in, the price. */
function figures(ctx: CanvasRenderingContext2D, cost: number, litres: number) {
  ctx.fillStyle = "#10191a";
  ctx.fillRect(0, 0, 512, 218);
  [["Rp", Math.round(cost).toLocaleString("id-ID"), 62], ["litre", litres.toFixed(2), 146]].forEach(([unit, value, y]) => {
    ctx.fillStyle = "#b9c7a4";
    ctx.fillRect(110, (y as number) - 36, 380, 72);
    ctx.textAlign = "right";
    text(ctx, value as string, 476, (y as number) + 4, 66, "#12180f", 700);
    ctx.textAlign = "center";
    text(ctx, unit as string, 58, (y as number) + 2, 34, "#e6e8e0", 600);
  });
  text(ctx, `${rupiah(PRICE.petrol)} per litre`, 300, 200, 24, "#e6e8e0", 600);
}

/** Light that falls out from under the roof. */
function pool() {
  const face = liveTexture(128, 128);
  face.redraw((ctx) => {
    const glow = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    glow.addColorStop(0, "rgb(255 244 224)");
    glow.addColorStop(0.45, "rgb(120 112 98)");
    glow.addColorStop(1, "rgb(0 0 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 128, 128);
  });
  return new THREE.MeshBasicMaterial({ map: face.texture, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
}

// ---- Near by ----

/** Hangs from its mast in a long loop and comes back up into the nozzle, seen from the grip: out, up, aside. */
export function hangingHose(kind: Kind): THREE.BufferGeometry {
  const { at, from, side } = HOLDERS[kind][0]!;
  const [out, up] = [(from[0]! - at[0]!) * side, from[1]! - at[1]!];
  const low = 0.34 - at[1]!;
  const points = [[-0.014, 0.16, 0], [0, 0.22, 0], [0.07, 0.275, 0], [0.14, 0.2, 0.004], [0.165, 0, 0.01], [0.17, low * 0.6, 0.02], [0.13, low * 0.93, 0.03], [0.08, low, 0.045], [0.03 + out * 0.3, low * 0.9, 0.06], [out * 0.6 + 0.02, low * 0.4, 0.06], [out + 0.03, up * 0.4, 0.045], [out + 0.02, up * 0.85, 0.02], [out, up, 0]];
  const path = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, "centripetal");
  return new THREE.TubeGeometry(path, 64, kind === "petrol" ? 0.0135 : 0.0165, 8);
}
/** Where the nozzle in a holder points: down, with its lever to the pump. */
const inHolder = (kind: Kind, i: number, turned: boolean) => {
  const { at, side } = HOLDERS[kind][i]!;
  const [x, y, z] = turned ? [new THREE.Vector3(side, 0, 0), THREE.Object3D.DEFAULT_UP, new THREE.Vector3(0, 0, side)] : [new THREE.Vector3(0, 0, side), new THREE.Vector3(side, 0, 0), THREE.Object3D.DEFAULT_UP];
  return new THREE.Matrix4().makeBasis(x!, y!, z!).setPosition(at[0]!, at[1]!, at[2]!);
};
export const FUEL_COLOURS: Record<string, string> = { green: "#1f8a45", red: "#c0271f", teal: "#1fa389", mint: "#5fd0b0" };
export const rubber = () => new THREE.MeshStandardMaterial({ color: "#141516", roughness: 0.62 });

function useNear(kind: Kind) {
  const { scene } = useGLTF(NEAR_MODEL, false, true);
  const shapes = useActorShapes(STATION_MODEL);
  return useMemo(() => {
    const inRoom = inStation[kind];
    const made = new Map<Matter, THREE.Material>();
    const materialOf = (matter: Matter) => {
      let material = made.get(matter);
      if (!material) {
        material = createStationMaterial(matter, frames[kind]);
        if (matter !== "glow" && matter !== "glass") inRoom(material as THREE.MeshStandardMaterial);
        made.set(matter, material);
      }
      return material;
    };
    const pieces = (name: string) => fuse(scene.children.find((node) => node.name === name)!, matterOf, (paint, from) => wearOf(paint, from, kind)).map(([matter, shape]) => [matter, shape, materialOf(matter)] as const);
    const body = new THREE.Group();
    for (const name of [kind, `${kind}-floor`])
      for (const [matter, shape, material] of pieces(name)) {
        const mesh = new THREE.Mesh(shape, material);
        mesh.castShadow = matter !== "glass" && matter !== "glow" && matter !== "yard";
        mesh.receiveShadow = true;
        if (matter === "glass") mesh.renderOrder = 2;
        body.add(mesh);
      }
    const holders = HOLDERS[kind];
    const nozzles = new THREE.InstancedMesh(shapes[kind === "petrol" ? "nozzle" : "plug"]!, inRoom(createActorMaterial()), holders.length);
    const hoses = new THREE.InstancedMesh(hangingHose(kind), inRoom(rubber()), holders.length);
    const places = holders.map((_, i) => [inHolder(kind, i, false), inHolder(kind, i, true)] as const);
    holders.forEach(({ colour }, i) => nozzles.setColorAt(i, new THREE.Color(FUEL_COLOURS[colour] ?? colour)));
    for (const mesh of [nozzles, hoses]) {
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      body.add(mesh);
    }
    const nothing = new THREE.Matrix4().makeScale(0, 0, 0);
    /** All of them in their places but the one that is in use. */
    const hang = (gone: number) => {
      places.forEach(([nozzle, hose], i) => {
        nozzles.setMatrixAt(i, i === gone ? nothing : nozzle);
        hoses.setMatrixAt(i, i === gone ? nothing : hose);
      });
      nozzles.instanceMatrix.needsUpdate = hoses.instanceMatrix.needsUpdate = true;
    };
    hang(-1);
    const doors = kind === "petrol" ? pieces("fridge-door") : [];
    return { body, hang, doors };
  }, [scene, shapes, kind]);
}

const PUMPS = [-4.65, -3.05, 3.05, 4.65];
function Pumps() {
  const faces = useMemo(() => ({ shape: new THREE.PlaneGeometry(0.62, 0.264), idle: sign(512, 218, (ctx) => figures(ctx, 0, 0)), busy: sign(512, 218, (ctx) => figures(ctx, 0, 0)) }), []);
  const busy = useRef<THREE.Mesh>(null);
  const shown = useRef({ since: 0, from: 0, litres: -1 });
  useFrame((_, dt) => {
    for (const face of [faces.idle, faces.busy]) face.emissiveIntensity = 0.22 + day.lampsOn.value * 0.5;
    const mesh = busy.current;
    const { held } = hands;
    const nozzle = held?.what === "nozzle" && tankOf(held.vehicle).kind === "petrol" ? held : null;
    if (!mesh) return;
    mesh.visible = Boolean(nozzle);
    const s = shown.current;
    if (!nozzle) return void (s.litres = -1);
    const [x, , z] = HOLDERS.petrol[nozzle.holder]!.at as [number, number, number];
    const pump = PUMPS.reduce((a, b) => (Math.abs(a - x) < Math.abs(b - x) ? a : b));
    mesh.position.set(pump, 1.95, 1 + Math.sign(z - 1) * 0.256);
    mesh.rotation.y = z > 1 ? 0 : Math.PI;
    const inside = stock.left[nozzle.vehicle] * tankOf(nozzle.vehicle).size;
    if (s.litres < 0) s.from = inside;
    if ((s.since += dt) < 0.08) return;
    s.since = 0;
    const litres = nozzle.plugged || live.filling ? Math.max(0, inside - s.from) : Math.max(0, s.litres);
    if (Math.abs(litres - s.litres) < 0.004) return;
    s.litres = litres;
    faces.busy.redraw((ctx) => figures(ctx, litres * PRICE.petrol, litres));
  });
  return (
    <>
      {PUMPS.flatMap((x) => [1, -1].map((side) => <mesh key={`${x} ${side}`} geometry={faces.shape} material={faces.idle} position={[x, 1.95, 1 + side * 0.2535]} rotation-y={side > 0 ? 0 : Math.PI} />))}
      <mesh ref={busy} geometry={faces.shape} material={faces.busy} visible={false} />
    </>
  );
}

/** The detailed one, which moves to whichever station is nearest. */
function Near({ kind }: { kind: Kind }) {
  const { body, hang, doors } = useNear(kind);
  const group = useRef<THREE.Group>(null);
  const last = useRef(-1);
  useFrame(({ camera }) => {
    const s = nearestStation(camera.position, kind);
    const mesh = group.current!;
    mesh.visible = Math.hypot(s.x - camera.position.x, s.z - camera.position.z) < NEAR;
    mesh.position.set(s.x, 0, s.z);
    mesh.rotation.y = s.facing;
    frames[kind].value.set(s.x, s.z, Math.cos(s.facing), Math.sin(s.facing));
    const { held } = hands;
    const gone = held?.what === "nozzle" && STATIONS[held.station] === s ? held.holder : -1;
    if (gone !== last.current) hang((last.current = gone));
  });
  return (
    <group ref={group} visible={false}>
      <primitive object={body} />
      {kind === "petrol" && <Pumps />}
      {kind === "petrol" && <Mart doors={doors} />}
    </group>
  );
}

/** Loads the detailed models only once somebody comes near one. */
function Details() {
  const [met, setMet] = useState<Kind[]>([]);
  useFrame(({ camera }) => {
    for (const kind of KINDS) {
      const s = nearestStation(camera.position, kind);
      if (!met.includes(kind) && Math.hypot(s.x - camera.position.x, s.z - camera.position.z) < NEAR + 90) setMet([...met, kind]);
    }
  });
  return met.map((kind) => (
    <Suspense key={kind} fallback={null}>
      <Near kind={kind} />
      <Ready kind={kind} />
    </Suspense>
  ));
}
const loaded = new Set<Kind>();
/** Mounts together with the models beside it, so it says when they are here. */
function Ready({ kind }: { kind: Kind }) {
  useEffect(() => {
    loaded.add(kind);
    return () => void loaded.delete(kind);
  }, [kind]);
  return null;
}

export function Stations() {
  const shapes = useActorShapes(STATION_MODEL);
  const parts = useMemo(() => {
    const flat = (w: number, h: number) => new THREE.PlaneGeometry(w, h);
    return {
      paint: createActorMaterial(), pool: pool(),
      boards: { petrol: board("petrol"), battery: board("battery") }, name: band("LAJU", TEAL, "#fbf8f0"), shop: band("Laju Mart", "#e9a13a", "#0c3a36"),
      totem: { petrol: flat(1.45, 5.7), battery: flat(0.8, 3.52) }, strip: flat(3.1, 0.5), glow: flat(24, 20).rotateX(-Math.PI / 2),
    };
  }, []);
  const groups = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ camera }) => {
    const on = day.lampsOn.value;
    for (const face of [parts.boards.petrol, parts.boards.battery, parts.name, parts.shop]) face.emissiveIntensity = 0.05 + on * 0.75;
    parts.pool.opacity = on * 0.14;
    STATIONS.forEach((s, i) => {
      const group = groups.current[i];
      if (!group) return;
      const far = Math.hypot(s.x - camera.position.x, s.z - camera.position.z);
      group.visible = far < FAR;
      const [simple, glow] = group.children;
      simple!.visible = !(far < NEAR && loaded.has(s.kind) && nearestStation(camera.position, s.kind) === s);
      glow!.visible = on > 0.02;
    });
  });
  const signs = ({ kind }: Station) => {
    const [x, y, z] = kind === "petrol" ? [0, 3.785, 5.78] : [6.85, 2.7, 3.2];
    return [1, -1].map((side) => <mesh key={side} geometry={parts.totem[kind]} material={parts.boards[kind]} position={[x! + side * 0.103, y!, z!]} rotation-y={(side * Math.PI) / 2} />);
  };
  return (
    <>
      {STATIONS.map((s, i) => (
        <group key={`${s.x} ${s.z}`} ref={(group) => void (groups.current[i] = group)} position={[s.x, 0, s.z]} rotation-y={s.facing} name={STATION_NAMES[s.kind]}>
          <group>
            <mesh geometry={shapes[`${s.kind}-far`]!} material={parts.paint} castShadow receiveShadow />
            <mesh geometry={shapes[`${s.kind}-floor-far`]!} material={parts.paint} receiveShadow />
          </group>
          <mesh geometry={parts.glow} material={parts.pool} position={[0, 0.2, 0.6]} />
          {signs(s)}
          {s.kind === "petrol" && ([[-4.6, 6.016, 0], [4.6, 6.016, 0], [8.216, 0.9, Math.PI / 2], [-8.216, 0.9, -Math.PI / 2]] as const).map(([x, z, turn]) => <mesh key={x} geometry={parts.strip} material={parts.name} position={[x, 5.78, z]} rotation-y={turn} />)}
          {s.kind === "petrol" && <mesh geometry={parts.strip} material={parts.shop} position={[-2.9, 3.84, -3.468]} />}
        </group>
      ))}
      <Details />
    </>
  );
}
