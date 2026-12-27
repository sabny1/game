// One scene while it runs: actors, cars, the camera and the clock. No React and no renderer, so
// that tests can watch every scene. The clock waits for whoever is still speaking.
import type { Skin } from "./skin.ts";
import { Vector3 } from "three";
import { follow, type Spring, spring } from "../../game/tuning.ts";
import { type Actor, createActor, type Cue, eyesOf, type Spot3, stepActor, type Target, wristOf } from "./acting.ts";
import { lipsOf } from "./lips.ts";
import { clearOf, type Drape, rollAt } from "../cover.ts";
import { type CarDef, type FilmDef, type Line, OLD_CAR, type Shot } from "./catalog.ts";
import { aheadOf, isTalking, say, type Saying, speakerOf, stepSaying } from "./voice.ts";

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** How far a shutter goes up: as in Workshop.tsx. */
export const HEAD = 2.94;
/** Shortest time a line can be read. */
const READING = 1.8;

export interface CarNow {
  x: number;
  z: number;
  heading: number;
  speed: number;
  rolled: number;
  steer: number;
  /** The nose dips when it brakes. */
  dip: Spring;
  lean: Spring;
}

/** Where a car is at a moment: along its marks, which it passes without a kink. */
export function carAt({ keys }: CarDef, t: number): { x: number; z: number; heading: number } {
  const first = keys[0]!;
  if (t <= first.t || keys.length === 1) return first;
  for (let i = 1; i < keys.length; i++) {
    const [a, b] = [keys[i - 1]!, keys[i]!];
    if (t > b.t) continue;
    const u = (t - a.t) / (b.t - a.t);
    const s = b.how === "stop" ? 1 - (1 - u) ** 2 : b.how === "go" ? u * u : b.how === "roll" ? u : smooth(u);
    const far = Math.hypot(b.x - a.x, b.z - a.z);
    // From one heading into the other, as a car does, not straight across.
    const [ax, az, bx, bz] = [-Math.sin(a.heading) * far, -Math.cos(a.heading) * far, -Math.sin(b.heading) * far, -Math.cos(b.heading) * far];
    const [h1, h2, h3, h4] = [2 * s ** 3 - 3 * s * s + 1, s ** 3 - 2 * s * s + s, -2 * s ** 3 + 3 * s * s, s ** 3 - s * s];
    const turn = Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading));
    return { x: h1 * a.x + h2 * ax + h3 * b.x + h4 * bx, z: h1 * a.z + h2 * az + h3 * b.z + h4 * bz, heading: a.heading + turn * smooth(s) };
  }
  return keys[keys.length - 1]!;
}

/** The scene that is on. A game may take the door in its own hands. */
export const onStage = { now: null as Stage | null };

export interface Stage {
  def: FilmDef;
  /** Seconds into the script, and how fast it goes on right now. */
  time: number;
  rate: number;
  real: number;
  actors: Map<string, Actor>;
  cars: Map<string, CarNow>;
  /** How far each shutter is up. */
  doors: [number, number];
  doorGoal: [number, number];
  effort: Spring;
  rolls: [Spring, Spring];
  line: Line | null;
  lineFor: number;
  /** Said once is enough. */
  said: Set<Line>;
  saying: Saying | null;
  shot: number;
  camera: { at: Vector3; aim: Vector3; fov: number; cut: boolean };
  aimed: [Spring, Spring, Spring];
  /** Where one gets hold of the roll of the cover, once somebody drew it. */
  hem: Vector3;
  /** The bodywork of the cars that have arrived, by their name in the scene. */
  skins: Map<string, Skin>;
  skin(x: number, z: number): number;
  /** How the cover lies on the old car, once that is there. */
  drape: Pick<Drape, "top"> | null;
  still: boolean;
  /** For the scene in which one picks: the moment the camera stays at. */
  stay: number | null;
  done: boolean;
  find(target: Target): Vector3 | null;
  ground?(x: number, z: number): number;
}

export function createStage(def: FilmDef, { still = false, ground }: { still?: boolean; ground?(x: number, z: number): number } = {}): Stage {
  const stage: Stage = {
    def, time: 0, rate: 1, real: 0,
    actors: new Map(def.roles.map((role, i) => [role.id, createActor(role, i)])),
    cars: new Map((def.cars ?? []).map((car) => [car.id, { ...carAt(car, 0), speed: 0, rolled: 0, steer: 0, dip: spring(), lean: spring() }])),
    doors: [...(def.doors ?? [0.42, 0])], doorGoal: [...(def.doors ?? [0.42, 0])], effort: spring(), rolls: [spring((def.doors ?? [0.42, 0])[0]), spring((def.doors ?? [0.42, 0])[1])],
    line: null, lineFor: 0, said: new Set(), saying: null, shot: -1,
    camera: { at: new Vector3(), aim: new Vector3(), fov: 40, cut: true }, aimed: [spring(), spring(), spring()],
    hem: new Vector3(-0.17, 1.2, -5.6), drape: null, skins: new Map(), skin: (x, z) => {
      let high = 0;
      for (const [id, skin] of stage.skins) {
        const car = stage.cars.get(id)!;
        const [dx, dz, s, c] = [x - car.x, z - car.z, Math.sin(car.heading), Math.cos(car.heading)];
        const y = skin(dx * c - dz * s, dx * s + dz * c);
        if (y > 0) high = Math.max(high, y + (ground?.(car.x, car.z) ?? 0));
      }
      return high;
    }, still, stay: null, done: false, ground,
    find: (target) => {
      if (typeof target !== "string") return new Vector3(...target);
      if (target === "shutter") return new Vector3(0.55, stage.doors[1] * HEAD, -0.112);
      if (target === "hem") return stage.hem.clone();
      const actor = stage.actors.get(target);
      if (actor) return eyesOf(actor);
      const car = stage.cars.get(target);
      return car ? new Vector3(car.x, 0.85, car.z) : null;
    },
  };
  settle(stage);
  aimAt(stage, 0);
  return stage;
}

