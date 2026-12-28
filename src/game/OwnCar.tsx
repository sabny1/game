// The player's own coupe, inside and out: doors that open, a wheel that turns with the front
// wheels, clocks that tell the truth, and three mirrors that show the road behind.
import { sheltered, shelters } from "./shelter.ts";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CAR_ERRORS, lightness, screen } from "./lod.ts";
import { createActorMaterial, DENTS, painted, useActorShapes, withLight } from "./actors.ts";
import type { Car } from "./car.ts";
import { partOf, useTuning } from "./car-parts.ts";
import { inYard } from "./cafe.ts";
import { isHere, saleOf } from "./fleet.ts";
import { isWhole } from "./PlainCar.tsx";
import type { CarId } from "./vehicles.ts";
import { onDrive } from "./home.ts";
import plan from "./own-car.json" with { type: "json" };
import { quality } from "./pace.ts";
import { DOOR, WHEEL } from "./stage.ts";
import { liveTexture, SIGN_FONT } from "./textures.ts";
import { spring } from "./tuning.ts";
import { isLowPower, live, useWorld } from "./world.ts";

/** The other cars have no inside: whoever drives one sees this cabin, in the colour of that car. */
const PAINTS: Partial<Record<CarId, string>> = { coupe: "#4a0509", volt: "#0d3550" };
/** Deepest a dent gets, in metres. It stays a scrape: the car drives as before. */
const DEEPEST = 0.17;
/** Leaves a mark where the car was just hit. */
function dent(dents: THREE.Vector4[], { hit, hitAt }: Car) {
  const [x, z] = [-hitAt.aside, -hitAt.along];
  const deep = 0.02 + hit * 0.1;
  const known = dents.find((d) => d.w > 0 && Math.hypot(d.x - x, d.z - z) < 0.55);
  if (known) known.w = Math.min(DEEPEST, known.w + deep * 0.6);
  else dents.reduce((least, d) => (d.w < least.w ? d : least)).set(x, 0, z, deep);
}

/** Clear from the inside, tinted from the street. */
function paneMaterial() {
  const material = new THREE.MeshStandardMaterial({ color: "#0b0e10", roughness: 0.05, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.3 });
  material.forceSinglePass = true;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      /* glsl */ `float flat_ = 1.0 - abs(dot(normalize(vViewPosition), normal));
      float sheen = pow(flat_, 4.0);
      diffuseColor.a = gl_FrontFacing ? mix(0.62, 0.92, sheen) : 0.05 + sheen * 0.16;
      if (!gl_FrontFacing) outgoingLight *= 0.5;
      #include <opaque_fragment>`,
    );
  };
  return material;
}

/** A pane with round corners. Its left and right edge show `u0` and `u1` of the picture behind. */
function glassShape(width: number, height: number, corner: number, u0: number, u1: number, v0: number, v1: number) {
  const [w, h, r] = [width / 2, height / 2, corner];
  const outline = new THREE.Shape();
  outline.moveTo(-w + r, -h).lineTo(w - r, -h).absarc(w - r, -h + r, r, -Math.PI / 2, 0, false).lineTo(w, h - r).absarc(w - r, h - r, r, 0, Math.PI / 2, false);
  outline.lineTo(-w + r, h).absarc(-w + r, h - r, r, Math.PI / 2, Math.PI, false).lineTo(-w, -h + r).absarc(-w + r, -h + r, r, Math.PI, Math.PI * 1.5, false);
  const shape = new THREE.ShapeGeometry(outline, 6);
  const [at, uv] = [shape.getAttribute("position"), shape.getAttribute("uv")];
  for (let i = 0; i < at.count; i++) uv.setXY(i, u0 + (at.getX(i) / width + 0.5) * (u1 - u0), v0 + (at.getY(i) / height + 0.5) * (v1 - v0));
  return shape;
}
/** One wide look back is enough for all three: each shows its own part of it, left and right swapped. */
const BEHIND = { width: 640, height: 224, across: 82 };
const [SIDE_X, SIDE_Y, SIDE_Z] = [(plan.sides[0]! + plan.sides[3]!) / 2, (plan.sides[2]! + plan.sides[5]!) / 2, -(plan.sides[1]! + plan.sides[4]!) / 2];
const GLASSES = [
  { shape: () => glassShape(0.238, 0.058, 0.012, 0.7, 0.3, 0.36, 0.64), at: [plan.glass[0]!, plan.glass[1]!, plan.glass[2]! - 0.0015], turn: [0.05, 0.34, 0] },
  { shape: () => glassShape(0.158, 0.08, 0.018, 0.4, 0.03, 0.27, 0.76), at: [SIDE_X, SIDE_Y, SIDE_Z + 0.02], turn: [0, -0.13, 0] },
  { shape: () => glassShape(0.158, 0.08, 0.018, 0.97, 0.6, 0.27, 0.76), at: [-SIDE_X, SIDE_Y, SIDE_Z + 0.02], turn: [0, 0.13, 0] },
] as const;

