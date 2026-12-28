// Vehicles that belong to the story: the rival's coupe, a courier, and the old car under its cover.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { quality } from "../game/pace.ts";
import { ACTOR_MODELS, createActorMaterial, painted, together, useActorShapes } from "../game/actors.ts";
import { onNight } from "../game/light.ts";
import { SITE } from "../workshop/place.ts";
import { ACROSS, ALONG, clothOf, createDrape, type Drape, layCover, layRoll, rollAt, ROUND, WIDTH } from "./cover.ts";

export interface VehicleNow {
  x: number;
  y: number;
  z: number;
  heading: number;
  rolled: number;
  steer: number;
  /** Nose up, and leaning to its right. */
  pitch: number;
  roll: number;
  show?: boolean;
}

const night = { value: 0 };
onNight((on) => (night.value = on));
let beam: THREE.MeshBasicMaterial | undefined;
/** Light on the street in front of a car: a picture on the ground, which costs nothing. */
function beamMaterial() {
  if (beam) return beam;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const picture = ctx.createImageData(128, 128);
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 128; x++) {
      // `far` grows away from the car. Both lamps widen on their way and fade before the edge of the picture.
      const far = 1 - y / 127;
      const wide = 7 + 26 * far;
      const lamps = Math.exp(-(((x - 47) / wide) ** 2)) + Math.exp(-(((x - 81) / wide) ** 2));
      const edge = Math.min(1, x / 26, (127 - x) / 26);
      const much = Math.min(1, lamps) * (1 - far) ** 1.7 * Math.min(1, far * 9) * edge * edge * (3 - 2 * edge);
      picture.data.set([255, 236, 200, 235 * much], (y * 128 + x) * 4);
    }
  ctx.putImageData(picture, 0, 0);
  return (beam = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
}
const BEAM = new THREE.PlaneGeometry(6.4, 11).rotateX(-Math.PI / 2);