/** They have been standing there for a while when the picture comes on. */
export function settle(stage: Stage) {
  const cue = { time: 0, talker: null, stress: 0, find: stage.find, strain: 0, ground: stage.ground, skin: stage.skins.size ? stage.skin : undefined };
  for (let i = 0; i < 90; i++) for (const actor of stage.actors.values()) stepActor(actor, cue, 1 / 30);
}

const mix = (a: Spot3, b: Spot3 | undefined, s: number) => new Vector3(...a).lerp(new Vector3(...(b ?? a)), s);
/** Slow turns of a hand that holds a camera. */
const hand = (t: number, seed: number) => Math.sin(t * 0.83 + seed) * 0.6 + Math.sin(t * 1.61 + seed * 2.3) * 0.3 + Math.sin(t * 2.9 + seed * 4.1) * 0.12;

function aimAt(stage: Stage, dt: number) {
  const { def, camera, aimed, still } = stage;
  const now = stage.stay ?? stage.time;
  let index = def.shots.findIndex((shot) => now < shot.end);
  if (index < 0) index = def.shots.length - 1;
  const shot: Shot = def.shots[index]!;
  camera.cut = index !== stage.shot;
  stage.shot = index;
  const part = still ? 0.5 : clamp((now - shot.start) / (shot.end - shot.start), 0, 1);
  const s = shot.linear ? part : smooth(part) * 0.7 + part * 0.3;
  const goal = mix(shot.from, shot.to, s);
  const watched = (target: Target) => {
    const p = stage.find(target) ?? new Vector3(0, 1.4, 0);
    // Eyes belong in the upper third, not in the middle.
    if (typeof target === "string" && stage.actors.has(target)) p.y -= shot.low ?? 0.16;
    return p;
  };
  const aim = watched(shot.aim);
  if (shot.with) aim.lerp(watched(shot.with), shot.share ?? 0.5);
  if (shot.aimTo) aim.lerp(watched(shot.aimTo), s);
  if (shot.follow) {
    const p = stage.find(shot.follow);
    if (p) goal.add(new Vector3(p.x, 0, p.z));
  }
  if (camera.cut) aimed.forEach((spring_, i) => Object.assign(spring_, { at: aim.getComponent(i), speed: 0 }));
  else aimed.forEach((spring_, i) => follow(spring_, aim.getComponent(i), 0.32, dt));
  if (stage.stay !== null && !camera.cut) camera.at.lerp(goal, 1 - Math.exp(-dt * 5));
  else camera.at.copy(goal);
  camera.aim.set(aimed[0].at, aimed[1].at, aimed[2].at);
  camera.fov = shot.fov + ((shot.fovTo ?? shot.fov) - shot.fov) * s;
  if (!still) {
    const much = 0.012 * (shot.shake ?? 1);
    camera.at.x += hand(stage.real, 1) * much;
    camera.at.y += hand(stage.real, 5) * much * 0.7;
    camera.aim.x += hand(stage.real, 8) * much;
    camera.aim.y += hand(stage.real, 3) * much;
  }
}

export function stepStage(stage: Stage, dt: number) {
  const { def } = stage;
  stage.real += dt;

  if (stage.stay !== null) return linger(stage, dt);

  // ---- The clock, which waits for the voice ----
  const talking = isTalking(stage.saying) || (stage.line !== null && stage.lineFor < READING);
  const until = stage.line ? Math.min(stage.line.end, def.duration) : Infinity;
  const goal = stage.line && talking ? clamp((until - stage.time) / 0.45, 0, 1) : 1;
  stage.rate += (goal - stage.rate) * (1 - Math.exp(-dt * 9));
  if (goal === 1 && stage.rate > 0.98) stage.rate = 1;
  stage.time += dt * stage.rate;
  if (stage.line && talking) stage.time = Math.min(stage.time, until - 1e-3);

  // ---- Lines ----
  stage.lineFor += dt;
  if (stage.line && !talking && stage.time >= stage.line.end - 0.02) stage.line = stage.saying = null;
  const next = def.lines.find((line) => !stage.said.has(line) && stage.time >= line.t && stage.time < line.end);
  if (next && (!stage.line || next.t > stage.line.t) && !(stage.line && talking)) {
    stage.line = next;
    stage.said.add(next);
    stage.lineFor = 0;
    stage.saying = say(next.text, speakerOf(next.speaker), next.mood);
  }
  const stress = stage.saying && isTalking(stage.saying) ? stepSaying(stage.saying, dt) : 0;
  const talker = stage.line && isTalking(stage.saying) ? stage.line.who : null;

  move(stage, talker, stress, dt);
  if (stage.time >= def.duration && !stage.line) stage.done = true;
}

