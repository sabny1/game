import { inShowroom } from "../showroom/place.ts";
import { vigour } from "./condition.ts";
import { stepDrape } from "./drape.ts";
import { feel } from "./feel.ts";
import { graspOf, hands, stepHands } from "./hands.ts";
import { gripOn } from "./vehicles.ts";
import { pace, quality } from "./pace.ts";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { atCounter, inHall, inYard } from "./cafe.ts";
import { fromDistro, inDistro, offerAt } from "./distro.ts";
import { atMirror, stepShopping, viewOf } from "./shopping.ts";
import { cupGeometry } from "./Kedai.tsx";
import { stepCar } from "./car.ts";
import { BIKE_RIG, CAR_RIG, createChase, keepClear, stepChase } from "./chase.ts";
import { CURB_HEIGHT, KEDAI, PARKING, PARKING_RADIUS } from "./layout.ts";
import { stepRide } from "./ride.ts";
import { STATUS } from "../chain/kedai.ts";
import { useShop } from "../shop/store.ts";
import { indoors } from "./home.ts";
import { insideOf, insideWalls } from "./interiors.ts";
import { changeFloor, inGallery, inMuseum, museumWalls } from "./museum.ts";
import { DISTRO } from "./distro.ts";
import { looseHands, stepBody } from "./body.ts";
import { isDone, stepBoard } from "./boarding.ts";
import { placeFigure, rootOf, stepCarried } from "./carried.ts";
import { seatNear } from "./seats.ts";
import { stageAt } from "./stage.ts";
import { stepMotion } from "./motion.ts";
import { createSteady, createSteps } from "./steady.ts";
import { follow, spring, TUNE } from "./tuning.ts";
import { buildOf } from "../shop/fit.ts";
import { useWardrobe } from "../shop/wardrobe.ts";
import { canReach, clearWay, groundAt, paceOf, planWalls, stepWalk, upstairs } from "./walk.ts";
import { liveTexture, SIGN_FONT } from "./textures.ts";
import { canEnter, getUp, isLowPower, live, ownThings, prefersStill, sitDown, useWorld } from "./world.ts";
import { useSettings } from "./settings.ts";
import { lookThrough } from "./veil.ts";

/** Eyes on the motorbike and behind the wheel, from the middle of either, and how far down they look. */
const RIDER_EYES = { at: new THREE.Vector3(0, 1.5, 0.22), down: 0.17 };
const DRIVER_EYES = { at: new THREE.Vector3(0.37, 1.055, 0.4), down: 0.12 };
const STANDING = 1.62;
/** The body is worked out at least this often, in seconds, however slow the picture is. */
const FINE = 0.034;
/** At the till, looking at the barista and the menu above the bar. */
const COUNTER_EYE = new THREE.Vector3(KEDAI.x - 3.2, 1.9, KEDAI.z - 8);
const COUNTER_LOOK = new THREE.Vector3(KEDAI.x - 2.9, 1.78, KEDAI.z - 12);

/** A place in the clothes shop, in the world. */
const spot3 = (x: number, y: number, z: number) => {
  const at = fromDistro(x, z);
  return new THREE.Vector3(at.x, y + CURB_HEIGHT, at.z);
};

const NEEDLE = "#e0452b";
const MIRROR_PIXELS = 256;
/** Further than this the camera cuts, or it would fly through buildings. */
const JUMP = 25;
/** On the motorbike, as scripts/blender/motos.py has them: the clock, and the glass of the mirrors. */
const CLOCK = [0, 0.9812, -0.3507] as const;
const MIRRORS = [0.348, 1.133, -0.2635] as const;

/** The road behind, seen from the scooter. Refreshed a few times a second. */
function createMirror() {
  // Half floats keep the full brightness range until the glass is drawn.
  const target = new THREE.WebGLRenderTarget(MIRROR_PIXELS, MIRROR_PIXELS, { type: THREE.HalfFloatType });
  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 900);
  return { target, camera };
}

