// Shows a scene. stage.ts decides what happens; here it gets its people, cars, things, lamp and
// camera. Whatever goes wrong, the camera and the keys go back to the player.
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Body } from "../../game/body.ts";
import { endFilm, type Film, startFilm } from "../../game/film.ts";
import { ACTOR_MODELS, useActorShapes } from "../../game/actors.ts";
import { onNight, setPower } from "../../game/light.ts";
import { applyLevel, quality } from "../../game/pace.ts";
import { patience } from "../../game/patient.ts";
import { useSettings } from "../../game/settings.ts";
import { groundAt } from "../../game/walk.ts";
import { live, prefersStill } from "../../game/world.ts";
import { setWorkshop } from "../../workshop/state.ts";
import plan from "../../workshop/plan.json" with { type: "json" };
import { WORKSHOP_STYLES } from "../quests.ts";
import { nightfall } from "../play.ts";
import { around, askQuiet, endQuiet, keepClear } from "../street.ts";
import { OldCar, Vehicle, type VehicleNow } from "../vehicles.tsx";
import type { Actor as Performer } from "./acting.ts";
import { type CarDef, type FilmDef, FILMS, fromFilmOrigin, OLD_CAR, type ThingDef } from "./catalog.ts";
import { setMouth } from "./mouth.ts";
import { createPuppet, PlayerPuppet, Puppet } from "./Puppet.tsx";
import { lamp, shine } from "./lamp.ts";
import { Props, Torch } from "./props.tsx";
import { Ready } from "./Ready.tsx";
import { skinOf } from "./skin.ts";
import { sceneSound } from "./sounds.ts";
import { HEAD, createStage, heldAt, type Stage, stepStage, settle } from "./stage.ts";
import { type ActiveFilmSession, useFilms } from "./store.ts";
import { hush, readyVoices } from "./voice.ts";

const night = { value: 0 };
onNight((on) => (night.value = on));

function Person({ stage, performer }: { stage: Stage; performer: Performer }) {
  const group = useRef<THREE.Group>(null);
  const skeleton = useMemo(() => createPuppet(), []);
  const { role } = performer;
  useFrame(() => {
    const own = group.current;
    if (!own) return;
    const { root } = performer.body;
    own.position.set(root.x, root.y, root.z);
    own.rotation.y = root.yaw;
    // Whoever waits for their entrance does so far away.
    own.visible = root.z < 26;
    performer.places.forEach((place, i) => skeleton.bones[i]!.position.copy(place));
    performer.turns.forEach((turn, i) => skeleton.bones[i]!.quaternion.copy(turn));
    setMouth(skeleton, performer.lips);
  }, 0.5);
  return (
    <group ref={group} visible={!stage.done}>
      <Suspense fallback={null}>
        {role.id === "player" ? <PlayerPuppet skeleton={skeleton} /> : <Puppet who={role.who} skeleton={skeleton} colour={role.colour} />}
      </Suspense>
    </group>
  );
}

function FilmCar({ stage, car, style }: { stage: Stage; car: CarDef; style: string }) {
  const look = car.style ? WORKSHOP_STYLES.find(({ id }) => id === style) : undefined;
  const shape = useActorShapes(ACTOR_MODELS.vehicles)[look?.carModel ?? car.shape];
  useEffect(() => void (shape && stage.skins.set(car.id, skinOf(shape))), [stage, car.id, shape]);
  const now = useMemo<VehicleNow>(() => ({ x: 0, y: 0, z: 0, heading: 0, rolled: 0, steer: 0, pitch: 0, roll: 0 }), []);
  return (
    <Vehicle
      shape={look?.carModel ?? car.shape}
      colour={look?.carColour ?? car.colour}
      rider={car.rider}
      glare={stage.def.night && car.shape !== "matic"}
      where={() => {
        const at = stage.cars.get(car.id)!;
        const y = stage.ground?.(at.x, at.z) ?? 0;
        now.y += (y - now.y) * 0.25;
        return Object.assign(now, { x: at.x, z: at.z, heading: at.heading, rolled: at.rolled, steer: at.steer, pitch: at.dip.at, roll: at.lean.at, show: Math.abs(at.x) < (stage.def.wide ?? 18.5) && stage.time >= (car.from ?? -1) && stage.time < (car.until ?? Infinity) });
      }}
    />
  );
}

