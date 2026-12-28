// Draws the rides: the passenger at the kerb and on the back seat, and the driver who comes for the player.
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useAccount } from "../account/account.ts";
import { Actor } from "../game/Actor.tsx";
import { createActorMaterial, useActorShapes } from "../game/actors.ts";
import type { Body } from "../game/body.ts";
import { createSkeleton, type Film } from "../game/film.ts";
import { groundAt } from "../game/walk.ts";
import { live, prefersStill } from "../game/world.ts";
import { placeRunner } from "../missions/run.ts";
import { bendAt } from "../missions/track.ts";
import { Vehicle, type VehicleNow } from "../missions/vehicles.tsx";
import { openCard, ojek, saddleOf, SEAT, stepOjek } from "./play.ts";
import { lay, layHands, tilt } from "./pose.ts";
import { AFTER, covered, HEAD, ON_HEAD, poseOf, seated } from "./seat.ts";
import { Pillions } from "./Pillions.tsx";
import { shared, stepShared } from "./shared.ts";

/** The passenger of the player. */
function Passenger({ look, colour }: { look: string; colour: string }) {
  const skeleton = useMemo(() => createSkeleton(), []);
  const bones = useMemo(() => ({ places: skeleton.bones.map((bone) => bone.position), turns: skeleton.bones.map((bone) => bone.quaternion) }), [skeleton]);
  const hat = useActorShapes("/models/own-car.glb")["helmet"]!;
  const paint = useMemo(() => createActorMaterial({ roll: { value: new THREE.Vector2() } }), []);
  useEffect(() => () => paint.dispose(), [paint]);
  const group = useRef<THREE.Group>(null);
  const helmet = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    const [own, figure] = [group.current, ojek.figure];
    if (!own || !helmet.current) return;
    own.visible = Boolean(figure) && figure!.stage !== "gone";
    if (!figure || !own.visible) return;
    const { cab, ride, seen } = live;
    const saddle = saddleOf(ride.spec.id);
    if (seated(figure)) {
      own.position.copy(cab.rideAt);
      own.quaternion.copy(cab.rideTurn);
    } else {
      own.position.set(figure.x, groundAt(figure), figure.z);
      own.rotation.set(0, figure.heading, 0);
    }
    lay(bones, poseOf(figure, clock.elapsedTime, seen.ride, cab.rideAt.y, saddle, Math.abs(ride.speed)));
    helmet.current.visible = covered(figure);
    helmet.current.quaternion.copy(bones.turns[HEAD]!);
    helmet.current.position.copy(ON_HEAD).applyQuaternion(bones.turns[HEAD]!).add(bones.places[HEAD]!);
  }, AFTER);
  return (
    <group ref={group}>
      <Actor who={look} skeleton={skeleton} colour={colour} />
      <mesh ref={helmet} geometry={hat} material={paint} castShadow />
    </group>
  );
}

/** Something to look out for: over whoever is waited for. */
function Arrow() {
  const cone = useRef<THREE.Mesh>(null);
  useFrame(({ clock, camera }) => {
    if (!cone.current) return;
    const { drive, figure, hire } = ojek;
    const at = drive?.phase === "pickup" && figure?.stage === "waits" ? figure : hire && (hire.phase === "coming" || hire.phase === "here") ? hire.at : shared.mark;
    cone.current.visible = at !== null;
    if (!at) return;
    const size = Math.max(1, Math.min(6, Math.hypot(camera.position.x - at.x, camera.position.z - at.z) / 16));
    cone.current.scale.setScalar(size);
    cone.current.position.set(at.x, 2.15 + size * (0.3 + (prefersStill ? 0 : Math.sin(clock.elapsedTime * 4) * 0.07)), at.z);
  });
  return (
    <mesh ref={cone} rotation-x={Math.PI} renderOrder={3} visible={false}>
      <coneGeometry args={[0.3, 0.56, 4]} />
      <meshBasicMaterial color="#ffb627" transparent opacity={0.92} depthTest={false} />
    </mesh>
  );
}
/** Where to stop: a ring on the street. */
function Ring() {
  const ring = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ring.current) return;
    const { drive } = ojek;
    const at = drive?.phase === "pickup" ? drive.trip.from : drive?.phase === "ride" ? drive.trip.to : shared.stop;
    ring.current.visible = at !== null;
    if (!at) return;
    // On the street before the kerb, not on the pavement.
    ring.current.position.set(at.x + Math.sin(at.heading) * -1.9, 0.05, at.z + Math.cos(at.heading) * -1.9);
    ring.current.scale.setScalar(prefersStill ? 1 : 1 + Math.sin(clock.elapsedTime * 3) * 0.05);
  });
  return (
    <mesh ref={ring} rotation-x={-Math.PI / 2} renderOrder={1} visible={false}>
      <ringGeometry args={[1.55, 1.85, 40]} />
      <meshBasicMaterial color="#ffb627" transparent opacity={0.8} depthWrite={false} toneMapped={false} polygonOffset polygonOffsetFactor={-4} polygonOffsetUnits={-8} />
    </mesh>
  );
}

