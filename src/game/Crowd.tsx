// Draws the people of crowd.ts, and what they hold.
import { useFrame } from "@react-three/fiber";
import { use, useEffect, useMemo } from "react";
import * as THREE from "three";
import { createActorMaterial, useActorShapes } from "./actors.ts";
import { hourNow } from "./clock.ts";
import { type Around, createCrowd, LOOKS, type Person, type Prop } from "./crowd.ts";
import { CAR } from "./car.ts";
import { indoors } from "./home.ts";
import { forward, type Point, roadDistance, townGround } from "./layout.ts";
import { createCrowdMaterials, useTownsfolk, withPoses } from "./people.ts";
import { handOf, JOINT, JOINTS } from "./poses.ts";
import type { Obstacle } from "./ride.ts";
import { TALK_REACH } from "./recorded.ts";
import { cityFiles } from "./tiles.ts";
import { createHerd } from "./Traffic.tsx";
import { type Density, isLowPower, live, useWorld, whereabouts } from "./world.ts";

export const LIFE = "/models/life.glb";
/** How many people there can be around the player. */
const POOL: Record<Density, number> = isLowPower ? { low: 26, medium: 44, high: 64 } : { low: 55, medium: 100, high: 150 };
/** Beyond this many metres the light model is plenty. */
const NEAR = isLowPower ? 11 : 23;

/** Those who stand and chat, and those who walk along together. */
const isTalking = ({ doing, group, job, mood }: Person) => mood === "calm" && (doing === "chat" || (job.kind === "walk" && group >= 500000));

const matrix = new THREE.Matrix4();
const held = new THREE.Matrix4();
const euler = new THREE.Euler();
const size = new THREE.Vector3();
const [DOWN, along, turn] = [new THREE.Vector3(0, -1, 0), new THREE.Vector3(), new THREE.Quaternion()];
const UMBRELLAS = ["#1f2c40", "#7a1418", "#2f6b4a", "#c9a227", "#3a3d42", "#8a4f7d"].map((c) => new THREE.Color(c));
const PLAIN = new THREE.Color("#ffffff");

/** One model of a person at two distances, each with room for `most`. */
function createTroop(figure: ReturnType<typeof useTownsfolk>[string], hem: number, most: number) {
  const { material, shadow } = createCrowdMaterials(figure, hem);
  const meshes = [figure.near, figure.far].map((shape) => {
    const { geometry, rows } = withPoses(shape, most);
    const mesh = new THREE.InstancedMesh(geometry, material, most);
    mesh.customDepthMaterial = shadow;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, PLAIN);
    mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.count = 0;
    return { mesh, rows };
  });
  return {
    meshes: meshes.map(({ mesh }) => mesh),
    begin: () => meshes.forEach(({ mesh }) => (mesh.count = 0)),
    add(at: THREE.Matrix4, colour: THREE.Color, row: Float32Array, detailed: boolean) {
      const { mesh, rows } = meshes[detailed ? 0 : 1]!;
      if (mesh.count === most) return;
      mesh.setMatrixAt(mesh.count, at);
      mesh.setColorAt(mesh.count, colour);
      (rows.array as Float32Array).set(row, mesh.count * JOINTS);
      mesh.count++;
    },
    end: () =>
      meshes.forEach(({ mesh, rows }) => {
        mesh.visible = mesh.count > 0;
        if (!mesh.count) return;
        for (const [attribute, width] of [[mesh.instanceMatrix, 16], [mesh.instanceColor!, 3], [rows, JOINTS]] as const) {
          attribute.clearUpdateRanges();
          attribute.addUpdateRange(0, mesh.count * width);
          attribute.needsUpdate = true;
        }
      }),
  };
}

const PROPS: Prop[] = ["broom", "guitar", "umbrella", "phone", "shovel", "bowl"];

/** Where something is held, in the person's own metres. */
function grip({ prop, row }: Person, sway: number): THREE.Matrix4 {
  const [rx, ry, rz] = handOf(row, 1);
  if (prop === "broom" || prop === "shovel") {
    const [lx, ly, lz] = handOf(row, -1);
    const [x, y, z] = prop === "broom" ? [lx, ly + 0.02, lz - 0.03] : [rx, ry + 0.04, rz - 0.03];
    // From the upper hand past the lower one to the ground.
    const long = prop === "broom" ? 1.4 : 1.24;
    const down = Math.min(y - 0.02, long - 0.05);
    const out = Math.sqrt(long * long - down * down);
    const side = prop === "broom" ? 0.5 + 0.35 * row[JOINT.twist]! * 3 + sway : -0.35;
    along.set(Math.sin(side) * out, -down, -Math.cos(side) * out).normalize();
    return held.makeRotationFromQuaternion(turn.setFromUnitVectors(DOWN, along)).setPosition(x, y, z);
  }
  if (prop === "guitar") {
    const lean = row[JOINT.twist]!;
    return held.makeRotationFromEuler(euler.set(-0.12, lean + 0.12, -0.3, "YXZ")).setPosition(0.07, 1.06, -0.19);
  }
  if (prop === "umbrella") return held.makeRotationFromEuler(euler.set(-0.06, 0, -0.05, "YXZ")).setPosition(rx - 0.02, ry + 0.02, rz - 0.02);
  if (prop === "phone") return held.makeRotationFromEuler(euler.set(-0.75, 0, 0, "YXZ")).setPosition(rx - 0.03, ry + 0.07, rz - 0.035);
  const [lx, ly, lz] = handOf(row, -1);
  return held.makeTranslation(lx + 0.03, ly + 0.05, lz - 0.05);
}