/** While somebody chooses, the clock stands still, and whoever the camera looks at makes their case once. */
function linger(stage: Stage, dt: number) {
  stage.time = stage.stay!;
  const line = stage.def.lines.find(({ t, end }) => stage.time >= t && stage.time < end) ?? null;
  if (line !== stage.line) {
    stage.line = line;
    stage.saying = line && say(line.text, speakerOf(line.speaker), line.mood);
  }
  const talking = isTalking(stage.saying);
  move(stage, talking ? stage.line!.who : null, talking ? stepSaying(stage.saying!, dt) : 0, dt);
}

function move(stage: Stage, talker: string | null, stress: number, dt: number) {
  const { def } = stage;
  // ---- Doors and cars, then people, who may hold on to them ----
  // Pushed by hand a shutter starts with a jerk of the legs and runs out slowly.
  for (const i of [0, 1] as const) stage.doors[i] = follow(stage.rolls[i], stage.doorGoal[i], 0.5, dt);
  for (const car of def.cars ?? []) {
    const now = stage.cars.get(car.id)!;
    const at = carAt(car, stage.time);
    const [dx, dz] = [at.x - now.x, at.z - now.z];
    const speed = dt > 0 ? (dx * -Math.sin(at.heading) + dz * -Math.cos(at.heading)) / dt : 0;
    const push = clamp((speed - now.speed) / Math.max(dt, 1e-3), -9, 9);
    const turned = Math.atan2(Math.sin(at.heading - now.heading), Math.cos(at.heading - now.heading));
    follow(now.dip, push * 0.0045, 0.35, dt);
    follow(now.lean, clamp((turned / Math.max(dt, 1e-3)) * speed * 0.004, -0.05, 0.05), 0.4, dt);
    const bend = Math.abs(speed) > 0.4 ? clamp((turned / Math.max(dt, 1e-3) / speed) * 2.6, -0.5, 0.5) : now.steer;
    now.steer += (bend - now.steer) * (1 - Math.exp(-dt * 6));
    now.rolled += speed * dt;
    Object.assign(now, { x: at.x, z: at.z, heading: at.heading, speed });
  }
  // Whoever lifts a shutter first sinks a little, then stretches while it moves, and breathes before the next go.
  const soon = def.events?.some(({ t, open }) => open && t > stage.time && t - stage.time < 0.34);
  const strain = follow(stage.effort, soon ? -0.45 : stage.doorGoal[1] - stage.doors[1] > 0.045 ? 1 : 0, soon ? 0.3 : 0.26, dt);
  const { tarp } = def;
  const roll = tarp && stage.time >= tarp.from && stage.time < tarp.until ? rollAt((stage.time - tarp.from) / (tarp.until - tarp.from)) : undefined;
  const { drape } = stage;
  if (roll && drape) stage.hem.set(OLD_CAR.x - 0.8, drape.top(-0.8, roll.z) + 0.02 + roll.thick * 0.86, OLD_CAR.z + roll.z);
  const clear = roll && drape && ((p: Vector3) => clearOf(drape, roll, { x: p.x - OLD_CAR.x, y: p.y, z: p.z - OLD_CAR.z }));
  const cue: Cue = { roll: roll && { ...roll, clear: clear ?? undefined }, time: stage.time, skin: stage.skins.size ? stage.skin : undefined, talker, stress, ahead: talker && stage.saying ? aheadOf(stage.saying) : null, mood: stage.line?.mood, lips: stage.saying && isTalking(stage.saying) ? lipsOf(stage.saying) : undefined, find: stage.find, strain, ground: stage.ground };
  for (const actor of stage.actors.values()) {
    const was = actor.snapped;
    stepActor(actor, cue, dt);
    // Whoever is put somewhere by a cut has been there for a while: their hands do not come up from their sides first.
    if (actor.snapped !== was) for (let i = 0; i < 45; i++) stepActor(actor, { ...cue, time: actor.snapped, stress: 0 }, 1 / 30);
  }
  aimAt(stage, dt);
}

/** Between or in the hands of somebody, for whatever they carry. */
export function heldAt(stage: Stage, holder: string, hand_: "r" | "l" | "both", out: Vector3): Vector3 {
  const actor = stage.actors.get(holder)!;
  wristOf(actor, hand_ === "l" ? 1 : 0, out);
  if (hand_ === "both") out.lerp(wristOf(actor, 1, new Vector3()), 0.5);
  return out;
}
