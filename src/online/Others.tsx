// The other players: on foot in what they wear, on their motorbike or in their car, each with
// their name overhead. Only the nearest are drawn; the map and the phone know them all.
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Kind } from "../chain/toko.ts";
import { createBody, stepBody } from "../game/body.ts";
import { byPart, saleOf } from "../game/fleet.ts";
import { partOf } from "../game/car-parts.ts";
import { createFeel } from "../game/feel.ts";
import { createSkeleton } from "../game/film.ts";
import { createMotion, stepMotion } from "../game/motion.ts";
import { usePlayer } from "../game/people.ts";
import { CUT, Hands, Piece, PLAIN, Worn } from "../game/Player.tsx";
import { LOOSE } from "../game/drape.ts";
import { SIGN_FONT } from "../game/textures.ts";
import { groundAt } from "../game/walk.ts";
import { isLowPower, live, useWorld, whereabouts } from "../game/world.ts";
import { MODEL } from "../shop/fit.ts";
import type { Garment } from "../shop/wardrobe.ts";
import { Vehicle, type VehicleNow } from "../missions/vehicles.tsx";
import { nameOf } from "./names.ts";
import { stepArena } from "./arena.ts";
import { stepStreetRace } from "./race.ts";
import { Signs } from "./Signs.tsx";
import { IN_CAR, ON_BIKE, ON_FOOT, PILLION, SEATED } from "./protocol.ts";
import { nearest, type Other, others, useOnline } from "./town.ts";

const MOST_SHOWN = isLowPower ? 4 : 8;
/** Metres. */
const FAR = 220;
const [NAMES_TO, WALKERS_TO] = [55, 90];

/** What was bought, in a size that fits the model: nobody's own size is sent. */
const garment = (piece: [number, number] | null): Garment | null => {
  if (!piece) return null;
  const kind = piece[0] as Kind;
  return { kind, rgb: piece[1], size: { name: "M", around: CUT[kind].around, length: CUT[kind].length } };
};

function Walker({ one }: { one: Other }) {
  const { woman, top, bottom } = one.look;
  const figures = usePlayer(woman ? "woman" : "man");
  const group = useRef<THREE.Group>(null);
  const own = useMemo(() => ({ skeleton: createSkeleton(true), body: createBody(), motion: createMotion(), feel: createFeel(), turn: new THREE.Quaternion(), up: new THREE.Vector3(0, 1, 0), lift: 0 }), []);
  const [upper, lower] = useMemo(() => [garment(top), garment(bottom)], [top?.[0], top?.[1], bottom?.[0], bottom?.[1]]);
  const plain = (name: string) => (
    <Piece figure={figures[name]!} skeleton={own.skeleton} dye={PLAIN} trousers={name === "own-bottom"} loose={name === "own-bottom" ? LOOSE.trousers : name === "own-top" ? (woman ? LOOSE.sweater : LOOSE.tee) : undefined} />
  );

  useFrame(({ camera }, delta) => {
    const [mesh, track] = [group.current, others.tracks.get(one.id)];
    if (!mesh) return;
    const now = track?.now;
    const near = now && Math.hypot(now.x - camera.position.x, now.z - camera.position.z) < WALKERS_TO;
    mesh.visible = Boolean(near && (now.how === ON_FOOT || now.how === SEATED));
    if (!mesh.visible || !now) return void (own.body.own.fresh = true);
    const dt = Math.min(delta, 0.1);
    const { body, motion, skeleton } = own;
    const speed = Math.hypot(now.vx, now.vz);
    const rise = dt > 0 ? (now.lift - own.lift) / dt : 0;
    own.lift = now.lift;
    const wants = speed > 0.35;
    stepMotion(motion, { speed, wants, lift: now.lift > 0.03 ? now.lift : 0, rise, pivot: false, boarding: null, seated: false, resting: false }, dt);
    stepBody(body, { x: now.x, z: now.z, vx: now.vx, vz: now.vz, lift: now.lift, rise, facing: now.heading, state: motion.state, since: motion.since, wants, tall: 1, broad: 1, feel: own.feel }, (x, z) => groundAt({ x, z, storey: 0 }), dt);
    mesh.position.set(body.root.x, body.root.y, body.root.z);
    mesh.quaternion.setFromAxisAngle(own.up, body.root.yaw);
    skeleton.bones.forEach((bone, i) => {
      const hand = i - body.places.length;
      bone.position.copy(hand < 0 ? body.places[i]! : body.handPlaces[hand]!);
      bone.quaternion.copy(hand < 0 ? body.turns[i]! : body.handTurns[hand]!);
    });
  });

  return (
    <group ref={group} visible={false}>
      {own.skeleton.bones.map((bone) => (
        <primitive key={bone.name} object={bone} />
      ))}
      {plain("self")}
      <Hands figure={figures["own-top"]!} size={woman ? 0.93 : 1} of={own.body} />
      <Suspense fallback={plain("own-top")}>{upper ? <Worn garment={upper} body={MODEL} skeleton={own.skeleton} /> : plain("own-top")}</Suspense>
      <Suspense fallback={plain("own-bottom")}>{lower ? <Worn garment={lower} body={MODEL} skeleton={own.skeleton} /> : plain("own-bottom")}</Suspense>
    </group>
  );
}