let flare: THREE.CanvasTexture | undefined;
/** What a lamp does to a lens that looks straight into it. */
function flareMap() {
  if (flare) return flare;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const round = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, much] of [[0, 1], [0.08, 0.85], [0.18, 0.3], [0.45, 0.08], [1, 0]] as const) round.addColorStop(at, `rgba(255,244,220,${much})`);
  ctx.fillStyle = round;
  ctx.fillRect(0, 0, 128, 128);
  // The long streak of an anamorphic lens.
  const streak = ctx.createLinearGradient(0, 0, 128, 0);
  for (const [at, much] of [[0, 0], [0.5, 0.55], [1, 0]] as const) streak.addColorStop(at, `rgba(190,215,255,${much})`);
  ctx.fillStyle = streak;
  ctx.fillRect(0, 62.5, 128, 3);
  return (flare = new THREE.CanvasTexture(canvas));
}
const [nose, eyes] = [new THREE.Vector3(), new THREE.Vector3()];
/** Two of them, in the car's own measures. */
function Glare() {
  const group = useRef<THREE.Group>(null);
  const paint = useMemo(() => new THREE.SpriteMaterial({ map: flareMap(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }), []);
  useEffect(() => () => paint.dispose(), [paint]);
  useFrame(({ camera }) => {
    const own = group.current;
    if (!own?.parent) return;
    own.parent.getWorldPosition(nose);
    eyes.copy(camera.position).sub(nose);
    const far = eyes.length();
    own.parent.getWorldDirection(nose).negate();
    const straight = Math.max(0, nose.dot(eyes) / Math.max(0.1, far));
    const much = straight ** 5 * night.value;
    own.visible = much > 0.02;
    paint.opacity = Math.min(1, much);
    for (const lamp of own.children) lamp.scale.setScalar((0.9 + Math.min(3.4, far * 0.075)) * (0.4 + 0.6 * much));
  });
  return (
    <group ref={group}>
      {[-0.68, 0.68].map((x) => <sprite key={x} material={paint} position={[x, 0.66, -2.12]} renderOrder={5} />)}
    </group>
  );
}

/** `where` is asked in every picture. `shape` is a name in vehicles.glb, and `rider` who sits on it. */
export function Vehicle({ shape, colour, rider, where, dusty = false, glare = false }: { shape: string; colour: string; rider?: string; where: (dt: number) => VehicleNow | null; dusty?: boolean; glare?: boolean }) {
  const shapes = useActorShapes(ACTOR_MODELS.vehicles);
  const group = useRef<THREE.Group>(null);
  const light = useRef<THREE.Mesh>(null);
  const parts = useMemo(() => {
    const roll = { value: new THREE.Vector2() };
    const base = painted(shapes[shape] ?? shapes["coupe"]!, colour);
    return { roll, body: rider && shapes[`rider-${rider}`] ? together(base, shapes[`rider-${rider}`]!) : base, paint: createActorMaterial(dusty ? { roll, glow: 0.02 } : { roll }) };
  }, [shapes, shape, colour, rider, dusty]);
  useEffect(() => () => {
    parts.body.dispose();
    parts.paint.dispose();
  }, [parts]);
  useFrame((_, delta) => {
    const own = group.current;
    const now = where(Math.min(delta, 0.05));
    if (!own) return;
    own.visible = Boolean(now && now.show !== false);
    if (!now) return;
    own.position.set(now.x, now.y, now.z);
    own.rotation.set(now.pitch, now.heading, now.roll, "YXZ");
    parts.roll.value.set(now.rolled % 1000, now.steer);
    if (light.current) {
      light.current.visible = night.value > 0.05;
      beamMaterial().opacity = night.value * 0.42;
    }
  }, -1);
  return (
    <group ref={group}>
      <mesh geometry={parts.body} material={parts.paint} castShadow receiveShadow />
      {!dusty && !rider && <mesh ref={light} geometry={BEAM} material={beamMaterial()} position={[0, 0.03, -7.6]} renderOrder={2} />}
      {glare && <Glare />}
    </group>
  );
}

// ---- The old car ----

/** How far the cover is: 0 as it was, up to 1 rolled up, and null when it is gone. It is told how the cloth lies. */
export type Cover = (drape: Drape) => number | null;
/** The hall comes with a sheet over nothing where this car stands, and a jack under it. They give way to the real one; what comes back puts them there again. */
function withoutTarp(scene: THREE.Object3D) {
  const found: { shape: THREE.BufferGeometry; index: THREE.BufferAttribute }[] = [];
  const own = new THREE.Color("#2761a2");
  scene.traverse((group) => {
    if (Math.hypot(group.position.x - SITE.x, group.position.z - SITE.z) > 0.01) return;
    group.traverse((object) => {
      const shape = (object as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
      const [at, colour, index] = [shape?.getAttribute("position"), shape?.getAttribute("color"), shape?.index];
      if (!shape || !index || !at || colour?.itemSize !== 4) return;
      const blue = (i: number) => Math.abs(colour.getX(i) - own.r) < 0.012 && Math.abs(colour.getY(i) - own.g) < 0.02 && Math.abs(colour.getZ(i) - own.b) < 0.03;
      const jack = (i: number) => at.getX(i) > -0.5 && at.getX(i) < 0.75 && at.getY(i) > 0.015 && at.getY(i) < 1.3 && at.getZ(i) > -3.95 && at.getZ(i) < -2.7;
      const rest: number[] = [];
      for (let i = 0; i < index.count; i += 3) {
        const three = [index.getX(i), index.getX(i + 1), index.getX(i + 2)] as const;
        if (!blue(three[0]) && !three.every(jack)) rest.push(...three);
      }
      if (rest.length === index.count) return;
      found.push({ shape, index });
      shape.setIndex(rest);
    });
  });
  return () => found.forEach(({ shape, index }) => shape.setIndex(index));
}

const drapes = new WeakMap<THREE.BufferGeometry, Drape>();
/** How the cloth lies on a car is worked out once. */
function drapeOf(shape: THREE.BufferGeometry): Drape {
  const made = drapes.get(shape) ?? createDrape(shape);
  drapes.set(shape, made);
  return made;
}
/** The old coupe, and its cover as far as it is still on. */
export function OldCar({ x, y, z, heading, colour, cover }: { x: number; y: number; z: number; heading: number; colour: string; cover: Cover }) {
  const shapes = useActorShapes(ACTOR_MODELS.vehicles);
  const [sheet, roll] = [useRef<THREE.Mesh>(null), useRef<THREE.Mesh>(null)];
  const parts = useMemo(() => ({ drape: drapeOf(shapes["coupe"]!), sheet: clothOf(ACROSS, ALONG), roll: clothOf(ROUND, WIDTH), last: -1, odd: false, cloth: new THREE.MeshStandardMaterial({ color: "#2f66a6", roughness: 0.55, side: THREE.DoubleSide, vertexColors: true }) }), [shapes]);
  useEffect(() => () => {
    parts.sheet.dispose();
    parts.roll.dispose();
    parts.cloth.dispose();
  }, [parts]);
  const spot = useMemo<VehicleNow>(() => ({ x, y, z, heading, rolled: 0, steer: 0, pitch: 0, roll: 0 }), [x, y, z, heading]);
  const { scene } = useThree();
  useEffect(() => withoutTarp(scene), [scene]);
  useFrame(({ clock }) => {
    const u = cover(parts.drape);
    if (sheet.current) sheet.current.visible = u !== null;
    if (roll.current) roll.current.visible = u !== null && u > 0;
    if (u === null || (u === parts.last && u === 0)) return;
    // Weak devices move the cloth in every second picture.
    if (quality.reach < 0.6 && parts.last > 0 && (parts.odd = !parts.odd)) return;
    parts.last = u;
    const get = (shape: THREE.BufferGeometry, what: string) => shape.getAttribute(what) as THREE.BufferAttribute;
    const now = rollAt(u);
    layCover(parts.drape, get(parts.sheet, "position"), get(parts.sheet, "color"), u > 0 ? now.z : null, clock.elapsedTime);
    parts.sheet.computeVertexNormals();
    parts.sheet.computeBoundingSphere();
    if (u > 0) {
      layRoll(parts.drape, get(parts.roll, "position"), get(parts.roll, "color"), now.z, now.turn, now.thick);
      parts.roll.computeVertexNormals();
      parts.roll.computeBoundingSphere();
    }
  });
  return (
    <group>
      <Vehicle shape="coupe" colour={colour} dusty where={() => spot} />
      {/* The cloth is counted from the nose, which in the game looks along -z. */}
      <group position={[x, y, z]} rotation-y={heading + Math.PI}>
        <mesh ref={sheet} geometry={parts.sheet} material={parts.cloth} castShadow receiveShadow />
        <mesh ref={roll} geometry={parts.roll} material={parts.cloth} castShadow receiveShadow />
      </group>
    </group>
  );
}
