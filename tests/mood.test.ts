import { barOf } from "../src/game/hand.ts";
// Tired, hurt, dizzy, loaded, on wet ground: the feet still have to hold, the knees have to bend
// the right way, and nothing may jump. Distances come from the bones in the world.
import { MeshStandardMaterial, Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { ballOf, BONES, createBody, type Grip, stepBody, type Wish } from "../src/game/body.ts";
import { BEAT, CLIPS } from "../src/game/clips.ts";
import { createDrape, DRAPE, draped, FAR, hangLoose, LOOSE, stepDrape } from "../src/game/drape.ts";
import { createFeel, type Feel } from "../src/game/feel.ts";
import { createMotion, GREET, type State, stepMotion } from "../src/game/motion.ts";
import { caught, createMood, shortOf, stepMood } from "../src/game/mood.ts";
import { TUNE } from "../src/game/tuning.ts";
import { createWalker, noWalls, paceOf, type Steps, stepWalk } from "../src/game/walk.ts";

type Keys = Partial<Steps>;
const STILL: Steps = { steer: 0, side: 0, gas: false, brake: false, run: false, sprint: false, jump: false };
const FLAT = () => 0;
const bone = (name: (typeof BONES)[number]) => BONES.indexOf(name);

interface Played {
  /** Metres that a foot moved while it was down, and that the ones which slip on wet ground moved. */
  slip: number; slid: number;
  /** The fastest joint and hand against the hips, in metres per second, and the fastest turn of a bone, in radians per second. */
  fastest: number; hand: number; spin: number;
  broken: number; contacts: number;
  /** The least that a knee was bent, in radians; below zero is the wrong way. */
  bent: number;
  states: State[];
}
/** Plays keys and feelings, and gives the worst of everything. `each` sees every frame. */
function play(keys: (t: number) => Keys, felt: (t: number) => Partial<Feel>, seconds: number, fps = 60, ground: (x: number, z: number) => number = FLAT, each?: (body: ReturnType<typeof createBody>, t: number, state: State) => void, more?: (t: number) => Partial<Wish>): Played {
  const [walker, body, motion, feel] = [createWalker(), createBody(), createMotion(), createFeel()];
  const dt = 1 / fps;
  const from: ({ x: number; z: number } | null)[] = [null, null];
  const seen: Played = { slip: 0, slid: 0, fastest: 0, hand: 0, spin: 0, broken: 0, contacts: 0, bent: Infinity, states: [] };
  const [places, turns, hands] = [body.places.map(() => new Vector3()), body.turns.map(() => new Quaternion()), body.handPlaces.map(() => new Vector3())];
  const rel = new Quaternion();
  for (let n = 0; n < seconds * fps; n++) {
    const t = n / fps;
    const now = { ...STILL, ...keys(t) };
    Object.assign(feel, felt(t));
    stepWalk(walker, now, noWalls, [], [], dt);
    const wants = now.gas || now.brake || Boolean(now.side);
    stepMotion(motion, { speed: paceOf(walker), wants, lift: walker.lift, rise: walker.rise, pivot: walker.pivot, coil: Boolean(walker.coil), boarding: null, seated: false, social: feel.social }, dt);
    stepBody(body, { x: walker.x, z: walker.z, vx: walker.vx, vz: walker.vz, lift: walker.lift, rise: walker.rise, facing: walker.facing, state: motion.state, since: motion.since, wants, tall: 1, broad: 1, feel, ...more?.(t) }, ground, dt);
    if (seen.states.at(-1) !== motion.state) seen.states.push(motion.state);
    for (const i of [0, 1] as const) {
      const at = ballOf(body, i);
      const foot = body.feet[i];
      if (!foot.down) from[i] = null;
      else if (!from[i]) {
        from[i] = at;
        seen.contacts++;
      } else {
        const far = Math.hypot(at.x - from[i].x, at.z - from[i].z);
        // The one that slips on wet ground is meant to.
        if (foot.slide < 90) seen.slid = Math.max(seen.slid, far);
        else seen.slip = Math.max(seen.slip, far);
      }
      // The shin against the thigh turns about the knee's own axis, and only backwards.
      rel.copy(body.turns[bone(i ? "thighL" : "thighR")]!).invert().multiply(body.turns[bone(i ? "shinL" : "shinR")]!);
      seen.bent = Math.min(seen.bent, -2 * Math.asin(Math.max(-1, Math.min(1, rel.x * Math.sign(rel.w || 1)))));
    }
    if ([...body.places, ...body.handPlaces].some((p) => !Number.isFinite(p.x + p.y + p.z)) || [...body.turns, ...body.handTurns].some((q) => !Number.isFinite(q.x + q.y + q.z + q.w))) seen.broken++;
    if (n > 5) {
      body.places.forEach((p, k) => (seen.fastest = Math.max(seen.fastest, p.distanceTo(places[k]!) * fps)));
      body.handPlaces.forEach((p, k) => (seen.hand = Math.max(seen.hand, p.distanceTo(hands[k]!) * fps)));
      body.turns.forEach((q, k) => (seen.spin = Math.max(seen.spin, q.angleTo(turns[k]!) * fps)));
    }
    body.places.forEach((p, k) => places[k]!.copy(p));
    body.handPlaces.forEach((p, k) => hands[k]!.copy(p));
    body.turns.forEach((q, k) => turns[k]!.copy(q));
    each?.(body, t, motion.state);
  }
  return seen;
}

/** Keys in no order, always the same for the same seed. */
function anyKeys(seed: number, seconds: number) {
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const plan: (Keys & { until: number })[] = [];
  for (let t = 0; t < seconds + 1; ) {
    t += 0.15 + random() * 0.9;
    plan.push({ until: t, gas: random() < 0.6, brake: random() < 0.2, side: random() < 0.25 ? 1 : random() < 0.3 ? -1 : 0, run: random() < 0.6, sprint: random() < 0.4, jump: random() < 0.06 });
  }
  return (t: number) => plan.find((p) => t < p.until) ?? {};
}

const FELT: [string, Partial<Feel>][] = [
  ["fresh", {}],
  ["out of breath", { stamina: 0.05 }],
  ["tired", { tired: 1 }],
  ["hurt", { hurt: 1 }],
  ["dizzy", { dizzy: 1 }],
  ["with a bag", { carrying: "bag" }],
  ["with a box", { carrying: "box" }],
  ["on a wet street", { wet: 1 }],
  ["in the mud", { surface: "mud" }],
  ["on grass", { surface: "grass" }],
  ["in a storm", { wet: 1, rain: 1, wind: 1 }],
  ["with everything at once", { stamina: 0.05, tired: 1, hurt: 1, dizzy: 1, carrying: "box", surface: "mud", wet: 1, rain: 1, wind: 1 }],
];

const still = () => ({});
const walk = (t: number): Keys => ({ gas: t > 0.5 });
/** Bow of the chest, forward positive. */
const bowOf = (body: ReturnType<typeof createBody>) => {
  const up = new Vector3(0, 1, 0).applyQuaternion(body.turns[bone("chest")]!);
  return Math.atan2(-up.z, up.y);
};

describe("every condition", () => {
  it.each(FELT.flatMap(([name, felt]) => [30, 60, 144].map((fps) => [name, fps, felt] as const)))("keeps feet, knees and pose: %s, at %i frames a second", (_, fps, felt) => {
    const p = play(anyKeys(7, 40), () => felt, 40, fps);
    expect(p.broken).toBe(0);
    expect(p.contacts).toBeGreaterThan(80);
    expect(p.slip).toBeLessThan(0.012);
    expect(p.slid).toBeLessThan(TUNE.slipFar + 0.012);
    // Knees are never straight, let alone the wrong way round.
    expect(p.bent).toBeGreaterThan(0.2);
    expect(p.fastest).toBeLessThan(17);
    expect(p.spin).toBeLessThan(50);
  });

  it.each([30, 60, 144])("comes and goes without a jump, on the move at %i frames a second", (fps) => {
    const all = FELT.map(([, felt]) => felt);
    const p = play(anyKeys(11, 60), (t) => ({ ...createFeel(), ...all[(Math.floor(t * 1.7) * 7) % all.length] }), 60, fps);
    expect(p.broken).toBe(0);
    expect(p.slip).toBeLessThan(0.012);
    expect(p.bent).toBeGreaterThan(0.2);
    expect(p.fastest).toBeLessThan(17);
    expect(p.spin).toBeLessThan(50);
  });

  it("comes and goes without a jump while standing", () => {
    const all = FELT.map(([, felt]) => felt);
    const p = play(still, (t) => ({ ...createFeel(), ...all[(Math.floor(t / 1.5) * 5) % all.length] }), 60);
    expect(p.fastest).toBeLessThan(3);
    expect(p.hand).toBeLessThan(5);
    expect(p.spin).toBeLessThan(15);
  });

  it("shortens the stride, and lets the sore foot down for less time", () => {
    const down = (felt: Partial<Feel>) => {
      const time = [0, 0];
      const { contacts } = play(walk, () => felt, 14, 60, FLAT, (body, t) => t > 4 && body.feet.forEach((foot, i) => (time[i]! += foot.down ? 1 / 60 : 0)));
      return { right: time[0]!, left: time[1]!, contacts };
    };
    const [fresh, spent, hurt] = [down({}), down({ stamina: 0.05 }), down({ hurt: 1 })];
    expect(Math.abs(fresh.right - fresh.left)).toBeLessThan(0.3);
    expect(spent.contacts).toBeGreaterThan(fresh.contacts * 1.1);
    expect(hurt.right).toBeLessThan(hurt.left * 0.8);
  });

  it("puts hands on the knees when there is no breath left, and lets go by degrees", () => {
    const gaps: number[] = [];
    const bows: number[] = [];
    play(still, (t) => ({ stamina: t < 5 ? 0.05 : Math.min(1, 0.05 + (t - 5) * 0.05) }), 26, 60, FLAT, (body, t) => {
      bows.push(bowOf(body));
      if (t > 4 && t < 5) gaps.push(...[0, 1].map((i) => body.handPlaces[i * 3 + 1]!.distanceTo(body.places[bone(i ? "shinL" : "shinR")]!)));
    });
    // The knuckles are on the lower end of the thigh.
    expect(Math.max(...gaps)).toBeLessThan(0.17);
    expect(bows[4 * 60]).toBeGreaterThan(0.7);
    expect(bows[11 * 60]).toBeLessThan(bows[6 * 60]! - 0.05);
    expect(Math.abs(bows.at(-1)!)).toBeLessThan(0.15);
    // Walking off, one straightens up at once.
    let bow = 0;
    play((t) => ({ gas: t > 4 }), () => ({ stamina: 0.05 }), 5, 60, FLAT, (body) => (bow = bowOf(body)));
    expect(bow).toBeLessThan(0.45);
  });

  it("holds a box in front with both hands, whatever the legs do", () => {
    const [across, ahead, high] = [[Infinity, 0], [Infinity, 0], [Infinity, 0]];
    const note = (range: number[], v: number) => ((range[0] = Math.min(range[0]!, v)), (range[1] = Math.max(range[1]!, v)));
    play(anyKeys(23, 40), () => ({ carrying: "box" }), 40, 60, FLAT, (body, t) => {
      if (t < 1.5) return;
      const [r, l] = [body.handPlaces[1]!, body.handPlaces[4]!];
      note(across, r.distanceTo(l));
      for (const hand of [r, l]) note(ahead, body.places[bone("spine")]!.z - hand.z), note(high, hand.y - body.places[0]!.y);
      expect(body.load.much).toBeGreaterThan(0.95);
      expect(body.load.place.distanceTo(new Vector3().addVectors(r, l).multiplyScalar(0.5))).toBeLessThan(0.09);
    });
    expect(across[1]! - across[0]!).toBeLessThan(0.03);
    expect(ahead[0]).toBeGreaterThan(0.12);
    expect(high[0]).toBeGreaterThan(-0.15);
  });

  it("swings only the free arm with a bag", () => {
    const range = [[Infinity, -Infinity], [Infinity, -Infinity]];
    play(walk, () => ({ carrying: "bag" }), 6, 60, FLAT, (body, t) => {
      if (t < 2) return;
      [0, 3].forEach((k, i) => {
        const z = body.handPlaces[k]!.z;
        range[i] = [Math.min(range[i]![0]!, z), Math.max(range[i]![1]!, z)];
      });
    });
    const [free, full] = range.map(([a, b]) => b! - a!);
    expect(free).toBeGreaterThan(0.25);
    expect(full).toBeLessThan(free! * 0.5);
  });

  it("slips now and then in the wet at a sprint, only then, and catches itself", () => {
    const run = (felt: Partial<Feel>, keys: Keys) => {
      let times = 0;
      let [before, most] = [99, 0];
      play(() => keys, () => felt, 60, 60, FLAT, (body) => {
        if (body.mood.slipped < before) times++;
        before = body.mood.slipped;
        most = Math.max(most, caught(body.mood));
      });
      return { times, most };
    };
    const wet = run({ wet: 1 }, { gas: true, sprint: true, run: true });
    expect(wet.times).toBeGreaterThan(1);
    expect(wet.times).toBeLessThan(11);
    expect(wet.most).toBeGreaterThan(0.9);
    expect(run({}, { gas: true, sprint: true, run: true }).times).toBe(0);
    expect(run({ wet: 1 }, { gas: true, run: true }).times).toBe(0);
  });

  it("goes up and down a slope and stairs", () => {
    // Along -z it climbs, a metre in every four, and then as steps of 17 cm.
    const slope = 0.25;
    const hill = (_: number, z: number) => -z * slope;
    const stairs = (_: number, z: number) => Math.round((-z * 0.6) / 0.17) * 0.17;
    const bows: number[] = [];
    for (const [way, sign] of [[{ gas: true }, 1], [{ brake: true }, -1]] as const) {
      let bow = 0;
      const p = play((t) => (t > 0.5 ? way : {}), () => ({ slope: slope * sign }), 8, 60, hill, (body) => (bow = bowOf(body)));
      expect(p.slip).toBeLessThan(0.012);
      expect(p.bent).toBeGreaterThan(0.2);
      expect(p.fastest).toBeLessThan(12);
      bows.push(bow);
      const steps = play((t) => (t > 0.5 ? way : {}), () => ({ slope: 0.6 * sign }), 8, 60, stairs);
      expect(steps.broken).toBe(0);
      expect(steps.slip).toBeLessThan(0.012);
      expect(steps.bent).toBeGreaterThan(0.2);
      expect(steps.fastest).toBeLessThan(12);
    }
    expect(bows[0]).toBeGreaterThan(bows[1]! + 0.08);
  });

  it("works out strides that stay within reason", () => {
    const mood = createMood();
    for (let i = 0; i < 600; i++) stepMood(mood, { ...createFeel(), ...FELT.at(-1)![1], slope: 0.8 }, 2, true, true, false, 1 / 60);
    expect(shortOf(mood)).toBeGreaterThanOrEqual(0.55);
    expect(shortOf(createMood())).toBe(1);
  });

  it("does not walk like a loop", () => {
    const landed: number[] = [];
    let steps = 0;
    play(walk, () => ({}), 30, 120, FLAT, (body, t) => {
      if (body.steps !== steps && t > 4) landed.push(t);
      steps = body.steps;
    });
    const gaps = landed.slice(1).map((t, i) => t - landed[i]!);
    const middle = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    const spread = Math.sqrt(gaps.reduce((a, b) => a + (b - middle) ** 2, 0) / gaps.length) / middle;
    expect(spread).toBeGreaterThan(0.01);
    expect(spread).toBeLessThan(0.08);
  });
});

describe("hands that hold something", () => {
  /** Where the middle of what a closed hand holds is, before its palm, the model's metres from the feet. */
  const bar = barOf(0.9);
  const fist = (body: ReturnType<typeof createBody>, i: 0 | 1) => new Vector3(i ? bar.out : -bar.out, -bar.down, 0).applyQuaternion(body.handTurns[i * 3]!).add(body.handPlaces[i * 3]!);
  const grip = (x: number, y: number, z: number, more: Partial<Grip> = {}): Grip => ({ x, y, z, tx: 0, ty: 1, tz: 0, hold: 1, close: 0.9, ...more });

  it.each([["standing", still], ["walking", walk], ["with any keys", anyKeys(7, 20)]] as const)("keeps a hand on it: %s", (name, keys) => {
    const held = grip(0.35, 0.95, -0.35);
    let [worst, free] = [0, 0];
    play(keys, () => ({}), 8, 60, FLAT, (body, t) => {
      if (t < 2) return;
      worst = Math.max(worst, fist(body, 0).distanceTo(new Vector3(held.x, held.y, held.z)));
      free = Math.max(free, -body.handPlaces[3]!.z);
    }, () => ({ holds: [held, null] }));
    expect(worst).toBeLessThan(name === "with any keys" ? 0.08 : 0.02);
    // The other arm swings on.
    if (name === "walking") expect(free).toBeGreaterThan(0.15);
  });

  it("snaps neither when it appears or goes, nor when it is suddenly somewhere else", () => {
    const spots = [null, grip(0.35, 0.95, -0.35), grip(0.1, 1.25, -0.4), null, grip(0.4, 0.8, 0.05), grip(0.3, 1, -0.3, { hold: 0.5 })];
    const at = (t: number) => spots[Math.floor(t / 0.9) % spots.length]!;
    for (const [keys, most] of [[still, 6.5], [walk, 7.5]] as const) for (const fps of [30, 144]) {
      const p = play(keys, () => ({}), 12, fps, FLAT, undefined, (t) => ({ holds: [at(t), at(t + 2) && { ...at(t + 2)!, x: -at(t + 2)!.x }], reach: at(t) ? 1 : 0 }));
      expect(p.broken).toBe(0);
      expect(p.hand).toBeLessThan(most);
      expect(p.spin).toBeLessThan(40);
      expect(p.slip).toBeLessThan(0.012);
    }
  });

  it("bends to get at something low, far or beside, with both feet where they were", () => {
    for (const [x, y, z] of [[0.1, 0.7, -0.62], [0.1, 1, -0.7], [0.1, 1.2, -0.68], [0.68, 1, -0.1], [0.62, 0.7, -0.15]] as const) {
      let [off, steps] = [0, 0];
      const p = play(still, () => ({}), 5, 60, FLAT, (body, t) => {
        if (t > 4) off = fist(body, 0).distanceTo(new Vector3(x, y, z));
        steps = body.steps;
      }, (t) => ({ holds: [t > 1 ? grip(x, y, z) : null, null], reach: t > 1 ? 1 : 0, reachLow: y }));
      expect(off, `${x} ${y} ${z}`).toBeLessThan(0.03);
      expect(steps).toBe(0);
      expect(p.slip).toBeLessThan(0.012);
      expect(p.bent).toBeGreaterThan(0.2);
      expect(p.fastest).toBeLessThan(4);
    }
  });
});

describe("turning right round", () => {
  it("brakes, sinks over the outer foot and pushes off, without a jump", () => {
    for (const keys of [{ run: true }, { run: true, sprint: true }]) {
      const low: number[] = [];
      const hips: number[] = [];
      const p = play((t) => (t < 2 ? { gas: true, ...keys } : { brake: true, ...keys }), () => ({}), 4, 60, FLAT, (body, t, state) => {
        hips.push(body.places[0]!.y);
        if (state === "pivot" && t > 1.9) low.push(body.places[0]!.y);
      });
      expect(p.states).toContain("pivot");
      expect(Math.min(...low)).toBeLessThan(Math.min(...hips.slice(60, 115)) - 0.03);
      expect(p.slip).toBeLessThan(0.012);
      expect(p.fastest).toBeLessThan(17);
    }
    expect(Object.values(CLIPS).filter(({ standIn }) => standIn)).toEqual([]);
  });
});

describe("with others", () => {
  it("greets once, with the hand beside the head, and stands again", () => {
    let top = 0;
    let last: State = "idle";
    const p = play(still, (t) => ({ social: t > 0.5 ? "greet" : null }), 6, 60, FLAT, (body, _, state) => {
      top = Math.max(top, body.handPlaces[1]!.y);
      last = state;
    });
    expect(p.states).toEqual(["idle", "greet", "idle"]);
    expect(last).toBe("idle");
    expect(top).toBeGreaterThan(1.5);
    expect(p.hand).toBeLessThan(6);
    expect(p.slip).toBeLessThan(0.012);
  });

  it("says when it is over, so that the game can clear it, and may greet again", () => {
    const motion = createMotion();
    const facts = { speed: 0, wants: false, lift: 0, rise: 0, pivot: false, boarding: null, seated: false, social: "greet" as const };
    for (let t = 0; t <= GREET + 0.1; t += 0.05) stepMotion(motion, facts, 0.05);
    expect([motion.state, motion.over]).toEqual(["idle", "greet"]);
    stepMotion(motion, { ...facts, social: null }, 0.05);
    expect(motion.over).toBeNull();
    stepMotion(motion, facts, 0.05);
    expect(motion.state).toBe("greet");
  });

  it.each(["talk", "dance"] as const)("goes on with it until somebody walks: %s", (social) => {
    const p = play((t) => ({ gas: t > 22 && t < 23 }), (t) => ({ social: t > 0.5 ? social : null }), 26, 60);
    expect(p.states.slice(0, 3)).toEqual(["idle", social, "walk"]);
    expect(p.states.at(-1)).toBe("idle");
    expect(p.fastest).toBeLessThan(6);
    expect(p.hand).toBeLessThan(6);
    expect(p.spin).toBeLessThan(25);
    expect(p.slip).toBeLessThan(0.012);
    expect(p.bent).toBeGreaterThan(0.2);
  });

  it("dances four bars, and steps to the beat", () => {
    expect(CLIPS.dance.seconds).toBeCloseTo((4 * 4 * 60) / 100);
    const landed: number[] = [];
    let steps = 0;
    play(still, () => ({ social: "dance" }), 20, 120, FLAT, (body, t) => {
      if (body.steps > steps) landed.push(t);
      steps = body.steps;
    });
    // One step on every beat.
    expect(landed.length / (20 / BEAT)).toBeGreaterThan(0.85);
    expect(landed.length / (20 / BEAT)).toBeLessThan(1.15);
  });
});

describe("loose cloth", () => {
  const run = (seconds: number, fps: number, keys: (t: number) => Keys, felt: Partial<Feel> = {}) => {
    const own = createDrape();
    const rows: { x: number; z: number; turn: number }[] = [];
    play(keys, () => felt, seconds, fps, FLAT, (body) => {
      stepDrape(body, 1 / fps, own, { ...createFeel(), ...felt });
      const [x, z, turn] = own.uniforms.drapeLag.value;
      rows.push({ x, z, turn });
    });
    return rows;
  };
  it("stays behind, goes on after a stop, and comes to rest", () => {
    const rows = run(6, 60, (t) => (t > 1 && t < 3 ? { gas: true, run: true } : {}));
    // Setting off the way of -z, the cloth is behind: +z.
    expect(rows[Math.round(1.2 * 60)]!.z).toBeGreaterThan(0.008);
    expect(Math.min(...rows.slice(3 * 60, 4 * 60).map(({ z }) => z))).toBeLessThan(-0.008);
    expect(Math.abs(rows.at(-1)!.z)).toBeLessThan(0.002);
    for (const { x, z, turn } of rows) for (const v of [x, z, turn]) expect(Math.abs(v)).toBeLessThanOrEqual(FAR);
  });
  it("is the same at any number of frames, and moves in a gale", () => {
    const keys = (t: number) => ({ gas: t > 0.5, run: true });
    const [slow, fast] = [run(3, 30, keys), run(3, 120, keys)];
    for (const t of [1, 1.5, 2, 2.9]) expect(Math.abs(slow[Math.round(t * 30)]!.z - fast[Math.round(t * 120)]!.z)).toBeLessThan(0.004);
    expect(Math.max(...run(4, 60, still, { wind: 1 }).map(({ x }) => x))).toBeGreaterThan(0.01);
  });
  it("does nothing when it is switched off", () => {
    const own = createDrape();
    own.uniforms.drape.value = 0;
    play(walk, () => ({}), 2, 60, FLAT, (body) => stepDrape(body, 1 / 60, own));
    expect(own.uniforms.drapeLag.value).toEqual([0, 0, 0]);
    expect(DRAPE).toContain("if (drape > 0.0)");
  });
  it("fits into the shader of a figure, before the bones, and on top of what is there", () => {
    const shader = { uniforms: {}, vertexShader: "#include <common>\nattribute vec2 rig;\nvoid main() {\n#include <begin_vertex>\n#include <skinning_vertex>\n}" };
    const material = new MeshStandardMaterial();
    let before = 0;
    material.onBeforeCompile = () => void before++;
    draped(material, LOOSE.tee).onBeforeCompile(shader as never, null as never);
    expect(before).toBe(1);
    expect(shader.vertexShader.match(/attribute vec2 rig/g)).toHaveLength(1);
    expect(shader.vertexShader.indexOf("drapeLag.xy")).toBeLessThan(shader.vertexShader.indexOf("#include <skinning_vertex>"));
    expect(Object.keys(shader.uniforms).sort()).toEqual(["drape", "drapeCut", "drapeLag", "drapeWind"]);
    const bare = { uniforms: {}, vertexShader: "#include <common>\n#include <skinning_vertex>" };
    hangLoose(bare, LOOSE.trousers);
    expect(bare.vertexShader).toContain("attribute vec2 rig;");
  });
});

it("costs next to nothing", () => {
  const [body, feel, own] = [createBody(), { ...createFeel(), ...FELT.at(-1)![1] }, createDrape()];
  const wish = { x: 0, z: 0, vx: 0, vz: -4, lift: 0, rise: 0, facing: 0, state: "run" as const, since: 0, wants: true, tall: 1, broad: 1, feel };
  const go = (frames: number) => {
    for (let i = 0; i < frames; i++) {
      wish.z -= 4 / 60;
      wish.since += 1 / 60;
      stepBody(body, wish, FLAT, 1 / 60);
      stepDrape(body, 1 / 60, own, feel);
    }
  };
  go(5000);
  const from = performance.now();
  go(10_000);
  expect((performance.now() - from) / 10_000).toBeLessThan(0.1);
});
