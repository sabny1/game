// What a mission puts on the street while it is played: the rival, the courier, the line to follow, a barrier.
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { CURB_HEIGHT, forward, keepOnRoad, type Point } from "../game/layout.ts";
import { live, prefersStill } from "../game/world.ts";
import { START, workshopHeading } from "./bengkel.ts";
import { perksOf } from "./engine.ts";
import { RIVAL_CAR } from "./films/catalog.ts";
import { play, stepPlay, stop, usePlay } from "./play.ts";
import { chaseTrack, FINISH, forkAt, placeRunner, raceTrack, type Runner, shortTrack } from "./run.ts";
import { useMissions } from "./store.ts";
import { bendAt, limitAt, type Track } from "./track.ts";
import { Vehicle, type VehicleNow } from "./vehicles.tsx";

const COURIER = { shape: "matic", colour: "#2f6b4f", rider: "matic" };

/** A vehicle that drives by itself along a track. */
function Driven({ track, runner, two = false, ...look }: { track: () => Track; runner: () => Runner | null; two?: boolean; shape: string; colour: string; rider?: string; glare?: boolean }) {
  const now = useMemo<VehicleNow>(() => ({ x: 0, y: 0, z: 0, heading: 0, rolled: 0, steer: 0, pitch: 0, roll: 0 }), []);
  const was = useRef(0);
  return (
    <Vehicle
      {...look}
      where={(dt) => {
        const r = runner();
        if (!r) return null;
        const bend = bendAt(track(), r.distance);
        const soft = 1 - Math.exp(-dt * 7);
        now.rolled += r.speed * dt;
        now.steer += (Math.max(-0.5, Math.min(0.5, bend * 2.6)) - now.steer) * soft;
        // A bike leans into a bend, a car leans out of it. Both dip when they brake.
        const push = (bend * r.speed * r.speed) / 9.81;
        now.roll += ((two ? Math.max(-0.6, Math.min(0.6, Math.atan(push))) : Math.max(-0.05, Math.min(0.05, -push * 0.06))) - now.roll) * soft;
        const faster = dt > 0 ? (r.speed - was.current) / dt : 0;
        was.current = r.speed;
        now.pitch += (Math.max(-0.025, Math.min(0.025, faster * 0.003)) - now.pitch) * soft;
        return Object.assign(now, placeRunner(track(), r));
      }}
    />
  );
}

const runnerNow = () => (play.now?.kind === "race" ? play.now.race.rival : null);
const courierNow = () => (play.now?.kind === "chase" ? play.now.chase.runner : null);
const huntNow = () => (play.now?.kind === "load" ? play.now.hunt : null);
/** Galang has turned round once he is out of sight. */
const hunterNow = () => {
  const hunt = huntNow();
  return hunt && hunt.me > 24 && hunt.gone < 6 ? hunt.runner : null;
};

/** Something to look out for above the courier's head. */
function Marker() {
  const cone = useRef<THREE.Mesh>(null);
  useFrame(({ clock, camera }) => {
    const runner = play.now?.kind === "chase" ? play.now.chase.runner : null;
    if (!cone.current) return;
    cone.current.visible = runner !== null;
    if (!runner) return;
    const { x, z } = placeRunner(chaseTrack(), runner);
    // Far away it grows, or nobody would find him, but stays low enough not to hide behind the sign.
    const size = Math.max(1, Math.min(7, Math.hypot(camera.position.x - x, camera.position.z - z) / 15));
    cone.current.scale.setScalar(size);
    cone.current.position.set(x, 2.1 + size * (0.3 + (prefersStill ? 0 : Math.sin(clock.elapsedTime * 4) * 0.08)), z);
  });
  return (
    <mesh ref={cone} rotation-x={Math.PI} renderOrder={3}>
      <coneGeometry args={[0.32, 0.6, 4]} />
      <meshBasicMaterial color="#ffb627" transparent opacity={0.92} depthTest={false} />
    </mesh>
  );
}