const CLOCK = 0.0485;
/** The needle at nothing and at everything, clockwise from the top. */
const [LOW, HIGH] = [-2.25, 2.25];
/** The face of a clock with a mark for each step. */
function clockFace(most: number, step: number, unit: string, red: number, shown = (v: number) => String(v)) {
  const face = liveTexture(256, 256);
  face.redraw((ctx) => {
    ctx.setTransform(1, 0, 0, 1, 128, 128);
    ctx.fillStyle = "#e9e1cf";
    ctx.fillRect(-128, -128, 256, 256);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const angle = (v: number) => LOW + (v / most) * (HIGH - LOW) - Math.PI / 2;
    ctx.lineWidth = 9;
    ctx.strokeStyle = "#c2331f";
    ctx.beginPath();
    ctx.arc(0, 0, 113, angle(red), angle(most));
    ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle = "#1d1916";
    ctx.font = `700 ${most / step > 9 ? 22 : 27}px ${SIGN_FONT}`;
    for (let k = 0; k <= (most / step) * 2; k++) {
      const [c, s] = [Math.cos(angle((k * step) / 2)), Math.sin(angle((k * step) / 2))];
      ctx.lineWidth = k % 2 ? 2.5 : 5;
      ctx.beginPath();
      ctx.moveTo(c * 118, s * 118);
      ctx.lineTo(c * (k % 2 ? 107 : 100), s * (k % 2 ? 107 : 100));
      ctx.stroke();
      if (k % 2 === 0) ctx.fillText(shown((k * step) / 2), c * 79, s * 79);
    }
    ctx.font = `600 17px ${SIGN_FONT}`;
    ctx.fillText(unit, 0, 44);
  });
  return new THREE.MeshStandardMaterial({ map: face.texture, emissiveMap: face.texture, emissive: "#ffffff", emissiveIntensity: 0.22, roughness: 0.55 });
}