/** One of the two vehicles, while they are in or on it. */
function Wheels({ one, how }: { one: Other; how: typeof ON_BIKE | typeof IN_CAR }) {
  const spot = useRef<VehicleNow>({ x: 0, y: 0, z: 0, heading: 0, rolled: 0, steer: 0, pitch: 0, roll: 0, show: false });
  const before = useRef({ heading: 0, floor: 0 });
  const where = (dt: number) => {
    const now = others.tracks.get(one.id)?.now;
    const own = spot.current;
    if (!now || now.how !== how) return Object.assign(own, { show: false });
    const turned = dt > 0 ? Math.atan2(Math.sin(now.heading - before.current.heading), Math.cos(now.heading - before.current.heading)) / dt : 0;
    const floor = groundAt({ x: now.x, z: now.z, storey: 0 });
    const ease = 1 - Math.exp(-dt * 7);
    before.current.floor = own.show && Math.abs(floor - before.current.floor) < 0.5 ? before.current.floor + (floor - before.current.floor) * ease : floor;
    before.current.heading = now.heading;
    // The motorbike leans into a corner, the car a little out of it.
    const lean = how === ON_BIKE ? Math.max(-0.55, Math.min(0.55, (turned * now.speed) / 11)) : Math.max(-0.05, Math.min(0.05, (-turned * now.speed) / 260));
    return Object.assign(own, { x: now.x, y: before.current.floor, z: now.z, heading: now.heading, rolled: own.rolled + now.speed * dt, steer: now.steer, roll: own.show ? own.roll + (lean - own.roll) * ease : 0, show: true });
  };
  const known = byPart(how === ON_BIKE ? one.look.bike : one.look.car);
  const { model, coat, kind } = known ?? saleOf(how === ON_BIKE ? "bebek" : "coupe");
  return kind === "bike" ? <Vehicle key={model} shape={model} rider={model} colour={coat} where={where} /> : <Vehicle key={model} shape={model} colour={partOf(one.look.paint)?.colour?.[1] ?? coat} where={where} />;
}

