// The player's body, frame by frame, at the speeds real screens have. Distances come from the
// bones in the world, not from what the feet are meant to do.
import { describe, expect, it } from "vitest";
import { ballOf, createBody, stepBody } from "../src/game/body.ts";
import { CLIPS } from "../src/game/clips.ts";
import { createMotion, type State, stepMotion } from "../src/game/motion.ts";
import { createSteady, createSteps } from "../src/game/steady.ts";
import { FACTORY, TUNE } from "../src/game/tuning.ts";
import { createWalker, noWalls, paceOf, type Steps, stepWalk } from "../src/game/walk.ts";

type Keys = Partial<Steps>;
const STILL: Steps = { steer: 0, side: 0, gas: false, brake: false, run: false, sprint: false, jump: false };
/** Kerbs of 15 cm, every four and a half metres. */
const kerbs = (_: number, z: number) => (((z % 9) + 9) % 9 < 4.5 ? 0 : 0.15);

function play(keys: (t: number) => Keys, seconds: number, fps: number, ground = kerbs) {
  const [walker, body, motion, steps] = [createWalker(), createBody(), createMotion(), createSteps()];
  const steady = createSteady(["x", "z", "lift"]);
  const seen = { x: 0, z: 0, lift: 0 };
  const states = new Set<State>();
  const from: ({ x: number; z: number } | null)[] = [null, null];
  let [slip, fastest, broken, contacts] = [0, 0, 0, 0];
  let before: number[][] | null = null;
  const speeds: number[] = [];
  for (let n = 0; n < seconds * fps; n++) {
    const now = { ...STILL, ...keys(n / fps) };
    const along = steps.run(1 / fps, (each) => {
      steady.keep(walker);
      stepWalk(walker, now, noWalls, [], [], each);
    });
    steady.show(walker, along, seen);
    const wants = now.gas || now.brake || Boolean(now.side);
    stepMotion(motion, { speed: paceOf(walker), wants, lift: walker.lift, rise: walker.rise, pivot: walker.pivot, coil: Boolean(walker.coil), boarding: null, seated: false }, 1 / fps);
    stepBody(body, { ...seen, vx: walker.vx, vz: walker.vz, rise: walker.rise, facing: walker.facing, state: motion.state, since: motion.since, wants, tall: 1, broad: 1 }, ground, 1 / fps);
    states.add(motion.state);
    speeds.push(paceOf(walker));
    for (const i of [0, 1] as const) {
      const at = ballOf(body, i);
      if (!body.feet[i].down) from[i] = null;
      else if (!from[i]) {
        from[i] = at;
        contacts++;
      } else slip = Math.max(slip, Math.hypot(at.x - from[i].x, at.z - from[i].z));
    }
    const bones = body.places.map(({ x, y, z }) => [x, y, z]);
    if (bones.flat().some((v) => !Number.isFinite(v)) || body.turns.some((q) => !Number.isFinite(q.x + q.w))) broken++;
    if (before && n > 5) bones.forEach((b, i) => (fastest = Math.max(fastest, Math.hypot(...b.map((v, k) => v - before![i]![k]!)) * fps)));
    before = bones;
  }
  return { walker, states, slip, fastest, broken, contacts, speeds };
}

/** Sixty seconds of keys in no order. */
function anyKeys(seed: number) {
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const plan: (Keys & { until: number })[] = [];
  for (let t = 0; t < 61; ) {
    t += 0.1 + random() * 0.7;
    plan.push({ until: t, gas: random() < 0.65, brake: random() < 0.2, side: random() < 0.3 ? 1 : random() < 0.3 ? -1 : 0, run: random() < 0.6, sprint: random() < 0.35, jump: random() < 0.08 });
  }
  return (t: number) => plan.find((p) => t < p.until) ?? {};
}

describe("moving on foot", () => {
  it.each([30, 60, 120, 144].flatMap((fps) => [7, 11, 23].map((seed) => [fps, seed])))("keeps its feet and its pose through a minute of any keys at %i frames a second, keys %i", (fps, seed) => {
    const { states, slip, fastest, broken, contacts } = play(anyKeys(seed!), 60, fps!);
    expect(broken).toBe(0);
    expect(contacts).toBeGreaterThan(120);
    // The brief asks for less than 3 cm.
    expect(slip).toBeLessThan(0.012);
    // A leap of the pose shows as a bone that is faster than any leg.
    expect(fastest).toBeLessThan(17);
    for (const state of ["walk", "run", "stop", "pivot", "coil", "jump", "fall", "land"] as const) expect([...states]).toContain(state);
  });

  it("goes as far at any number of frames", () => {
    const ends = [30, 60, 120, 144].map((fps) => play((t) => (t < 4 ? { gas: true, run: t > 1, side: t > 2 && t < 3 ? 1 : 0 } : {}), 6, fps).walker);
    for (const { x, z } of ends) expect(Math.hypot(x - ends[1]!.x, z - ends[1]!.z)).toBeLessThan(0.25);
  });

  it("answers in the first step, and takes a moment to stop from a sprint", () => {
    const { speeds } = play((t) => (t < 2.5 ? { gas: true, sprint: true } : {}), 4, 60);
    expect(speeds[1]).toBeGreaterThan(0.1);
    expect(Math.max(...speeds)).toBeCloseTo(TUNE.sprint, 1);
    const [let_go, still] = [2.5 * 60, speeds.findIndex((v, i) => i > 151 && v < 0.05)];
    expect(speeds[let_go + 2]).toBeLessThan(TUNE.sprint - 0.1);
    expect((still - let_go) / 60).toBeGreaterThan(0.3);
    expect((still - let_go) / 60).toBeLessThan(0.9);
  });

  it("has a clip for each state, and starts from the brief's speeds", () => {
    for (const name of ["idle", "walk", "run", "sprint", "stop", "pivot", "coil", "jump", "fall", "land", "greet", "talk", "dance"]) expect(Object.keys(CLIPS)).toContain(name);
    expect([FACTORY.walk, FACTORY.run, FACTORY.sprint, FACTORY.rate]).toEqual([1.6, 4, 6.5, 60]);
  });
});