export function OwnCar() {
  const shapes = useActorShapes("/models/own-car.glb");
  // Which of the two cars is out of the garage.
  const [which, setWhich] = useState(live.car.spec.id);
  useFrame(() => void (which !== live.car.spec.id && setWhich(live.car.spec.id)));
  const colour = useTuning((s) => s.fit.paint);
  const twice = (name: string, wear?: (shape: THREE.BufferGeometry) => THREE.BufferGeometry) => withLight(shapes, [name], wear);
  const { body, doors } = useMemo(() => {
    const paint = partOf(colour)?.colour?.[0] ?? PAINTS[which] ?? saleOf(which).coat;
    return { body: twice("body", (shape) => painted(shape, paint)), doors: [twice("door-r", (shape) => painted(shape, paint)), twice("door-l", (shape) => painted(shape, paint))] as const };
  }, [shapes, which, colour]);
  const [cabin, steering] = useMemo(() => [twice("cabin"), twice("wheel")] as const, [shapes]);
  const solid = useRef<(THREE.Mesh | null)[]>([]);
  const parts = useMemo(() => {
    const roll = { value: new THREE.Vector2() };
    const dents = Array.from({ length: DENTS }, () => new THREE.Vector4());
    const target = new THREE.WebGLRenderTarget(BEHIND.width, BEHIND.height, { type: THREE.HalfFloatType });
    const across = Math.tan(THREE.MathUtils.degToRad(BEHIND.across / 2));
    return {
      paint: sheltered(createActorMaterial({ roll, dents: { value: dents } }), shelters.car),
      // Inside, nothing rolls and nothing gets bent.
      trim: createActorMaterial({ roll: { value: new THREE.Vector2() } }),
      pane: paneMaterial(),
      roll,
      dents,
      target,
      rear: new THREE.PerspectiveCamera(THREE.MathUtils.radToDeg(2 * Math.atan((across * BEHIND.height) / BEHIND.width)), BEHIND.width / BEHIND.height, 0.3, 700),
      glass: isLowPower ? new THREE.MeshStandardMaterial({ color: "#cfd3d8", metalness: 1, roughness: 0.04 }) : new THREE.MeshBasicMaterial({ map: target.texture, fog: false }),
      glasses: GLASSES.map(({ shape }) => shape()),
      face: new THREE.CircleGeometry(CLOCK, 40),
      speeds: clockFace(280, 40, "km/h", 240),
      revs: clockFace(9, 1, "x1000 rpm", 7.6),
      needle: new THREE.PlaneGeometry(0.0022, CLOCK * 0.92).translate(0, CLOCK * 0.36, 0),
      cap: new THREE.CircleGeometry(0.006, 16),
      red: new THREE.MeshStandardMaterial({ color: "#c0301c", emissive: "#e0452b", emissiveIntensity: 0.5, roughness: 0.6 }),
      black: new THREE.MeshStandardMaterial({ color: "#0c0c0d", roughness: 0.5 }),
      swing: { x: spring(), z: spring() },
    };
  }, [shapes]);
  const car = useRef<THREE.Group>(null);
  const [right, left, wheel, key, ring, gear, pull, kmh, rpm] = [useRef<THREE.Group>(null), useRef<THREE.Group>(null), useRef<THREE.Group>(null), useRef<THREE.Group>(null), useRef<THREE.Group>(null), useRef<THREE.Group>(null), useRef<THREE.Group>(null), useRef<THREE.Group>(null), useRef<THREE.Group>(null)];
  const shown = useRef({ sinceHit: 9, col: 0, row: 0, frame: 0, revs: 0, kmh: 0 });

  useFrame(({ gl, scene, camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    const { mode, throughEyes } = useWorld.getState();
    const { car: own, seen, cab } = live;
    const s = shown.current;
    if (own.sinceHit < s.sinceHit && own.hit > 0.14 && !own.kerb) dent(parts.dents, own);
    s.sinceHit = own.sinceHit;
    // Parked at home or at the shop, somebody beats it out again.
    if (mode !== "driving" && (onDrive(own) || inYard(own))) for (const mark of parts.dents) mark.w = 0;
    const group = car.current;
    if (!group) return;
    group.visible = isHere(own) && (isWhole(which) || (mode === "driving" && throughEyes && !live.film));
    if (!group.visible) return;
    group.position.copy(cab.carAt);
    group.quaternion.copy(cab.carTurn);
    parts.roll.value.set(seen.car.rolled % 1000, own.wheels);
    // The body a little before the inside, which is only seen through glass from out here.
    const away = camera.position.distanceTo(cab.carAt);
    [body, doors[0], doors[1], cabin, steering].forEach((pair, i) => {
      const mesh = solid.current[i];
      if (mesh) mesh.geometry = pair[lightness(CAR_ERRORS, i > 2 ? away * 2 : away - 1.6, screen.dots)]!;
    });

    right.current!.rotation.y = cab.door[0] * DOOR.open;
    left.current!.rotation.y = -cab.door[1] * DOOR.open;
    wheel.current!.rotation.z = -cab.wheel;
    key.current!.rotation.z = -cab.key * 1.15;
    // The ring hangs from the key and swings with every bend and every push of the brake.
    for (const [axis, push] of [["x", -seen.car.pitch * 5], ["z", seen.car.roll * 6]] as const) {
      const swing = parts.swing[axis];
      swing.speed += ((push - swing.at) * 95 - swing.speed * 2.6) * dt;
      swing.at = THREE.MathUtils.clamp(swing.at + swing.speed * dt, -1.1, 1.1);
    }
    ring.current!.rotation.set(parts.swing.x.at, 0, parts.swing.z.at);
    // Two rows of gears, side by side, with a gate in the middle.
    const [col, row] = mode === "driving" ? [Math.floor(own.gear / 2) - 1, own.gear % 2 ? 1 : -1] : [0, 0];
    s.col += (col - s.col) * (1 - Math.exp(-dt * 15));
    s.row += (row - s.row) * (1 - Math.exp(-dt * 13));
    gear.current!.rotation.set(s.row * 0.13, 0, -s.col * 0.13);
    pull.current!.rotation.x = cab.brake * 0.32;
    const running = mode === "driving" ? 1 : 0;
    s.kmh += (Math.abs(own.speed) * 3.6 * running - s.kmh) * (1 - Math.exp(-dt * 14));
    s.revs += (Math.max(0.9, own.revs * 8.4) * running - s.revs) * (1 - Math.exp(-dt * 12));
    kmh.current!.rotation.z = -(LOW + (Math.min(280, s.kmh) / 280) * (HIGH - LOW));
    rpm.current!.rotation.z = -(LOW + (Math.min(9, s.revs) / 9) * (HIGH - LOW));

    if (mode !== "driving" || !throughEyes || isLowPower || s.frame++ % quality.mirrorEvery) return;
    const { rear, target } = parts;
    rear.position.set(0, 1.2, 1.2).applyQuaternion(cab.carTurn).add(cab.carAt);
    rear.rotation.set(0, seen.car.heading + Math.PI, 0);
    group.visible = false;
    const [waiting, person] = [gl.shadowMap.needsUpdate, scene.getObjectByName("player")];
    const there = person?.visible;
    if (person) person.visible = false;
    gl.shadowMap.needsUpdate = false;
    gl.setRenderTarget(target);
    gl.render(scene, rear);
    gl.setRenderTarget(null);
    gl.shadowMap.needsUpdate = waiting;
    group.visible = true;
    if (person) person.visible = there!;
  });

  const at = (name: string) => shapes[name]!;
  return (
    <group ref={car}>
      <mesh ref={(mesh) => void (solid.current[0] = mesh)} geometry={body[0]} material={parts.paint} castShadow receiveShadow />
      <mesh ref={(mesh) => void (solid.current[3] = mesh)} geometry={cabin[0]} material={parts.trim} receiveShadow />
      <mesh geometry={at("pane")} material={parts.pane} renderOrder={3} />
      {([[right, 1, "pane-r"], [left, -1, "pane-l"]] as const).map(([ref, side, pane], i) => (
        <group key={side} ref={ref} position={[side * DOOR.x, 0, DOOR.z]}>
          <group position={[-side * DOOR.x, 0, -DOOR.z]}>
            <mesh ref={(mesh) => void (solid.current[1 + i] = mesh)} geometry={doors[i]![0]} material={parts.paint} castShadow receiveShadow />
            <mesh geometry={at(pane)} material={parts.pane} renderOrder={3} />
          </group>
        </group>
      ))}
      <group position={[WHEEL.x, WHEEL.y, WHEEL.z]} rotation-x={-WHEEL.rake}>
        <group ref={wheel}>
          <mesh ref={(mesh) => void (solid.current[4] = mesh)} geometry={steering[0]} material={parts.trim} receiveShadow />
        </group>
      </group>
      <group ref={key} position={[plan.key[0]!, plan.key[1]!, plan.key[2]! + 0.004]}>
        <mesh geometry={at("key")} material={parts.trim} />
      </group>
      <group ref={ring} position={[plan.key[0]!, plan.key[1]! - 0.004, plan.key[2]! + 0.036]}>
        <mesh geometry={at("ring")} material={parts.trim} />
      </group>
      <group ref={gear} position={[plan.gear[0]!, plan.gear[1]!, plan.gear[2]!]}>
        <mesh geometry={at("gear")} material={parts.trim} />
      </group>
      <group ref={pull} position={[plan.pull[0]!, plan.pull[1]!, plan.pull[2]!]}>
        <mesh geometry={at("pull")} material={parts.trim} />
      </group>
      {([[kmh, -0.07, parts.speeds], [rpm, 0.07, parts.revs]] as const).map(([ref, x, face]) => (
        <group key={x} position={[plan.dials[0]! + x, plan.dials[1]!, plan.dials[2]! + 0.006]} rotation-x={-0.29}>
          <mesh geometry={parts.face} material={face} />
          <group ref={ref} position-z={0.003}>
            <mesh geometry={parts.needle} material={parts.red} />
          </group>
          <mesh geometry={parts.cap} material={parts.black} position-z={0.0045} />
        </group>
      ))}
      {GLASSES.map(({ at: spot, turn }, i) => (
        <mesh key={i} geometry={parts.glasses[i]!} material={parts.glass} position={spot} rotation={[turn[0], turn[1], turn[2]]} />
      ))}
    </group>
  );
}