const BAYS = plan.bays as [number, number][];

/** What somebody carries: plain boxes and tubes, which is all one sees of it. */
function Thing({ stage, thing }: { stage: Stage; thing: ThingDef }) {
  const group = useRef<THREE.Group>(null);
  const [at, eyes] = useMemo(() => [new THREE.Vector3(), new THREE.Vector3()], []);
  useFrame(() => {
    const own = group.current;
    if (!own) return;
    own.visible = stage.time >= (thing.from ?? -1) && stage.time < (thing.until ?? Infinity);
    heldAt(stage, thing.holder, thing.hand, at);
    const { root } = stage.actors.get(thing.holder)!.body;
    // A hand is a little further out than its wrist.
    eyes.set(-Math.sin(root.yaw), 0, -Math.cos(root.yaw));
    own.position.copy(at).addScaledVector(eyes, 0.09);
    own.rotation.y = root.yaw;
  }, 0.6);
  return (
    <group ref={group}>
      {thing.kind === "camera" && (
        <group position={[0, 0.045, 0]}>
          <mesh castShadow><boxGeometry args={[0.13, 0.085, 0.055]} /><meshStandardMaterial color="#17181a" roughness={0.55} /></mesh>
          <mesh position={[0, 0, -0.055]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.031, 0.034, 0.07, 18]} /><meshStandardMaterial color="#0d0e10" roughness={0.3} /></mesh>
          <mesh position={[0, 0.03, 0.01]}><boxGeometry args={[0.132, 0.022, 0.056]} /><meshStandardMaterial color="#8d8f91" roughness={0.4} metalness={0.7} /></mesh>
        </group>
      )}
      {thing.kind === "bag" && (
        // Takeaway in paper, by its two handles.
        <group position={[0, -0.03, 0]}>
          {[-0.035, 0.035].map((x) => <mesh key={x} position={[x * 0.5, -0.05, 0]} rotation={[0, Math.PI / 2, x * 5]}><torusGeometry args={[0.05, 0.004, 6, 14, Math.PI]} /><meshLambertMaterial color="#7d5f3d" /></mesh>)}
          <mesh castShadow position={[0, -0.18, 0]}><boxGeometry args={[0.13, 0.26, 0.22]} /><meshLambertMaterial color="#9a7850" /></mesh>
          {[-0.0655, 0.0655].map((x) => <mesh key={x} position={[x, -0.17, 0]} rotation-y={Math.sign(x) * Math.PI / 2}><planeGeometry args={[0.11, 0.08]} /><meshLambertMaterial color="#e2d5bb" /></mesh>)}
        </group>
      )}
      {thing.kind === "phone" && (
        <group position={[-0.02, 0.05, 0.05]} rotation={[0.35, 0.2, 0.12]}>
          <mesh castShadow><boxGeometry args={[0.012, 0.15, 0.074]} /><meshStandardMaterial color="#101114" roughness={0.25} metalness={0.4} /></mesh>
          <mesh position={[-0.0065, 0, 0]} rotation-y={-Math.PI / 2}><planeGeometry args={[0.066, 0.138]} /><meshBasicMaterial color="#8fb6ff" /></mesh>
        </group>
      )}
      {thing.kind === "papers" && (
        // The book of a vehicle, open at the page with the numbers.
        <group position={[0, 0.03, 0.02]} rotation={[-0.75, 0, 0]}>
          {[-1, 1].map((side) => <mesh key={side} position={[side * 0.056, 0, 0]} rotation-y={side * -0.22} castShadow><boxGeometry args={[0.112, 0.158, 0.004]} /><meshStandardMaterial color={side < 0 ? "#d8cfae" : "#cfc49c"} roughness={0.9} /></mesh>)}
          {[-1, 1].flatMap((side) => [0.045, 0.02, -0.005, -0.03].map((y) => <mesh key={`${side}${y}`} position={[side * 0.056, y, 0.0085]} rotation-y={side * -0.22}><planeGeometry args={[0.08, 0.006]} /><meshBasicMaterial color="#4a4233" side={THREE.DoubleSide} /></mesh>))}
        </group>
      )}
      {thing.kind === "torch" && <Torch stage={stage} thing={thing} />}
      {thing.kind === "wrench" && (
        <mesh rotation-x={0.5} castShadow><boxGeometry args={[0.02, 0.016, 0.24]} /><meshStandardMaterial color="#9aa0a4" metalness={0.9} roughness={0.35} /></mesh>
      )}
      {thing.kind === "thermos" && (
        <mesh castShadow><cylinderGeometry args={[0.05, 0.05, 0.28, 18]} /><meshStandardMaterial color="#a33a2a" roughness={0.4} /></mesh>
      )}
    </group>
  );
}