/** How far the motorbike of the driver leans, for whoever sits on it. */
const lean = { roll: 0 };
function Driver({ coat }: { coat: string }) {
  const now = useMemo<VehicleNow>(() => ({ x: 0, y: 0, z: 0, heading: 0, rolled: 0, steer: 0, pitch: 0, roll: 0 }), []);
  const hat = useActorShapes("/models/own-car.glb")["helmet"]!;
  const paint = useMemo(() => createActorMaterial({ roll: { value: new THREE.Vector2() } }), []);
  useEffect(() => () => paint.dispose(), [paint]);
  const helmet = useRef<THREE.Mesh>(null);
  const spot = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const own = helmet.current;
    if (!own) return;
    const { hire } = ojek;
    own.visible = Boolean(live.film) && hire !== null && covered(hire.me) && ["climbs", "rides", "down"].includes(hire.phase);
    if (!own.visible) return;
    const { places, turns } = live.body;
    own.quaternion.copy(turns[HEAD]!);
    own.position.copy(spot.copy(ON_HEAD).applyQuaternion(own.quaternion).add(places[HEAD]!));
    own.applyMatrix4(live.figure);
  }, AFTER);
  return (
    <>
      <Vehicle
        shape="matic"
        colour={coat}
        rider="matic-ojol"
        where={(dt) => {
          const { hire } = ojek;
          if (!hire || hire.phase === "searching") return null;
          const { runner, way, at } = hire;
          const bend = hire.turn ? 0 : bendAt(way.track, runner.distance);
          const soft = 1 - Math.exp(-dt * 6);
          now.rolled += runner.speed * dt;
          now.steer += (Math.max(-0.4, Math.min(0.4, bend * 2.4)) - now.steer) * soft;
          now.roll += (Math.max(-0.4, Math.min(0.4, Math.atan((bend * runner.speed * runner.speed) / 9.81))) - now.roll) * soft;
          lean.roll = now.roll;
          return Object.assign(now, { x: at.x, z: at.z, heading: at.heading });
        }}
      />
      <mesh ref={helmet} geometry={hat} material={paint} visible={false} castShadow />
    </>
  );
}

// ---- The ride as a scene ----

const [eye, aim, want] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
/** Ahead of the motorbike, to its left and up; what it looks at likewise; and how long. All of it over the street. */
const SHOTS = [
  { at: [-4.6, 0.9, 2.1], to: [5, 0, 1.2], long: 9 },
  { at: [4.4, 1.3, 1.45], to: [-0.6, 0, 1.15], long: 7 },
  { at: [-3.4, -1.1, 1.35], to: [6, 0.4, 1.3], long: 8 },
] as const;
/** The camera and the player's body while they get on, ride and get off. */
export function createRideFilm(): Film {
  let [time, cut, first] = [0, -1, true];
  return {
    act(body: Body, dt) {
      const { hire } = ojek;
      if (!hire) return;
      const { me, at, runner } = hire;
      time += dt;
      const onSeat = seated(me);
      const floor = 0;
      Object.assign(body.root, onSeat ? { x: at.x, y: floor, z: at.z, yaw: at.heading } : { x: me.x, y: groundAt(me), z: me.z, yaw: me.heading });
      lay(body, poseOf(me, time, at, floor, SEAT, runner.speed));
      if (onSeat) tilt(body, lean.roll);
      layHands(body, body.handPlaces, body.handTurns);
    },
    shoot(camera, dt) {
      const { hire } = ojek;
      if (!hire) return;
      const { at, runner, way } = hire;
      const riding = hire.phase === "rides" && !hire.turn;
      let shot = 0;
      if (riding) for (let left = hire.time % SHOTS.reduce((sum, { long }) => sum + long, 0); left > SHOTS[shot]!.long; shot++) left -= SHOTS[shot]!.long;
      const { at: from, to } = SHOTS[shot]!;
      // Along the way itself, so that the camera takes the bends too and never enters a house.
      const spot = (ahead: number, left: number) => {
        const d = runner.distance + ahead;
        const p = riding && d > 0 && d < way.track.length ? placeRunner(way.track, { ...runner, distance: d, side: runner.side * 0.6 }) : { x: at.x - Math.sin(at.heading) * ahead, z: at.z - Math.cos(at.heading) * ahead, heading: at.heading };
        return { x: p.x - Math.cos(p.heading) * left, z: p.z + Math.sin(p.heading) * left };
      };
      const [a, b] = riding ? [spot(from[0], from[1]), spot(to[0], to[1])] : [spot(-2.9, hire.me.side * -2.3), spot(0, 0)];
      want.set(a.x, riding ? from[2] : 1.75, a.z);
      if (first || (cut !== shot && riding)) eye.copy(want);
      else eye.lerp(want, 1 - Math.exp(-dt * (riding ? 7 : 2.4)));
      want.set(b.x, riding ? to[2] : 1.0, b.z);
      if (first || (cut !== shot && riding)) aim.copy(want);
      else aim.lerp(want, 1 - Math.exp(-dt * 6));
      cut = riding ? shot : -1;
      first = false;
      camera.position.copy(eye);
      camera.lookAt(aim);
      if (camera.fov !== 52) {
        camera.fov = 52;
        camera.updateProjectionMatrix();
      }
    },
  };
}

export function OjekWorld() {
  const [shown, setShown] = useState<{ look: string; colour: string } | null>(null);
  const [driver, setDriver] = useState<string | null>(null);
  const address = useAccount((s) => s.address);
  const kind = useAccount((s) => s.kind);
  // Every account has a card of its own.
  useEffect(openCard, [address, kind]);
  useFrame((_, delta) => {
    stepOjek(delta);
    stepShared(delta);
    const { figure, hire } = ojek;
    if ((figure?.look ?? null) !== (shown?.look ?? null) || (figure && shown && figure.colour !== shown.colour)) setShown(figure && { look: figure.look, colour: figure.colour });
    if ((hire?.driver.plate ?? null) !== driver) setDriver(hire?.driver.plate ?? null);
  }, -3);
  return (
    <group name="ojek-world">
      <Arrow />
      <Ring />
      <Suspense fallback={null}>{shown && <Passenger key={`${shown.look}${shown.colour}`} {...shown} />}</Suspense>
      <Pillions />
      <Suspense fallback={null}>{driver && <Driver key={driver} coat="#0f5a4a" />}</Suspense>
    </group>
  );
}
