// Players on the back seat of other players, each in what they wear, and the ride as whoever sits there sees it.
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Kind } from "../chain/toko.ts";
import { createActorMaterial, useActorShapes } from "../game/actors.ts";
import { createBody } from "../game/body.ts";
import { LOOSE } from "../game/drape.ts";
import { createSkeleton, type Film } from "../game/film.ts";
import { usePlayer } from "../game/people.ts";
import { CUT, Hands, Piece, PLAIN, Worn } from "../game/Player.tsx";
import { groundAt } from "../game/walk.ts";
import { isLowPower, live } from "../game/world.ts";
import { type Other, others, useOnline } from "../online/town.ts";
import { MODEL } from "../shop/fit.ts";
import type { Garment } from "../shop/wardrobe.ts";
import { saddleOf } from "./play.ts";
import { lay, layHands, tilt } from "./pose.ts";
import { AFTER, covered, HEAD, ON_HEAD, poseOf, seated } from "./seat.ts";
import { follow, saddleBehind, shared } from "./shared.ts";

const FAR = 90;
const MOST = isLowPower ? 2 : 4;
const garment = (piece: [number, number] | null): Garment | null => {
  if (!piece) return null;
  const kind = piece[0] as Kind;
  return { kind, rgb: piece[1], size: { name: "M", around: CUT[kind].around, length: CUT[kind].length } };
};
function useHelmet() {
  const shape = useActorShapes("/models/own-car.glb")["helmet"]!;
  const paint = useMemo(() => createActorMaterial({ roll: { value: new THREE.Vector2() } }), []);
  useEffect(() => () => paint.dispose(), [paint]);
  return { shape, paint };
}

function Pillion({ one }: { one: Other }) {
  const { woman, top, bottom } = one.look;
  const figures = usePlayer(woman ? "woman" : "man");
  const { shape, paint } = useHelmet();
  const group = useRef<THREE.Group>(null);
  const helmet = useRef<THREE.Mesh>(null);
  const own = useMemo(() => ({ skeleton: createSkeleton(true), body: createBody(), up: new THREE.Vector3(0, 1, 0), floor: 0, lean: 0, heading: 0, seen: false }), []);
  const [upper, lower] = useMemo(() => [garment(top), garment(bottom)], [top?.[0], top?.[1], bottom?.[0], bottom?.[1]]);
  const plain = (name: string) => (
    <Piece figure={figures[name]!} skeleton={own.skeleton} dye={PLAIN} trousers={name === "own-bottom"} loose={name === "own-bottom" ? LOOSE.trousers : name === "own-top" ? (woman ? LOOSE.sweater : LOOSE.tee) : undefined} />
  );
  useFrame(({ clock }, delta) => {
    const [mesh, hat, rear] = [group.current, helmet.current, shared.rears.get(one.id)];
    if (!mesh || !hat) return;
    mesh.visible = Boolean(rear?.seen && seated(rear.figure));
    if (!rear || !mesh.visible) return void (own.seen = false);
    const { body, skeleton } = own;
    const { figure, host } = rear;
    const dt = Math.min(delta, 0.1);
    let [saddle, bike, speed] = [saddleOf(live.ride.spec.id), live.seen.ride as { x: number; z: number; heading: number }, live.ride.speed];
    if (host === null) {
      own.floor = live.cab.rideAt.y;
      mesh.position.copy(live.cab.rideAt);
      mesh.quaternion.copy(live.cab.rideTurn);
    } else {
      const now = others.tracks.get(host)?.now;
      if (!now) return void (mesh.visible = false);
      [saddle, bike, speed] = [saddleBehind(useOnline.getState().people[host]?.look.bike ?? 0), now, now.speed];
      const ease = 1 - Math.exp(-dt * 7);
      const floor = groundAt(now);
      const turned = dt > 0 ? Math.atan2(Math.sin(now.heading - own.heading), Math.cos(now.heading - own.heading)) / dt : 0;
      own.lean = own.seen ? own.lean + (Math.max(-0.55, Math.min(0.55, (turned * speed) / 11)) - own.lean) * ease : 0;
      own.floor = own.seen && Math.abs(floor - own.floor) < 0.5 ? own.floor + (floor - own.floor) * ease : floor;
      own.heading = now.heading;
      mesh.position.set(now.x, own.floor, now.z);
      mesh.quaternion.setFromAxisAngle(own.up, now.heading);
    }
    own.seen = true;
    lay(body, poseOf(figure, clock.elapsedTime, bike, own.floor, saddle, Math.abs(speed)));
    if (host !== null) tilt(body, own.lean);
    layHands(body, body.handPlaces, body.handTurns);
    skeleton.bones.forEach((bone, i) => {
      const hand = i - body.places.length;
      bone.position.copy(hand < 0 ? body.places[i]! : body.handPlaces[hand]!);
      bone.quaternion.copy(hand < 0 ? body.turns[i]! : body.handTurns[hand]!);
    });
    hat.visible = covered(figure);
    hat.quaternion.copy(body.turns[HEAD]!);
    hat.position.copy(ON_HEAD).applyQuaternion(hat.quaternion).add(body.places[HEAD]!);
  }, AFTER);
  return (
    <group ref={group} visible={false}>
      {own.skeleton.bones.map((bone) => (
        <primitive key={bone.name} object={bone} />
      ))}
      {plain("self")}
      <Hands figure={figures["own-top"]!} size={woman ? 0.93 : 1} of={own.body} />
      <Suspense fallback={plain("own-top")}>{upper ? <Worn garment={upper} body={MODEL} skeleton={own.skeleton} /> : plain("own-top")}</Suspense>
      <Suspense fallback={plain("own-bottom")}>{lower ? <Worn garment={lower} body={MODEL} skeleton={own.skeleton} /> : plain("own-bottom")}</Suspense>
      <mesh ref={helmet} geometry={shape} material={paint} castShadow />
    </group>
  );
}