export function People() {
  const figures = useTownsfolk();
  const shapes = useActorShapes(LIFE);
  const { street } = use(cityFiles());
  const density = useWorld((s) => s.density);
  const crowd = useMemo(() => {
    const { solid } = townGround();
    const free = (x: number, z: number, room: number) => !solid(x, z, room);
    return createCrowd({ walks: street.walks, spots: street.spots, zebras: street.zebras, marketWalks: street.market.walks }, free);
  }, [street]);
  useEffect(() => {
    live.people = crowd;
    if (import.meta.env.DEV) Object.assign(window, { crowd });
  }, [crowd]);
  useMemo(() => crowd.setSize(POOL[density]), [crowd, density]);
  const troops = useMemo(() => LOOKS.map(({ model, hem }) => createTroop(figures[model]!, hem, 28)), [figures]);
  const props = useMemo(() => {
    const material = createActorMaterial();
    return new Map(PROPS.map((prop) => [prop, createHerd(shapes[prop]!, shapes[`${prop}-far`]!, material, prop === "phone" || prop === "umbrella" ? 90 : 40)]));
  }, [shapes]);
  const colours = useMemo(() => new Map<string, THREE.Color>(), []);
  const around = useMemo<Around>(() => ({ x: 0, z: 0, eye: { x: 0, z: 0 }, look: { x: 0, z: 0 }, hour: 16, market: false, rain: 0, threat: null, avoid: [], cars: [] }), []);
  const looking = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera, clock }, delta) => {
    const { mode, away: gone } = useWorld.getState();
    const dt = Math.min(delta, 0.05);
    const me = whereabouts();
    camera.getWorldDirection(looking);
    const flat = Math.hypot(looking.x, looking.z) || 1;
    const { car, ride } = live;
    const wheels = mode === "driving" ? car : mode === "riding" ? ride : null;
    const slide = mode === "driving" ? car.slide : 0;
    const [ahead, left] = [forward(me.heading), forward(me.heading + Math.PI / 2)];
    const nose = forward(car.heading);
    const avoid: Point[] = mode === "driving" ? [] : [-1.6, 0, 1.6].map((d) => ({ x: car.x + nose.x * d, z: car.z + nose.z * d }));
    if (mode !== "riding") avoid.push(ride);
    if (mode === "walking" && !indoors(live.walker)) avoid.push(live.walker);
    for (const box of live.detours) avoid.push(box);
    Object.assign(around, {
      x: me.x, z: me.z,
      eye: camera.position,
      look: { x: looking.x / flat, z: looking.z / flat },
      hour: hourNow(),
      market: live.market,
      rain: live.rain,
      threat: wheels && { x: me.x, z: me.z, vx: ahead.x * wheels.speed + left.x * slide, vz: ahead.z * wheels.speed + left.z * slide, halfWidth: mode === "driving" ? CAR.halfWidth : 0.42, halfLength: mode === "driving" ? CAR.halfLength : 0.95 },
      avoid,
      seat: (live.sat ?? live.board)?.seat ?? null,
      cars: live.traffic,
    } satisfies Around);
    live.around = around;
    if (!gone) crowd.step(around, dt);

    live.strips.length = 0;
    live.strips.push(...crowd.strips);
    const onRoad: Obstacle[] = [];
    for (const troop of troops) troop.begin();
    for (const herd of props.values()) herd.begin();
    const { talk } = live.crowd;
    Object.assign(talk, { far: 99, voices: 0 });
    for (const person of crowd.people) {
      if (!person.active) continue;
      const [x, z] = [person.x + person.ox, person.z + person.oz];
      if (person.job.kind === "cross" ? person.job.stage === "over" : person.job.kind === "act" && roadDistance(x, z) < -0.3) onRoad.push({ x, z, heading: person.heading, halfWidth: 0.3, halfLength: 0.3 });
      const gap = Math.hypot(x - camera.position.x, z - camera.position.z);
      const far = Math.hypot(x - me.x, z - me.z);
      if (far < TALK_REACH && isTalking(person)) {
        talk.voices++;
        if (far < talk.far) Object.assign(talk, { x, z, far });
      }
      // Nobody walks through the camera.
      if (gap > 115 || gap < 1.1) continue;
      let colour = colours.get(person.colour);
      if (!colour) colours.set(person.colour, (colour = new THREE.Color(person.colour)));
      const detailed = gap < NEAR;
      matrix.makeRotationY(person.heading).scale(size.set(person.girth, person.height, person.girth)).setPosition(x, person.lift, z);
      troops[person.model]!.add(matrix, colour, person.row, detailed);
      if (person.prop && gap < 55) {
        const tool = grip(person, 0.1 * Math.sin(clock.elapsedTime * 1.3));
        props.get(person.prop)!.add(tool.premultiply(matrix), UMBRELLAS[person.look % UMBRELLAS.length]!, gap < 14);
      }
    }
    live.onRoad = onRoad;
    for (const troop of troops) troop.end();
    for (const herd of props.values()) herd.end();
  });
  return [...troops.flatMap(({ meshes }) => meshes), ...[...props.values()].flatMap(({ meshes }) => meshes)].map((mesh) => <primitive key={mesh.uuid} object={mesh} />);
}