const [right, toEye, sway] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
/** The lamp of the crew: half in front of whoever is in the picture, a little above, and to one side. */
/** The picture the lamp stands ready for. In a new one it is there at once, it does not fly over. */
let lampFor: { stage: Stage | null; shot: number } = { stage: null, shot: -1 };
function light(stage: Stage, dt: number) {
  const { camera, def, shot } = stage;
  const { side = 1, colour = "#ffd9ae", power = 1 } = def.shots[shot]!.lamp ?? {};
  toEye.copy(camera.at).sub(camera.aim).setY(0);
  const far = Math.min(3.4, toEye.length() * 0.62);
  toEye.normalize();
  right.set(toEye.z, 0, -toEye.x);
  sway.copy(camera.aim).addScaledVector(toEye, far * 0.72).addScaledVector(right, far * 0.8 * side);
  sway.y = Math.max(1.9, camera.aim.y + 0.9);
  const { x, z } = fromFilmOrigin(def.origin, sway.x, sway.z);
  sway.set(x, def.floor + sway.y, z);
  if (camera.cut || !dt || lampFor.stage !== stage || lampFor.shot !== shot) lamp.at.copy(sway);
  else lamp.at.lerp(sway, 1 - Math.exp(-dt * 4));
  lampFor = { stage, shot };
  lamp.colour.set(colour);
  // By day it only opens the shadows under the brows.
  lamp.power = power * (def.dim ?? 1) * (2.2 + night.value * 5.5) * Math.max(1, (far / 1.6) ** 2 * 0.8);
  shine();
}