const ARROWS = 7;
const [AMBER, RED] = [new THREE.Color("#ffb627"), new THREE.Color("#ff4a30")];
const arrowShape = () => {
  const s = new THREE.Shape([[-1.4, -1.8], [0, 0.4], [1.4, -1.8], [1.4, -0.2], [0, 2.1], [-1.4, -0.2]].map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
};
/** Arrows on the road ahead: red where one has to brake. */
function Line() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const shape = useMemo(arrowShape, []);
  const at = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => () => shape.dispose(), [shape]);
  useFrame(() => {
    const own = mesh.current;
    const { now } = play;
    if (!own) return;
    own.visible = now?.kind === "race";
    if (now?.kind !== "race") return;
    const { race } = now;
    // They show the shortcut up to the corner, and after it only to who took it.
    const track = race.onShort || (race.help.shortcut && race.me > forkAt() - 90 && race.me < forkAt() + 20) ? shortTrack() : raceTrack();
    const me = race.onShort ? race.me - (raceTrack().length - track.length) : race.me;
    const first = Math.ceil((me + 9) / 16);
    for (let i = 0; i < ARROWS; i++) {
      const d = (first + i) * 16;
      const p = track.path.at(Math.min(track.length, d));
      at.position.set(p.x, 0.75, p.z);
      // Tipped towards the driver: flat on the road one sees no more than a line of them.
      at.rotation.set(0.24, p.heading, 0, "YXZ");
      at.scale.setScalar(d > track.length ? 0 : 1);
      at.updateMatrix();
      own.setMatrixAt(i, at.matrix);
      // How fast one is now, against how fast one can be there with the brakes on from here.
      const room = Math.max(0, d - me - 8);
      own.setColorAt(i, live.car.speed ** 2 - 14 * room > (limitAt(track, d) * 1.15) ** 2 ? RED : AMBER);
    }
    own.instanceMatrix.needsUpdate = true;
    if (own.instanceColor) own.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[shape, undefined, ARROWS]} frustumCulled={false} renderOrder={1} visible={false}>
      <meshBasicMaterial transparent opacity={0.85} depthWrite={false} toneMapped={false} polygonOffset polygonOffsetFactor={-4} polygonOffsetUnits={-8} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

/** Tante Lilis's lights on the outside of every bend. */
function BendLights() {
  const spots = useMemo(() => {
    const track = raceTrack();
    const found: { x: number; z: number }[] = [];
    for (let d = 0; d < track.length; d += 7) {
      const bend = bendAt(track, d);
      if (Math.abs(bend) < 0.022) continue;
      const p = track.path.at(d);
      const left = forward(p.heading + Math.PI / 2);
      // At the kerb, wherever that is.
      const side = -Math.sign(bend);
      let out = 2.5;
      const at = () => ({ x: p.x + left.x * out * side, z: p.z + left.z * out * side });
      while (out < 16 && !keepOnRoad(at(), 0.45).hit) out += 0.3;
      // On a crossing there is no kerb.
      if (out >= 16) out = 7;
      found.push(at());
    }
    return found;
  }, []);
  const mesh = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const matrix = new THREE.Matrix4();
    spots.forEach(({ x, z }, i) => mesh.current?.setMatrixAt(i, matrix.makeTranslation(x, 0.45, z)));
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true;
  }, [spots]);
  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, spots.length]} frustumCulled={false}>
      <cylinderGeometry args={[0.07, 0.09, 0.9, 8]} />
      <meshBasicMaterial color="#ffc65a" toneMapped={false} />
    </instancedMesh>
  );
}

/** Jalan Arjuno stays shut unless Budi opens it. */
function Barrier() {
  const at = useMemo(() => shortTrack().path.at(forkAt() + 16), []);
  return (
    <group position={[at.x, 0, at.z]} rotation-y={at.heading}>
      {[-3.6, -1.2, 1.2, 3.6].map((x, i) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 0.85, 0]} castShadow><boxGeometry args={[2.3, 0.28, 0.06]} /><meshLambertMaterial color={i % 2 ? "#e9e4d8" : "#c2331f"} /></mesh>
          <mesh position={[0, 0.45, 0]}><boxGeometry args={[2.3, 0.2, 0.05]} /><meshLambertMaterial color={i % 2 ? "#c2331f" : "#e9e4d8"} /></mesh>
          {[-1, 1].map((side) => <mesh key={side} position={[side, 0.5, 0]}><boxGeometry args={[0.07, 1, 0.4]} /><meshLambertMaterial color="#3a3d40" /></mesh>)}
        </group>
      ))}
    </group>
  );
}

/** A line across the street: one in front of the workshop, and one where the lap ends. */
function Chequers({ at, heading }: { at: Point; heading: number }) {
  return (
    <group position={[at.x, 0.09, at.z]} rotation-y={heading}>
      {Array.from({ length: 24 }, (_, i) => (
        <mesh key={i} position={[(i % 12) * 0.85 - 4.7, 0, i < 12 ? -2.9 : -3.75]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[0.85, 0.85]} />
          <meshBasicMaterial color={(i + (i < 12 ? 0 : 1)) % 2 ? "#17191b" : "#d9d5c9"} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
      ))}
    </group>
  );
}

/** Where a load has to go, on the ground. */
function Target() {
  const ring = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const { now } = play;
    if (!ring.current) return;
    ring.current.visible = now?.kind === "load";
    if (now?.kind !== "load") return;
    ring.current.position.set(now.to.x, CURB_HEIGHT + 0.06, now.to.z);
    ring.current.scale.setScalar(prefersStill ? 1 : 1 + Math.sin(clock.elapsedTime * 4) * 0.06);
  });
  return (
    <mesh ref={ring} rotation-x={-Math.PI / 2} visible={false}>
      <ringGeometry args={[2.6, 3.2, 36]} />
      <meshBasicMaterial color="#ffb627" transparent opacity={0.85} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
  );
}

export function RunWorld() {
  const kind = usePlay((s) => s.kind);
  const perks = useMissions((s) => s.state);
  const { shortcut, lights } = perksOf(perks);
  useFrame((_, delta) => stepPlay(delta), -2);
  useEffect(() => stop, []);
  return (
    <>
      <Suspense fallback={null}>
        {kind === "race" && <Driven {...RIVAL_CAR} track={raceTrack} runner={runnerNow} />}
        {kind === "load" && huntNow() && <Driven {...RIVAL_CAR} glare track={() => huntNow()!.track} runner={hunterNow} />}
        {kind === "chase" && <Driven {...COURIER} two track={chaseTrack} runner={courierNow} />}
      </Suspense>
      {kind === "chase" && <Marker />}
      {kind === "race" && (
        <>
          <Line />
          <Chequers at={START} heading={workshopHeading(-Math.PI / 2)} />
          <Chequers at={FINISH} heading={workshopHeading(-Math.PI / 2)} />
          {lights && <BendLights />}
          {!shortcut && <Barrier />}
        </>
      )}
      <Target />
    </>
  );
}