/** The helmet of this player, while they sit behind somebody. */
function OwnHelmet() {
  const { shape, paint } = useHelmet();
  const helmet = useRef<THREE.Mesh>(null);
  const spot = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const [own, { me }] = [helmet.current, shared];
    if (!own) return;
    own.visible = Boolean(live.film) && me !== null && covered(me.figure);
    if (!own.visible) return;
    const { places, turns } = live.body;
    own.quaternion.copy(turns[HEAD]!);
    own.position.copy(spot.copy(ON_HEAD).applyQuaternion(own.quaternion).add(places[HEAD]!));
    own.applyMatrix4(live.figure);
  }, AFTER);
  return <mesh ref={helmet} geometry={shape} material={paint} visible={false} castShadow />;
}

/** Behind the motorbike, along the way it came: there is never a house in between. */
export function createBehindFilm(): Film {
  const [eye, aim, want] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const trail: { x: number; z: number }[] = [];
  let [time, first] = [0, true];
  return {
    act(body, dt) {
      const { me } = shared;
      if (!me) return;
      follow(me, dt);
      time += dt;
      const { figure, bike, floor, saddle, speed, lean } = me;
      const sits = seated(figure);
      Object.assign(body.root, sits ? { x: bike.x, y: floor, z: bike.z, yaw: bike.heading } : { x: figure.x, y: groundAt(figure), z: figure.z, yaw: figure.heading });
      lay(body, poseOf(figure, time, bike, floor, saddle, speed));
      if (sits) tilt(body, lean);
      layHands(body, body.handPlaces, body.handTurns);
    },
    shoot(camera, dt) {
      const { me } = shared;
      if (!me) return;
      const { bike, figure, speed, floor } = me;
      const last = trail[0];
      if (!last || Math.hypot(last.x - bike.x, last.z - bike.z) > 0.4) trail.unshift({ x: bike.x, z: bike.z });
      if (trail.length > 24) trail.pop();
      let from = { x: bike.x + Math.sin(bike.heading) * 4.6, z: bike.z + Math.cos(bike.heading) * 4.6 };
      const back = trail.find((p) => Math.hypot(p.x - bike.x, p.z - bike.z) > 4.6);
      if (back) from = back;
      const riding = figure.stage === "sits";
      // A little to the kerb, so that the driver is seen as well.
      const aside = riding ? 0.7 : figure.side * -2.2;
      want.set(from.x - Math.cos(bike.heading) * aside, floor + (riding ? 2.25 : 1.85), from.z + Math.sin(bike.heading) * aside);
      // After a jump of the line there is no flight across the town.
      const cut = first || eye.distanceTo(want) > 25;
      if (cut) eye.copy(want);
      else eye.lerp(want, 1 - Math.exp(-dt * (riding ? 3 + speed * 0.35 : 2.6)));
      const ahead = riding ? 3 : 0;
      want.set(bike.x - Math.sin(bike.heading) * ahead, floor + (riding ? 1.25 : 1), bike.z - Math.cos(bike.heading) * ahead);
      if (cut) aim.copy(want);
      else aim.lerp(want, 1 - Math.exp(-dt * 8));
      first = false;
      camera.position.copy(eye);
      camera.lookAt(aim);
      if (camera.fov !== 58) {
        camera.fov = 58;
        camera.updateProjectionMatrix();
      }
    },
  };
}

export function Pillions() {
  const people = useOnline((s) => s.people);
  const [shown, setShown] = useState<number[]>([]);
  const [riding, setRiding] = useState(false);
  useFrame(({ camera }) => {
    if ((shared.me !== null) !== riding) setRiding(!riding);
    const far = (id: number) => { const now = others.tracks.get(id)?.now; return now ? Math.hypot(now.x - camera.position.x, now.z - camera.position.z) : Infinity; };
    // Usually nobody at all.
    const ids = shared.rears.size === 0 ? [] : [...shared.rears].filter(([id, { host }]) => host === null || (!live.alone && far(id) < FAR)).sort(([a, x], [b, y]) => Number(y.host === null) - Number(x.host === null) || far(a) - far(b)).slice(0, MOST).map(([id]) => id).sort((a, b) => a - b);
    if (ids.length !== shown.length || ids.some((id, i) => id !== shown[i])) setShown(ids);
  });
  return (
    <>
      <Suspense fallback={null}>{riding && <OwnHelmet />}</Suspense>
      {shown.map((id) => people[id]).filter((one) => one !== undefined).map((one) => (
        <Suspense key={one.id} fallback={null}>
          <Pillion one={one} />
        </Suspense>
      ))}
    </>
  );
}