function Scene({ session, def }: { session: ActiveFilmSession; def: FilmDef }) {
  const still = prefersStill || !useSettings.getState().shake;
  const stage = useMemo(() => {
    const ground = (x: number, z: number) => {
      const p = fromFilmOrigin(def.origin, x, z);
      return groundAt(p) - def.floor;
    };
    const made = createStage(def, { still, ground });
    if (def.choices) made.stay = def.choices[session.interactiveChoice];
    return made;
  }, [def]); // eslint-disable-line react-hooks/exhaustive-deps
  const style = session.chosenStyle ?? "restore";
  const me = stage.actors.get("player");

  // A weak device needs its strength for faces and hands: the far end of the street can wait until the scene is over.
  useEffect(() => {
    if (quality.reach > 0.6) return;
    quality.reach *= 0.6;
    return applyLevel;
  }, []);
  useEffect(() => {
    if (def.night) nightfall();
    if (def.quiet) askQuiet("film", around(def.origin, def.quiet));
    const turn = new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, def.origin.facing);
    const from = new THREE.Vector3(def.origin.x, def.floor, def.origin.z);
    const [eye, aim] = [new THREE.Vector3(), new THREE.Vector3()];
    const heard = new Set<number>();
    const happened = new Set<number>();
    let calm = 0;
    let waited = patience.skipped;
    readyVoices(def.lines.map(({ text }) => text));
    let begun = 0;
    const sound = def.sound && sceneSound(def.sound);

    // Where cameras stand in this scene; one that goes along with somebody has no place of its own.
    const spots = def.shots.flatMap(({ from: a, to: b, follow }) => (follow ? [] : [a, b ?? a].map(([x, , z]) => fromFilmOrigin(def.origin, x, z))));
    let checked = 0;
    // The mains, as far as they are in this moment.
    const mains = () => {
      let much = was;
      for (const { t, to, over } of def.power ?? []) if (stage.time >= t) much += (to - much) * Math.min(1, over > 0 ? (stage.time - t) / over : 1);
      return Math.round(much * 60) / 60;
    };
    const was = def.power?.[0]?.t === 0 ? def.power[0].to : 1;
    const clear = (unseen: boolean, dt: number) => {
      if (!unseen && (checked += dt) < 0.2) return;
      checked = 0;
      const crowd = live.people;
      if (!crowd) return;
      eye.copy(stage.camera.at).applyQuaternion(turn).add(from);
      aim.copy(stage.camera.aim).applyQuaternion(turn).add(from).sub(eye).setY(0).normalize();
      keepClear(crowd.people, (person) => crowd.release(person as (typeof crowd.people)[number]), spots, eye, aim, unseen);
    };

    const step = (delta: number) => {
      const films = useFilms.getState();
      if (films.active?.id !== session.id) return;
      const dt = Math.min(delta, 0.05);
      // Dark until everybody is there: their materials are made for the first picture, which takes a moment.
      if (!begun) {
        // Whatever still waits for its shader is left out of the picture, so nobody may see it yet.
        calm = delta < 0.09 && patience.skipped === waited ? calm + 1 : 0;
        waited = patience.skipped;
        clear(true, 0);
        if (calm < 5 && performance.now() - opened < 6000) return stepStage(stage, 0);
        begun = performance.now();
        if (stage.skins.size) settle(stage);
        films.setDark(false);
        sound?.start(() => stage.time);
      }
      if (def.choices) stage.stay = def.choices[films.active.interactiveChoice];
      stepStage(stage, dt);
      if (def.power) setPower(mains());
      clear(stage.camera.cut, dt);
      def.noises?.forEach((noise, i) => {
        if (heard.has(i) || stage.time < noise.t) return;
        heard.add(i);
        live.noises.push({ kind: noise.kind, ...fromFilmOrigin(def.origin, noise.x, noise.z) });
      });
      events();
      films.setSubtitle(stage.line ? { speaker: stage.line.speaker, text: stage.line.text } : null);
      if (stage.done) films.finish(false);
    };
    const events = () =>
      def.events?.forEach(({ t, open, look, style: styled }, i) => {
        if (happened.has(i) || stage.time < t) return;
        happened.add(i);
        if (open) stage.doorGoal = [...open];
        setWorkshop({ ...(open ? { open } : {}), ...(look ? { look } : {}), style: styled ? style : look === "before" ? null : style });
      });
    const opened = performance.now();
    if (def.doors) setWorkshop({ open: def.doors });
    if (def.power) setPower(was);
    // How the place looks can change in the dark. What moves waits until somebody sees it.
    const first = def.events?.find(({ t, look }) => t === 0 && look);
    if (first) setWorkshop({ look: first.look!, style: first.style ? style : first.look === "before" ? null : style });

    const film: Film = {
      // In a scene the player has hands like everybody else: PlayerPuppet.
      player: false,
      act(body: Body, dt) {
        step(dt);
        if (!me) return;
        const { root } = me.body;
        const at = fromFilmOrigin(def.origin, root.x, root.z);
        Object.assign(body.root, { x: at.x, y: def.floor + root.y, z: at.z, yaw: def.origin.facing + root.yaw });
        body.places.forEach((place, i) => place.copy(me.places[i]!));
        body.turns.forEach((bone, i) => bone.copy(me.turns[i]!));
      },
      shoot(view, dt) {
        eye.copy(stage.camera.at).applyQuaternion(turn).add(from);
        aim.copy(stage.camera.aim).applyQuaternion(turn).add(from);
        view.position.copy(eye);
        view.lookAt(aim);
        // Tall screens see less to the sides, so they step back with the lens.
        const fov = view.aspect < 1.2 ? Math.min(74, stage.camera.fov * (1.2 / view.aspect) ** 0.75) : stage.camera.fov;
        if (Math.abs(view.fov - fov) > 0.02) {
          view.fov = fov;
          view.updateProjectionMatrix();
        }
        light(stage, dt);
      },
    };
    if (!startFilm(film)) {
      useFilms.getState().finish(true);
      return;
    }
    if (import.meta.env.DEV) (window as unknown as { stage: Stage }).stage = stage;
    return () => {
      hush();
      sound?.stop();
      endQuiet("film");
      // Whoever wants it dark after the scene says so: play.ts.
      if (def.power) setPower(1);
      if (live.film === film) endFilm();
    };
  }, [stage, def, session.id, style, me]);

  return (
    <group name={`film-${def.id}`} position={[def.origin.x, def.floor, def.origin.z]} rotation-y={def.origin.facing}>
      {[...stage.actors.values()].map((performer) => <Person key={performer.role.id} stage={stage} performer={performer} />)}
      <Suspense fallback={null}>
        {def.cars?.map((car) => <FilmCar key={car.id} stage={stage} car={car} style={style} />)}
        {def.tarp && (
          <OldCar
            {...OLD_CAR}
            y={0}
            cover={(drape) => {
              stage.drape = drape;
              const { from, until } = def.tarp!;
              return stage.time >= until ? null : Math.max(0, (stage.time - from) / (until - from));
            }}
          />
        )}
      </Suspense>
      {def.doors && <Doors stage={stage} />}
      {def.props && <Suspense fallback={null}><Props stage={stage} props={def.props} /></Suspense>}
      {def.things?.map((thing, i) => <Thing key={i} stage={stage} thing={thing} />)}
    </group>
  );
}