/** An old-fashioned round speedometer. */
function drawDial(ctx: CanvasRenderingContext2D, kmh: number) {
  const angle = (value: number) => Math.PI * (0.8 + (value / 120) * 1.4);
  ctx.setTransform(1, 0, 0, 1, 128, 128);
  ctx.fillStyle = "#efe6d2";
  ctx.fillRect(-128, -128, 256, 256);
  const shade = ctx.createRadialGradient(0, -20, 40, 0, 0, 128);
  shade.addColorStop(0, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(60,40,20,0.5)");
  ctx.fillStyle = shade;
  ctx.fillRect(-128, -128, 256, 256);
  ctx.strokeStyle = ctx.fillStyle = "#2a231c";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 21px ${SIGN_FONT}`;
  for (let v = 0; v <= 120; v += 10) {
    const [c, s] = [Math.cos(angle(v)), Math.sin(angle(v))];
    const major = v % 20 === 0;
    ctx.lineWidth = major ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(c * 108, s * 108);
    ctx.lineTo(c * (major ? 92 : 98), s * (major ? 92 : 98));
    ctx.stroke();
    if (major) ctx.fillText(String(v), c * 74, s * 74);
  }
  ctx.font = `600 16px ${SIGN_FONT}`;
  ctx.fillText("km/h", 0, 42);
  ctx.font = `800 34px ${SIGN_FONT}`;
  ctx.fillText(String(Math.round(kmh)), 0, 74);
  ctx.rotate(angle(kmh));
  ctx.fillStyle = NEEDLE;
  ctx.beginPath();
  ctx.moveTo(-18, -4);
  ctx.lineTo(94, -1);
  ctx.lineTo(94, 1);
  ctx.lineTo(-18, 4);
  ctx.fill();
  ctx.fillStyle = "#1c1814";
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.fill();
}

/** No key counts while the hands lead the feet. */
const LED = { steer: 0, side: 0, gas: false, brake: false, run: false, jump: false, led: true };

export function Rider() {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;
  const size = useThree((state) => state.size);
  // Your coffee rides along once you have picked it up.
  const [carrying, setCarrying] = useState(false);
  useEffect(
    () => useShop.subscribe(({ order }) => order?.status === STATUS.Completed && setCarrying(true)),
    [],
  );
  const cockpit = useRef<THREE.Group>(null);
  const shown = useRef({ kmh: -1, lean: 0, floor: 0, behind: TUNE.behind, aside: 0, rush: 0, fov: 65, wider: 0, filmed: false, mode: "title", low: 0, glide: 0 });
  const parts = useMemo(
    () => ({
      cup: cupGeometry(),
      cupMaterial: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }),
      dial: liveTexture(256, 256),
      mirror: createMirror(),
      chase: createChase(),
      steps: createSteps(),
      own: { walker: createSteady(["x", "z", "lift"]), ride: createSteady(["x", "z", "heading"]), car: createSteady(["x", "z", "heading", "pitch", "roll", "rolled"]) },
      followed: { ...live.car },
      trail: { x: spring(), z: spring(), y: spring(), away: true },
      euler: new THREE.Euler(0, 0, 0, "YXZ"),
      walls: planWalls(),
      goal: new THREE.Vector3(),
      shift: new THREE.Vector3(),
      /** Where the body was in the last picture. */
      last: new THREE.Vector3(),
      /** How far the picture still trails behind a push. */
      shove: { x: 0, z: 0 },
      /** Left over from where the camera was before it went along with a vehicle. */
      left: new THREE.Vector3(),
      look: new THREE.Matrix4(),
      turn: new THREE.Quaternion(),
    }),
    [],
  );

  // Keep the road and both hands in view on wide and on tall screens.
  useEffect(() => {
    const wide = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(44)) / camera.aspect);
    camera.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(wide), 58, 82);
    shown.current.fov = camera.fov;
    camera.updateProjectionMatrix();
  }, [camera, size]);

  const tick = useRef(0);
  useFrame(({ clock, gl, scene }, delta) => {
    const dt = Math.min(delta, 0.05);
    const { mode, canPark, setCanPark } = useWorld.getState();
    const ease = 1 - Math.exp(-dt * 3.2);
    const rush = mode === "walking" && !prefersStill ? THREE.MathUtils.smoothstep(paceOf(live.walker), TUNE.walk * 1.5, TUNE.sprint * 0.97) : 0;
    const { current: seen } = shown;
    const { walker, ride, car, controls, vehicles, posts, glance, motion, body } = live;
    const still = !useSettings.getState().shake;
    const { trail } = parts;

    // ---- The keys, then the physics, in equal steps ----
    const within = insideOf(walker);
    const walls = within ? insideWalls(within, walker.storey) : useWorld.getState().away ? museumWalls() : walker.storey ? upstairs().walls : parts.walls;
    let along = 1;
    if (mode === "driving") {
      const others = [...vehicles, ownThings()[0]!, ...live.solids, ...live.barriers];
      along = parts.steps.run(delta, (each) => {
        parts.own.car.keep(car);
        stepCar(car, controls, others, each, gripOn(feel.surface, feel.wet, car.spec.slick));
      });
    } else if (mode === "riding") {
      const others = [...vehicles, ownThings()[1]!, ...live.solids, ...live.barriers];
      along = parts.steps.run(delta, (each) => {
        parts.own.ride.keep(ride);
        stepRide(ride, controls, others, each, gripOn(feel.surface, feel.wet, ride.spec.slick));
      });
    } else if (mode === "walking") {
      // Turning the view belongs to the picture, not to the steps, so that it is as smooth as the screen.
      glance.since += dt;
      if (controls.side && glance.since > 1.5 && !useWorld.getState().mouseHeld) walker.heading -= controls.side * dt * 1.3;
      if (!live.board) walker.heading -= controls.steer * 2.1 * dt;
      // Any step gets one up from a seat.
      if (live.sat && (controls.gas || controls.brake || controls.side || controls.jump)) getUp();
      const movers = [...vehicles, ...ownThings(), ...live.solids];
      along = parts.steps.run(delta, (each) => {
        const { board, sat } = live;
        parts.own.walker.keep(walker);
        if (sat) return;
        if (!board && stepHands(walker, each)) return stepWalk(walker, LED, walls, movers, posts, each);
        if (!board) return stepWalk(walker, { ...controls, steer: 0 }, walls, movers, posts, each, vigour(feel));
        const go = stepBoard(board, walker, each);
        if (go) return void Object.assign(walker, go, { x: walker.x + go.vx * each, z: walker.z + go.vz * each, facing: Math.atan2(-go.vx, -go.vz) });
        const { x, z, heading } = rootOf({ into: board.into, stage: stageAt(board.into, board.along, board.flip, { side: board.side }), place: board.place, done: false });
        Object.assign(walker, { x, z, vx: 0, vz: 0, lift: 0, rise: 0, facing: heading });
      });
      // The view turns along with whoever gets in, and waits for them to look around again.
      if (live.board?.way === "in" && !live.board.path.length && (live.board.into !== "seat" || useWorld.getState().throughEyes)) {
        const off = live.board.place.heading - walker.heading;
        walker.heading += Math.atan2(Math.sin(off), Math.cos(off)) * (1 - Math.exp(-dt * 3.2));
      }
      const hop = inMuseum(walker) ? changeFloor(walker) : null;
      if (hop) {
        for (const at of [trail.x, trail.y, trail.z] as const) at.speed = 0;
        trail.x.at += hop.x;
        trail.y.at += hop.y;
        camera.position.x += hop.x;
        camera.position.y += hop.y;
      }
    }
    const { walker: me, ride: bike, car: wheels } = live.seen;
    if (mode === "fitting") stepShopping(Math.min(delta, 0.1));
    parts.own.walker.show(walker, mode === "walking" ? along : 1, me);
    // Pushed aside by a car, the body gives way at once but not in a single picture.
    const { shove } = parts;
    const [gone, usual] = [Math.hypot(me.x + shove.x - parts.last.x, me.z + shove.z - parts.last.z), Math.max(paceOf(walker), TUNE.walk) * Math.min(delta, 0.2) + 0.06];
    if (mode === "walking" && !live.board && !live.sat && gone > usual && gone < 1.5) {
      const over = (gone - usual) / gone;
      shove.x += (parts.last.x - me.x - shove.x) * over;
      shove.z += (parts.last.z - me.z - shove.z) * over;
    }
    const fade = Math.exp(-Math.min(delta, 0.2) * 11);
    shove.x *= mode === "walking" ? fade : 0;
    shove.z *= mode === "walking" ? fade : 0;
    me.x += shove.x;
    me.z += shove.z;
    parts.own.ride.show(ride, mode === "riding" ? along : 1, bike);
    parts.own.car.show(car, mode === "driving" ? along : 1, wheels);

    // ---- What the body does, then its pose, then its feet on the ground ----
    const carried = stepCarried(mode, clock.elapsedTime, dt);
    live.carried = carried;
    const { tall, broad } = buildOf(useWardrobe.getState().body);
    if (carried || mode === "walking" || mode === "fitting") {
      const fitting = mode === "fitting";
      const posing = fitting && atMirror();
      const { board, sat } = live;
      const resting = carried?.into === "seat";
      if (carried && !carried.done) Object.assign(me, rootOf(carried), { lift: 0 });
      const wants = fitting ? paceOf(walker) > 0.3 : !sat && (board ? board.path.length > 0 : controls.gas || controls.brake || Boolean(controls.side));
      stepMotion(motion, { speed: carried ? 0 : paceOf(walker), wants: wants && !carried, lift: walker.lift, rise: walker.rise, pivot: walker.pivot, coil: Boolean(walker.coil || controls.ready), boarding: carried && !carried.done ? (board?.way ?? null) : null, seated: Boolean(carried?.done), resting, social: feel.social }, dt);
      if (motion.over) feel.social = null;
      const root = carried ? rootOf(carried) : { x: me.x, z: me.z, heading: posing ? DISTRO.facing - Math.PI / 2 + live.fitting.turn : walker.facing };
      const lift = carried ? 0 : me.lift;
      const [fromX, fromZ, fromLift] = [parts.last.x, parts.last.z, parts.last.y];
      const near = !carried && Math.hypot(me.x - fromX, me.z - fromZ) < 3;
      const pieces = near ? Math.max(1, Math.ceil(Math.min(delta, 0.2) / FINE)) : 1;
      const storey = carried?.done ? 0 : walker.storey;
      const floorAt = (x: number, z: number) => groundAt({ x, z, storey });
      hands.things = [null, null];
      const grasp = !carried && !posing ? graspOf({ x: root.x, z: root.z, yaw: body.root.yaw }, floorAt(root.x, root.z)) : null;
      for (let i = 1; i <= pieces; i++) {
        const t = i / pieces;
        stepBody(
          body,
          {
            x: near ? fromX + (root.x - fromX) * t : root.x, z: near ? fromZ + (root.z - fromZ) * t : root.z, lift: near ? fromLift + (lift - fromLift) * t : lift,
            vx: carried ? 0 : walker.vx, vz: carried ? 0 : walker.vz, rise: walker.rise, wants, tall, broad, state: motion.state, since: motion.since, steady: posing, facing: root.heading,
            stage: carried?.stage ?? null,
            ...grasp,
            seated: carried?.done ? (carried.into === "car" ? live.cab.carFloor : live.cab.rideFloor) : null,
          },
          floorAt,
          Math.min(delta, 0.2) / pieces,
        );
      }
      stepDrape(body, Math.min(delta, 0.2));
      parts.last.set(root.x, lift, root.z);
      if (board && isDone(board)) sitDown();
    } else {
      body.own.fresh = true;
      stepMotion(motion, { speed: 0, wants: false, lift: 0, rise: 0, pivot: false, boarding: null, seated: false }, dt);
    }

    const { film } = live;
    if (film) {
      film.act?.(body, dt);
      looseHands(body);
    }
    placeFigure(live.figure, film ? null : carried, tall, broad);
    // Where the eyes are while climbing in or sitting somewhere.
    const eyesOf = () => {
      const [head, turned] = [body.places[3]!, body.turns[3]!];
      return parts.goal.set(0, 0.15, -0.075).applyQuaternion(turned).add(head).applyMatrix4(live.figure);
    };

    // ---- The camera, last ----
    seen.rush += (rush - seen.rush) * (1 - Math.exp(-dt * 3.5));
    let wider = seen.rush * TUNE.wider;
    if (seen.filmed && !film) {
      camera.fov = seen.fov + seen.wider;
      camera.updateProjectionMatrix();
    }
    const cutBack = seen.filmed && !film;
    seen.filmed = Boolean(film);

    if (film) {
      trail.away = true;
      film.shoot(camera, dt);
    } else if (mode === "riding" || mode === "driving") {
      const own = mode === "driving" ? Object.assign(parts.followed, car, wheels) : Object.assign(parts.followed, { slide: 0 }, ride, bike);
      const near = inYard(own) || Math.hypot(own.x - PARKING.x, own.z - PARKING.z) < PARKING_RADIUS;
      const park = near && Math.abs(own.speed) < 4;
      if (park !== canPark) setCanPark(park);

      const s = shown.current;
      s.floor += (groundAt(own) - s.floor) * Math.min(1, dt * 10);
      // The driver's glance swings back to the road when the mouse rests.
      glance.since += dt;
      if (glance.since > 1.6) {
        const back = Math.exp(-dt * 3);
        glance.yaw *= back;
        glance.pitch *= back;
      }
      const started = s.mode !== mode;
      if (started) Object.assign(parts.chase, { yaw: own.heading, rush: 0, aside: 0 });
      const view = stepChase(parts.chase, own, mode === "driving" ? CAR_RIG : BIKE_RIG, glance, s.floor, parts.walls, posts, still, dt);
      wider = view.wider;
      if (useWorld.getState().throughEyes) {
        const { cab } = live;
        const [eyes, at, turned] = mode === "driving" ? ([DRIVER_EYES, cab.carAt, cab.carTurn] as const) : ([RIDER_EYES, cab.rideAt, cab.rideTurn] as const);
        const pace = Math.abs(own.speed) / 14;
        const t = clock.elapsedTime;
        const shake = still ? 0 : Math.max(0, 0.35 - own.sinceHit) * 0.25;
        parts.goal.copy(eyes.at).applyQuaternion(turned).add(at);
        parts.goal.y += (still ? 0 : Math.sin(t * 13) * 0.003 * Math.min(2, pace)) + Math.sin(t * 70) * shake;
        // The head leans along with the bike, but not as far.
        parts.euler.set(glance.pitch - eyes.down, own.heading + glance.yaw, mode === "driving" ? -wheels.roll * 0.6 : cab.lean * 0.35);
      } else {
        parts.goal.set(view.at.x, view.at.y, view.at.z);
        parts.euler.set(view.pitch, view.yaw, 0);
      }
      parts.turn.setFromEuler(parts.euler);
      // Glide there after getting on, then keep up exactly.
      const gap = camera.position.distanceTo(parts.goal);
      const far = gap > 1.6 && gap < JUMP && Math.abs(own.speed) < 6;
      // From the eyes that got in to the eyes that drive: what is left between them fades.
      if (started && useWorld.getState().throughEyes && !far) {
        parts.left.copy(camera.position).sub(parts.goal);
        s.glide = 1;
      }
      s.glide *= Math.exp(-dt * 7);
      camera.position.lerp(parts.goal, far ? ease : 1);
      if (!far && s.glide > 0.01) camera.position.addScaledVector(parts.left, s.glide);
      camera.quaternion.slerp(parts.turn, far ? ease : s.glide > 0.05 ? 1 - Math.exp(-dt * 12) : 1);
    } else if (mode === "walking") {
      const { canMount, canDrive } = useWorld.getState();
      const loose = !live.board && !live.sat;
      const order = atCounter(walker) && !live.sat;
      const { chair } = live;
      // The seat in the way of the eyes comes first, and those of others are theirs.
      const people = live.people?.people ?? [];
      live.chair = loose && walker.lift === 0 ? seatNear(live.seats, walker, (p) => people.some((one) => one.active && Math.abs(one.x - p.x) < 0.42 && Math.abs(one.z - p.z) < 0.42), (p) => clearWay(walker, p, walls, 0.02) === 1) : null;
      const sit = live.chair !== null;
      const near = live.chair ? Math.hypot(live.chair.x - walker.x, live.chair.z - walker.z) : Infinity;
      const mount = loose && canReach(walker, ride) && near > Math.hypot(ride.x - walker.x, ride.z - walker.z) - 0.4;
      const enter = loose && !mount && canEnter(walker);
      if (mount !== canMount || enter !== canDrive || order !== canPark || sit !== (chair !== null) || sit !== useWorld.getState().canSit) useWorld.setState({ canMount: mount, canDrive: enter, canPark: order, canSit: sit });

      const offer = offerAt(walker);
      const { offer: before } = useWorld.getState();
      if (live.sat) {
        if (before) useWorld.setState({ offer: null });
      } else if (offer?.at !== before?.at || (offer?.at === "rack" && before?.at === "rack" && offer.rack !== before.rack)) useWorld.setState({ offer });

      const s = shown.current;
      const inside = indoors(walker) || inHall(walker) || inDistro(walker) || inGallery(walker) || inShowroom(walker) || within !== null;
      // Trails the body on springs that never swing past it.
      const floor = groundAt(walker);
      if (trail.away || Math.hypot(trail.x.at - me.x, trail.z.at - me.z) > 3 || Math.abs(trail.y.at - floor) > 1.5) {
        Object.assign(trail.x, spring(me.x));
        Object.assign(trail.z, spring(me.z));
        Object.assign(trail.y, spring(floor));
        trail.away = false;
      }
      const eyes = { x: follow(trail.x, me.x, TUNE.trail, dt), z: follow(trail.z, me.z, TUNE.trail, dt) };
      s.floor = follow(trail.y, floor, TUNE.trailUp, dt);
      const beat = body.clock * Math.PI * 2;
      const sway = still || me.lift > 0 ? 0 : TUNE.sway * Math.min(1, paceOf(walker) / TUNE.sprint);
      // Lower behind somebody who sits.
      s.low += ((live.sat || (live.board?.into === "seat" && live.board.way === "in") ? 0.42 : 0) - s.low) * (1 - Math.exp(-dt * 4));
      if (useWorld.getState().throughEyes && carried) {
        eyesOf();
        parts.euler.set(walker.pitch - 0.06, walker.heading, 0);
      } else if (useWorld.getState().throughEyes) {
        parts.goal.set(me.x, STANDING + s.floor + me.lift - Math.cos(beat * 2) * sway * 1.6, me.z);
        parts.euler.set(walker.pitch - 0.02, walker.heading, Math.sin(beat) * sway * 0.25);
      } else {
        parts.euler.set(walker.pitch - 0.06, walker.heading, 0);
        const back = Math.cos(walker.pitch) * (inside ? TUNE.behindIndoors : TUNE.behind + s.rush * TUNE.runBehind);
        const [sin, cos] = [Math.sin(walker.heading), Math.cos(walker.heading)];
        // Trailing round a corner must not lead through the wall.
        const own = clearWay(me, eyes, walls);
        const trailed = { x: me.x + (eyes.x - me.x) * own, z: me.z + (eyes.z - me.z) * own };
        // Tall screens have no room for a step aside.
        const aside = camera.aspect > 1 ? TUNE.beside : TUNE.beside * 0.3;
        const shoulder = { x: trailed.x + cos * aside, z: trailed.z - sin * aside };
        const beside = clearWay(trailed, shoulder, walls) * aside;
        const from = { x: trailed.x + cos * beside, z: trailed.z - sin * beside };
        const wish = { x: from.x + sin * back, z: from.z + cos * back };
        const free = back * Math.min(clearWay(from, wish, walls), inside ? 1 : keepClear(from, wish, posts).free);
        // Quickly in when something is in the way, slowly out when it is gone.
        s.behind += (free - s.behind) * (1 - Math.exp(-dt * (free < s.behind ? 28 : TUNE.easeOut)));
        s.behind = Math.min(s.behind, free + 0.16);
        const height = 1.66 - s.low - Math.tan(walker.pitch) * s.behind;
        const spot = { x: from.x + sin * s.behind, z: from.z + cos * s.behind };
        const clear = inside ? spot : keepClear(from, spot, posts);
        // Round a post it slides, like the camera behind the car.
        const shift = (clear.x - spot.x) * cos - (clear.z - spot.z) * sin;
        s.aside += (shift - s.aside) * (1 - Math.exp(-dt * (Math.abs(shift) > Math.abs(s.aside) ? 16 : 4)));
        const off = s.aside + Math.sin(beat) * sway;
        parts.goal.set(spot.x + cos * off, s.floor + me.lift * 0.6 - Math.cos(beat * 2) * sway + Math.max(0.35, Math.min(inside ? 2.3 : 4, height)), spot.z - sin * off);
      }
      parts.turn.setFromEuler(parts.euler);
      // Swing off the scooter smoothly, then move exactly with the steps.
      const gap = camera.position.distanceTo(parts.goal);
      const far = !cutBack && gap > 0.6 && gap < JUMP;
      const soft = far ? ease : carried && useWorld.getState().throughEyes ? 1 - Math.exp(-dt * 14) : 1;
      camera.position.lerp(parts.goal, soft);
      camera.quaternion.slerp(parts.turn, soft);
    } else if (mode === "counter") {
      // Leave room for the menu: beside the shop when wide, below it when tall.
      const wide = camera.aspect > 1;
      parts.goal.copy(COUNTER_EYE).add(parts.shift.set(wide ? 1.15 : 0, 0, wide ? 0 : 1.2));
      // From outside, cut: gliding there would lead through walls.
      const cut = camera.position.distanceTo(parts.goal) > 5;
      camera.position.lerp(parts.goal, cut ? 1 : ease);
      parts.goal.copy(COUNTER_LOOK).add(parts.shift.set(wide ? 1.15 : 0, wide ? 0 : -1.9, 0));
      parts.look.lookAt(camera.position, parts.goal, camera.up);
      camera.quaternion.slerp(parts.turn.setFromRotationMatrix(parts.look), cut ? 1 : ease);
    } else if (mode === "fitting") {
      const [eye, aim] = viewOf(camera.aspect).map((spot) => spot3(...spot)) as [THREE.Vector3, THREE.Vector3];
      const cut = camera.position.distanceTo(eye) > 6;
      camera.position.lerp(eye, cut ? 1 : ease);
      parts.look.lookAt(camera.position, aim, camera.up);
      camera.quaternion.slerp(parts.turn.setFromRotationMatrix(parts.look), cut ? 1 : ease);
    } else {
      const t = prefersStill ? 0.35 : clock.elapsedTime * 0.05;
      camera.position.set(KEDAI.x + Math.sin(t) * 15 + 4, 3 + Math.sin(t * 1.7) * 0.6, PARKING.z + 9);
      // Frame the shop clear of the title text.
      if (camera.aspect > 1) camera.lookAt(KEDAI.x - 11, 2, KEDAI.z);
      else camera.lookAt(KEDAI.x - 4, -1.5, KEDAI.z);
    }

    shown.current.mode = mode;
    if (mode !== "walking") trail.away = true;
    if (film || useWorld.getState().throughEyes || !(mode === "riding" || mode === "driving" || mode === "walking")) lookThrough(camera, 0, 0, 0, 0);
    else {
      const who = mode === "driving" ? wheels : mode === "riding" ? bike : me;
      const [high, wide] = mode === "driving" ? [0.8, 1.35] : mode === "riding" ? [1, 0.8] : [1.15, 0.6];
      lookThrough(camera, who.x, seen.floor + high, who.z, wide);
    }
    // The road leads to where the vehicle is heading, a little above the middle.
    const moving = mode === "riding" || mode === "driving";
    live.rush.value.set(0.5, 0.56, moving && !prefersStill && pace.level < 3 ? parts.chase.rush : 0);
    if (!film && Math.abs(wider - seen.wider) > 0.002) {
      seen.wider += (wider - seen.wider) * (1 - Math.exp(-dt * 3.5));
      camera.fov = seen.fov + seen.wider;
      camera.updateProjectionMatrix();
    }

    const scooter = cockpit.current;
    if (!scooter) return;
    // Clock and mirrors are alive on the bike itself, seen from the saddle.
    // Only the first one: the others have theirs in the model, in other places.
    const saddle = mode === "riding" && ride.spec.id === "twin";
    scooter.visible = saddle;
    if (!saddle) return;
    scooter.position.copy(live.cab.rideAt);
    scooter.quaternion.copy(live.cab.rideTurn);
    const kmh = Math.round(Math.abs(ride.speed) * 3.6);
    if (kmh !== shown.current.kmh) {
      shown.current.kmh = kmh;
      parts.dial.redraw((ctx) => drawDial(ctx, kmh));
    }

    if (useWorld.getState().throughEyes && !isLowPower && tick.current++ % quality.mirrorEvery === 0) {
      const { target, camera: rear } = parts.mirror;
      rear.position.set(bike.x, 1.6, bike.z);
      rear.rotation.set(0, bike.heading + Math.PI, 0);
      scooter.visible = false;
      const waiting = gl.shadowMap.needsUpdate;
      gl.shadowMap.needsUpdate = false;
      gl.setRenderTarget(target);
      gl.render(scene, rear);
      gl.setRenderTarget(null);
      gl.shadowMap.needsUpdate = waiting;
      scooter.visible = true;
    }
  });

  return (
    <group ref={cockpit} visible={false}>
      {carrying && <mesh geometry={parts.cup} material={parts.cupMaterial} position={[0.15, 1.0, -0.33]} />}
      <mesh position={CLOCK} rotation-x={-0.9}>
        <circleGeometry args={[0.05, 40]} />
        <meshStandardMaterial map={parts.dial.texture} roughness={0.3} />
      </mesh>
      {[-1, 1].map((side) => (
        // Scaled by -1 because a mirror swaps left and right.
        <mesh key={side} position={[side * MIRRORS[0], MIRRORS[1], MIRRORS[2]]} scale-x={-1}>
          <circleGeometry args={[0.047, 36]} />
          {isLowPower ? (
            <meshStandardMaterial color="#cfd3d8" metalness={1} roughness={0.04} side={THREE.DoubleSide} />
          ) : (
            <meshBasicMaterial map={parts.mirror.target.texture} side={THREE.DoubleSide} fog={false} />
          )}
        </mesh>
      ))}
    </group>
  );
}