/** The name overhead, and for a moment what they said. */
function Tag({ one }: { one: Other }) {
  const sprite = useRef<THREE.Sprite>(null);
  const parts = useMemo(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 640, height: 224 });
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return { canvas, texture, material: new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, fog: false, toneMapped: false }), shown: "" };
  }, []);
  useEffect(() => () => {
    parts.texture.dispose();
    parts.material.dispose();
  }, [parts]);
  useFrame(({ camera }) => {
    const mesh = sprite.current;
    const now = others.tracks.get(one.id)?.now;
    if (!mesh) return;
    const far = now ? Math.hypot(now.x - camera.position.x, now.z - camera.position.z) : Infinity;
    // Whoever sits behind somebody has their name left out: it would hang in the driver's face.
    mesh.visible = far < NAMES_TO && !live.film && now?.how !== PILLION;
    if (!now || !mesh.visible) return;
    const line = others.lines.get(one.id);
    const said = line && line.until > performance.now() ? line.text : "";
    const mic = useOnline.getState().people[one.id]?.mic ?? false;
    const words = `${nameOf(one.name)}|${said}|${mic}`;
    if (words !== parts.shown) {
      parts.shown = words;
      paint(parts.canvas, nameOf(one.name), said, mic);
      parts.texture.needsUpdate = true;
    }
    const high = now.how === IN_CAR ? 1.75 : now.how === ON_BIKE ? 2.0 : 2.02;
    mesh.position.set(now.x, groundAt({ x: now.x, z: now.z, storey: 0 }) + now.lift + high + Math.min(0.9, far * 0.016), now.z);
    // Grows with the distance, so that it can still be read across a street.
    const size = Math.max(0.62, Math.min(2.6, far * 0.066));
    mesh.scale.set(size * (640 / 224), size, 1);
    parts.material.opacity = Math.min(1, (NAMES_TO - far) / 12);
  });
  return <sprite ref={sprite} material={parts.material} visible={false} renderOrder={5} />;
}
function paint(canvas: HTMLCanvasElement, name: string, said: string, mic: boolean) {
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, 640, 224);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const plate = (text: string, y: number, size: number, back: string, front: string) => {
    ctx.font = `700 ${size}px ${SIGN_FONT}`;
    const wide = Math.min(628, ctx.measureText(text).width + 44);
    ctx.fillStyle = back;
    ctx.beginPath();
    ctx.roundRect(320 - wide / 2, y - size * 0.72, wide, size * 1.44, 14);
    ctx.fill();
    ctx.fillStyle = front;
    ctx.fillText(text, 320, y + 3, 590);
  };
  if (said) plate(said, 58, 62, "#fbfaf6", "#17191b");
  // An open microphone, drawn: not every font has a sign for it.
  plate(mic ? `\u2003${name}` : name, 166, 58, "rgb(16 18 20 / 0.86)", "#ffffff");
  if (!mic) return;
  const x = 320 - Math.min(590, ctx.measureText(`\u2003${name}`).width) / 2 + 20;
  ctx.fillStyle = ctx.strokeStyle = "#7fdc9f";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(x - 9, 136, 18, 36, 9);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, 160, 18, 0, Math.PI);
  ctx.moveTo(x, 178);
  ctx.lineTo(x, 192);
  ctx.stroke();
}

export function Others() {
  const people = useOnline((s) => s.people);
  const [shown, setShown] = useState<number[]>([]);
  const since = useRef(1);
  useFrame((_, delta) => {
    const now = performance.now();
    for (const track of others.tracks.values()) track.step(now);
    stepStreetRace(Math.min(delta, 0.1));
    stepArena(Math.min(delta, 0.1));
    if (live.alone) return void (shown.length && setShown([]));
    since.current += delta;
    if (since.current < 0.4) return;
    since.current = 0;
    if (useWorld.getState().away) return void (shown.length && setShown([]));
    const me = whereabouts();
    // In a steady order, so that nobody is made anew because somebody else came closer.
    const ids = nearest(me.x, me.z).slice(0, MOST_SHOWN).filter(({ far }) => far < FAR).map(({ id }) => id).sort((a, b) => a - b);
    if (ids.join() !== shown.join()) setShown(ids);
  }, -2);
  return (
    <>
      <Signs />
      {shown.map((id) => people[id]).filter((one) => one !== undefined).map((one) => (
        <group key={one.id}>
          <Suspense fallback={null}>
            <Walker one={one} />
          </Suspense>
          <Suspense fallback={null}>
            <Wheels one={one} how={ON_BIKE} />
            <Wheels one={one} how={IN_CAR} />
          </Suspense>
          <Tag one={one} />
        </group>
      ))}
    </>
  );
}