/**
 * The shutters of the workshop go where the scene has them, to the hair: hands are on them. The hall
 * moves them by a clock of its own, which runs apart from the scene's as soon as a picture is late.
 */
function Doors({ stage }: { stage: Stage }) {
  const { scene } = useThree();
  const found = useRef<(THREE.Object3D | null)[]>([null, null]);
  const { x, z } = stage.def.origin;
  useFrame(() => {
    if (!found.current[1]) {
      const box = new THREE.Box3();
      scene.traverse((group) => {
        if (Math.hypot(group.position.x - x, group.position.z - z) > 0.01) return;
        for (const piece of group.children) {
          if (piece.children.length === 0 || !piece.children.every((part) => (part as THREE.Mesh).isMesh)) continue;
          box.makeEmpty();
          for (const { geometry } of piece.children as THREE.Mesh[]) {
            if (!geometry.boundingBox) geometry.computeBoundingBox();
            box.union(geometry.boundingBox!);
          }
          // One leaf as wide as its bay, and thin.
          BAYS.forEach(([from, to], i) => {
            if (Math.abs(box.min.x - from) < 0.12 && Math.abs(box.max.x - to) < 0.12 && box.max.z - box.min.z < 0.4) found.current[i] = piece;
          });
        }
      });
    }
    found.current.forEach((door, i) => door && (door.position.y = stage.doors[i as 0 | 1] * HEAD));
  }, 0.5);
  return null;
}

/** Part of the mission world. While no scene runs, it only makes the next ones ready. */
export function FilmPlayer() {
  const active = useFilms((s) => s.active);
  if (!active) return <Ready />;
  return <Scene key={`${active.id}${active.replay}`} session={active} def={FILMS[active.id]} />;
}
