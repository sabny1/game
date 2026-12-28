// How people act in a scene. Their steps come from the same skeleton as the player's
// (body.ts): it plants the feet and turns the body. On top of that everything here is a goal
// that a spring follows, each joint a little later than the one that moves it, so nothing
// ever starts, stops or changes its mind at once. Plain maths; tests measure it.
import { Matrix4, Quaternion, Vector3 } from "three";
import { type Body, BONES, createBody, REST, stepBody } from "../../game/body.ts";
import { createMotion, type Motion, stepMotion } from "../../game/motion.ts";
import { follow, type Spring, spring } from "../../game/tuning.ts";
import { createSpeech, type Ease, easeOf, type Speech, stepSpeech } from "./gesture.ts";
import { createHead, type HeadNow, type HeadPose, stepHead } from "./head.ts";
import { graspAt } from "../cover.ts";
import { createHand, type Goal as HandGoal, halvesOf, type HandNow, type Contact, handPoints, HANG, type Hold, layHand, PUPPET, type ShapeName, stepHand, WRIST } from "./hands.ts";
import { type Lips, SHUT } from "./lips.ts";
import type { Mood } from "./voice.ts";

const B = Object.fromEntries(BONES.map((name, i) => [name, i])) as Record<(typeof BONES)[number], number>;
const { abs, atan2, cos, exp, hypot, max, min, PI, sin, sqrt } = Math;
const clamp = (v: number, a: number, b: number) => max(a, min(b, v));
const wrap = (a: number) => atan2(sin(a), cos(a));
const ramp = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Never quite still, never twice the same: three slow waves that do not fit each other. */
const drift = (t: number, seed: number) => (sin(t * 0.73 + seed * 5.1) + sin(t * 1.27 + seed * 9.7) * 0.6 + sin(t * 2.11 + seed * 3.3) * 0.35) / 1.95;

export type Spot3 = readonly [number, number, number];
/** Somebody in the scene, or a place in it. */
export type Target = string | Spot3;

export type Act =
  | "explain" | "offer" | "point" | "shrug" | "hips" | "crossed" | "chin" | "wave" | "beckon" | "cheer" | "clap" | "brow" | "heart" | "phone" | "camera" | "carry" | "heave" | "touch" | "raise" | "flag" | "laugh" | "guide" | "nod" | "no" | "bow" | "lean" | "roll" | "palm" | "palms" | "rub" | "hold" | "one" | "call";

export interface Role {
  id: string;
  who: string;
  colour: string;
  /** Where they stand when it begins: right, back, and which way they face. */
  start: readonly [number, number, number];
  walks?: readonly { t: number; to: readonly [number, number]; pace?: number; /** Walks along something with the body turned this way. */ facing?: number; /** Is simply there, facing this way: for a cut. */ snap?: number }[];
  /** Which way the body turns once it stands. */
  faces?: readonly { t: number; to: Target | number }[];
  /** Where the eyes go. Without any they go to whoever talks. */
  looks?: readonly { t: number; at: Target | null }[];
  does?: readonly { t: number; end: number; what: Act; at?: Target; left?: boolean; much?: number; /** For a palm on a car: when it comes down with a pat. */ pats?: readonly number[] }[];
}

/** What a scene tells its actors every moment. */
export interface Cue {
  /** Time of the scene, which may stand still, while bodies never do. */
  time: number;
  /** Who talks, and how strongly a word was just stressed. */
  talker: string | null;
  stress: number;
  /** The next word that will be stressed, in seconds: hands get ready before it. */
  ahead?: { in: number; weight: number } | null;
  /** How the line is meant. */
  mood?: Mood;
  /** The mouth of whoever talks. */
  lips?: Lips;
  /** Eyes of somebody, or a place. */
  find(target: Target): Vector3 | null;
  /** The edge of the shutter, for hands that pull it: how hard they pull now. */
  strain: number;
  /** Rolling up the cover: how many reaches of a hand it is on its way, and how thick. */
  /** How high whatever stands there is, under a palm. */
  skin?: (x: number, z: number) => number;
  roll?: { reach: number; thick: number; clear?: (p: Vector3) => number };
  /** How high the ground is, where it is not level. */
  ground?(x: number, z: number): number;
}
const LEVEL = () => 0;

const CH = ["px", "py", "pz", "bow", "yaw", "roll", "spineBow", "spineYaw", "spineRoll", "chestBow", "chestYaw", "chestRoll", "headBow", "headYaw", "headRoll", "shrug"] as const;
type Channel = (typeof CH)[number];
type Goal = Record<Channel, number>;
/** Seconds each joint trails behind its goal: big masses slowly, and hands after arms. */
const LATE: Record<Channel, number> = {
  px: 0.62, py: 0.3, pz: 0.45, bow: 0.4, yaw: 0.42, roll: 0.55,
  spineBow: 0.36, spineYaw: 0.38, spineRoll: 0.5, chestBow: 0.3, chestYaw: 0.33, chestRoll: 0.42,
  headBow: 0.2, headYaw: 0.21, headRoll: 0.34,
shrug: 0.22,
};
const REACH = 0.488;

export interface Actor {
  role: Role;
  manner: Manner;
  /** How far they are into the mood of their own line. */
  moved: Spring;
  mood: Mood;
  body: Body;
  motion: Motion;
  at: { x: number; z: number; vx: number; vz: number; facing: number };
  clock: number;
  seed: number;
  goal: Goal;
  springs: Record<Channel, Spring>;
  /** What is left of the last stressed words, for the head and for each hand. */
  beat: { head: number; right: number; left: number };
  hands: [HandNow, HandNow];
  head: HeadNow;
  speech: Speech;
  /** How they stand while they listen, and when that changes. */
  ease: { now: Ease; until: number; turn: number };
  /** Which leg carries the weight, and when that changes. */
  weight: { side: number; until: number };
  talkedFor: number;
  heard: { who: string | null; since: number };
  /** Hands on something that is not part of the body: in the scene. */
  hold: [Vector3 | null, Vector3 | null];
  held: [Spring, Spring];
  grip: [ShapeName, ShapeName];
  heldAt: [Vector3, Vector3];
  /** How a hand that lies on something is turned, and whether it does right now. */
  palm: [Quaternion | null, Quaternion | null];
  palmed: [boolean, boolean];
  flat: [Spring, Spring];
  /** How far each palm is moved for the folds under it, and what its fingers lie on. */
  press: [Spring, Spring];
  reaches: Spring;
  /** How far they bend over to get their palms where they lie. */
  over: number;
  cloth: [Contact | null, Contact | null];
  /** Seconds since each hand began to take a new hold of a shutter. */
  regrip: [number, number];
  /** The twist of each forearm for that. */
  twist: [number, number];
  /** The finished picture, in the order of PUPPET. */
  places: Vector3[];
  turns: Quaternion[];
  moving: number;
  snapped: number;
  /** The mouth, for mouth.ts. */
  lips: Lips;
  /** Both bones of both arms in the last picture, and how fast each turns. */
  arms: { turn: Quaternion; fast: number }[];
}

/** How somebody carries themselves, always, whatever they do. */
interface Manner {
  /** How large their gestures are, and how quickly they move. */
  size: number;
  quick: number;
  /** Bowed back, chin up (below zero), a head held to one side, and how much they sway and bounce. */
  stoop: number;
  chin: number;
  tilt: number;
  sway: number;
  bounce: number;
  /** Where the hands of a talk are, up or down from the belt line. */
  lift: number;
  /** What their hands do while they listen, in turn. */
  ease: readonly Ease[];
}
const PLAIN: Manner = { size: 1, quick: 1, stoop: 0, chin: 0, tilt: 0, sway: 1, bounce: 1, lift: 0, ease: ["hang"] };
export const MANNERS: Record<string, Partial<Manner>> = {
  // Forty years bent over engines: slow, few and low moves, each of them meant.
  darmo: { size: 0.72, quick: 0.78, stoop: 0.085, chin: 0.02, sway: 0.7, bounce: 0.7, lift: -0.06, ease: ["behind", "hang", "hip"] },
  // Cannot stand still, and talks with his whole body.
  raka: { size: 1.35, quick: 1.3, stoop: -0.01, sway: 1.25, bounce: 1.5, lift: 0.05, ease: ["hang", "hip", "clasp"] },
  // Chest out, chin up, head to one side. Knows that he is being looked at.
  galang: { size: 0.95, quick: 0.88, stoop: -0.05, chin: -0.085, tilt: 0.075, sway: 1.3, bounce: 0.8, ease: ["pocket", "hang", "pocket"] },
  // Leans in to whoever she talks to.
  ratna: { size: 1.1, quick: 1, stoop: 0.05, tilt: -0.04, bounce: 1.1, lift: 0.03, ease: ["clasp", "hang"] },
  // Upright and precise.
  sari: { size: 0.85, quick: 1.05, stoop: -0.03, chin: -0.02, sway: 0.7, ease: ["hang", "hip"] },
  lilis: { size: 0.75, quick: 0.95, stoop: 0.03, chin: 0.05, sway: 0.6, lift: 0.04, ease: ["hang", "clasp"] },
  budi: { size: 1.1, quick: 0.9, stoop: -0.03, chin: -0.04, sway: 1.1, ease: ["pocket", "hip", "hang"] },
  // Never raises his voice, and never moves more than he has to.
  rudi: { size: 0.7, quick: 0.72, stoop: -0.05, chin: -0.07, sway: 0.5, bounce: 0.5, ease: ["pocket", "behind", "pocket"] },
  courier: { size: 1.2, quick: 1.35, bounce: 1.3, ease: ["hang", "clasp"] },
  bagus: { size: 1.1, quick: 1.2, bounce: 1.3, ease: ["hang", "pocket"] },
  sekar: { size: 1.15, quick: 1.15, tilt: 0.05, bounce: 1.2, lift: 0.04, ease: ["clasp", "hip", "hang"] },
};
/** What a mood adds while somebody talks. */
const MOODS: Record<Mood, { size: number; open: number; chin: number; tilt: number; near: number; nod: number; smile: number }> = {
  plain: { size: 1, open: 0, chin: 0, tilt: 0, near: 0, nod: 1, smile: 0 },
  proud: { size: 1, open: 0.06, chin: -0.06, tilt: 0, near: 0, nod: 0.9, smile: 0.25 },
  tender: { size: 0.6, open: -0.03, chin: 0.1, tilt: 0.07, near: 0.01, nod: 0.6, smile: 0.15 },
  teasing: { size: 1.05, open: 0.03, chin: -0.05, tilt: 0.12, near: 0.03, nod: 0.8, smile: 0.5 },
  excited: { size: 1.4, open: 0.04, chin: -0.04, tilt: 0, near: 0.05, nod: 1.3, smile: 0.45 },
  tired: { size: 0.65, open: -0.07, chin: 0.09, tilt: 0.04, near: 0, nod: 0.7, smile: -0.05 },
  sorry: { size: 0.6, open: -0.06, chin: 0.14, tilt: 0.05, near: 0.02, nod: 0.7, smile: -0.15 },
  firm: { size: 1, open: 0.04, chin: 0.02, tilt: 0, near: 0.06, nod: 1.25, smile: -0.1 },
  warm: { size: 0.95, open: 0.02, chin: 0, tilt: 0.06, near: 0.03, nod: 1, smile: 0.45 },
};

const empty = (): Goal => Object.fromEntries(CH.map((k) => [k, 0])) as Goal;
export function createActor(role: Role, index: number): Actor {
  const [x, z, facing] = role.start;
  const goal = empty();
  return {
    role, manner: { ...PLAIN, ...MANNERS[role.id] }, moved: spring(), mood: "plain", body: createBody(), motion: createMotion(), at: { x, z, vx: 0, vz: 0, facing },
    clock: index * 3.7, seed: index * 1.31 + 0.4, goal,
    springs: Object.fromEntries(CH.map((k) => [k, spring()])) as Record<Channel, Spring>,
    head: createHead(index * 0.37 + 0.11), beat: { head: 0, right: 0, left: 0 }, hands: [createHand(index % 3 === 2 ? 0.09 : 0), createHand(index % 3 === 2 ? 0 : 0.08)], speech: createSpeech(index), ease: { now: MANNERS[role.id]?.ease?.[0] ?? "hang", until: 4 + index * 1.7, turn: 0 }, weight: { side: index % 2 ? 1 : -1, until: 1.2 + index * 0.9 }, talkedFor: 0, heard: { who: null, since: 9 },
    hold: [null, null], held: [spring(), spring()], grip: ["grip", "grip"], heldAt: [new Vector3(), new Vector3()], palm: [null, null], palmed: [false, false], flat: [spring(), spring()], regrip: [0, 0], press: [spring(), spring()], reaches: spring(), over: 0, cloth: [null, null], twist: [0, 0],
    places: PUPPET.map(({ rest: [a, b, c] }) => new Vector3(a, b, c)), turns: PUPPET.map(() => new Quaternion()), moving: 0, snapped: -1, lips: { open: 0, wide: 0 },
    arms: [0, 1, 2, 3].map(() => ({ turn: new Quaternion(), fast: 0 })),
  };
}

const latest = <T extends { t: number }>(list: readonly T[] | undefined, time: number): T | null => {
  let found: T | null = null;
  for (const item of list ?? []) if (item.t <= time) found = item;
  return found;
};

/** Up to `most`, slower and slower towards it. */
const soft = (v: number, most: number) => most * Math.tanh(v / most);
interface Doing {
  right?: Hold;
  left?: Hold;
  add?: Partial<Goal>;
}
/** What a move looks like `u` seconds in. */
function shape(what: Act, u: number): Doing {
  switch (what) {
    case "offer":
      return { right: { at: [0.3, 1.1, 0.33], twist: 0.92, flex: -0.12, out: 0.28, shape: "cup" }, add: { chestYaw: 0.08, roll: 0.01 } };
    case "shrug": {
      // Up with the shoulders, and down again before the hands are.
      const up = ramp(0, 0.3, u) * (1 - 0.7 * ramp(0.75, 1.25, u));
      return { right: { at: [0.36, 1.12 + up * 0.05, 0.2], twist: 1, flex: -0.45, out: 0.3, shape: "open" }, left: { at: [0.34, 1.07 + up * 0.05, 0.21], twist: 0.9, flex: -0.35, out: 0.25, shape: "cup" }, add: { headRoll: 0.13, headBow: 0.05, chestBow: -0.03, shrug: up } };
    }
    case "hips":
      return { right: { at: [0.215, 1.035, 0.005], out: 1.5, twist: -0.35, flex: 0.75, shape: "loose" }, left: { at: [0.22, 1.02, -0.01], out: 1.4, twist: -0.3, flex: 0.65, shape: "loose" }, add: { chestBow: -0.05, spineBow: -0.03 } };
    case "crossed":
      return { right: { at: [-0.085, 1.15, 0.205], out: 0.45, flex: 0.15, shape: "loose" }, left: { at: [-0.06, 1.1, 0.165], out: 0.45, flex: 0.1, shape: "fist" }, add: { chestBow: -0.03, headBow: -0.04, spineBow: -0.03 } };
    case "chin":
      return { right: { at: [0.05, 1.335, 0.19], out: 0.15, twist: 0.35, flex: 0.35, shape: "grip" }, left: { at: [-0.05, 1.08, 0.18], out: 0.3, shape: "loose" }, add: { headBow: 0.1, headRoll: 0.06 } };
    case "wave": {
      // From the elbow, with a hand that comes after.
      const s = sin(u * 8.2) * ramp(0.1, 0.5, u);
      return { right: { at: [0.33 + 0.06 * s, 1.56 + 0.012 * cos(u * 8.2), 0.17], out: 0.6, twist: -0.75, dev: 0.16 * sin(u * 8.2 - 0.9), shape: "open" }, add: { chestRoll: 0.05, headRoll: -0.04 } };
    }
    case "beckon": {
      const s = sin(u * 6.4);
      return { right: { at: [0.23, 1.23 + 0.045 * s, 0.33 - 0.06 * s], out: 0.4, twist: 0.75, flex: 0.1 + 0.45 * sin(u * 6.4 - 0.7), shape: s > 0.2 ? "grip" : "cup" }, add: { spineBow: 0.05, headBow: -0.02 + 0.04 * s } };
    }
    case "cheer": {
      const pump = sin(u * 7.2);
      return { right: { at: [0.25, 1.72 + 0.06 * pump, 0.12], out: 0.7, twist: -0.3, shape: "fist" }, left: { at: [0.3, 1.58 + 0.05 * sin(u * 7.2 + 0.9), 0.13], out: 0.8, twist: -0.2, shape: "fist" }, add: { py: -0.02 + 0.02 * pump, spineBow: -0.05, headBow: -0.08, shrug: 0.3 } };
    }
    case "clap": {
      const s = sin(u * 13.5);
      return { right: { at: [0.075 + 0.045 * s, 1.17, 0.25], out: 0.4, twist: 0.12, dev: 0.12, flex: -0.1 * s, shape: "flat" }, left: { at: [0.06 + 0.02 * s, 1.14, 0.26], out: 0.35, twist: 0.4, dev: 0.1, shape: "cup" }, add: { chestBow: 0.02, headBow: 0.02 + 0.02 * sin(u * 3.7) } };
    }
    case "brow": {
      const s = ramp(0.35, 1.05, u);
      return { right: { at: [0.03 + 0.13 * s, 1.5, 0.19 - 0.03 * s], out: 0.6, twist: -0.4, flex: 0.35 - 0.2 * s, shape: "loose" }, add: { headBow: 0.14, headYaw: 0.1 - 0.2 * s } };
    }
    case "heart":
      return { right: { at: [0.045, 1.225, 0.165], out: 0.3, twist: -0.1, flex: 0.18, shape: "flat" }, add: { headBow: 0.08, chestBow: 0.03 } };
    case "phone":
      return { right: { at: [0.1, 1.15, 0.27], out: 0.12, twist: 0.65, flex: 0.15, shape: "grip" }, add: { headBow: 0.3 } };
    case "camera":
      return { right: { at: [0.085, 1.45, 0.215], out: 0.35, twist: 0.1, flex: 0.2, shape: "grip" }, left: { at: [0.06, 1.4, 0.24], out: 0.25, twist: 0.8, flex: -0.2, shape: "cup" }, add: { headBow: 0.05, spineBow: 0.03 } };
    case "carry":
      return { right: { at: [0.165, 1.06, 0.29], out: 0.12, twist: 0.45, flex: 0.1, shape: "grip" }, left: { at: [0.165, 1.05, 0.29], out: 0.12, twist: 0.45, flex: 0.1, shape: "grip" }, add: { spineBow: -0.05 } };
    case "raise":
      return { right: { at: [0.17, 1.845, 0.05], out: 0.5, twist: -0.7, flex: -0.05, shape: "flat" }, add: { chestRoll: 0.07, headBow: -0.03, py: 0.012, shrug: 0.2 } };
    case "flag": {
      // Up on the toes for a breath, then all of it comes down with the arm.
      const down = ramp(0, 0.24, u);
      return { right: { at: [0.16 + 0.06 * down, 1.86 - 1.0 * down, 0.03 + 0.3 * sin(PI * min(1, down))], out: 0.4, twist: -0.7, shape: "flat" }, left: { at: [0.3, 0.95, -0.08], out: 0.5, shape: "loose" }, add: { bow: 0.2 * down, spineBow: 0.26 * down, chestYaw: 0.16 * down, headBow: -0.28 * down, py: -0.07 * down, chestRoll: 0.07 * (1 - down) } };
    }
    case "laugh": {
      const s = max(0, 1 - u * 0.4);
      const shake = sin(u * 17) * 0.022 * s;
      return { left: { at: [0.0, 1.09, 0.175], out: 0.4, flex: 0.15, shape: "flat" }, add: { headBow: -0.17 * s + shake, chestBow: -0.05 * s + shake * 1.6, spineBow: 0.03 + shake, headRoll: 0.05, shrug: 0.25 * s + shake * 4 } };
    }
    case "guide": {
      // One hand after the other: come on, a little more.
      const one = 0.5 - 0.5 * cos(u * 4.2);
      const two = 0.5 - 0.5 * cos(u * 4.2 - 0.5);
      return { right: { at: [0.2, 1.24 + 0.09 * one, 0.39 - 0.15 * one], out: 0.45, twist: 0.45, flex: 0.65 * sin(u * 4.2 - 0.6), shape: "flat" }, left: { at: [0.22, 1.21 + 0.09 * two, 0.38 - 0.15 * two], out: 0.4, twist: 0.45, flex: 0.65 * sin(u * 4.2 - 1.1), shape: "flat" }, add: { spineBow: 0.03 * (1 - one) } };
    }
    case "nod":
      return { add: { headBow: 0.11 * sin(u * 7.4) * exp(-u * 0.9) } };
    case "no":
      return { add: { headYaw: 0.24 * sin(u * 7.8) * exp(-u * 0.75) } };
    case "bow":
      return { add: { bow: 0.12, spineBow: 0.12, headBow: 0.12 } };
    case "lean":
      return { add: { bow: 0.09, spineBow: 0.12, headBow: -0.12, pz: 0.02 } };
    case "palms": {
      // Looks at the insides of two old hands, which are not quite still.
      const up = ramp(0, 0.5, u);
      const shake = 0.004 * sin(u * 23) * up;
      return { right: { at: [0.13, 1.13 + shake, 0.27], twist: 1.02, flex: -0.22, out: 0.22, shape: "open" }, left: { at: [0.125, 1.105 - shake, 0.28], twist: 0.98, flex: -0.18, out: 0.2, shape: "cup" }, add: { headBow: 0.12, chestBow: 0.04, shrug: 0.12 } };
    }
    case "hold":
      // Something in the right hand, in front of the belly, while the other one is free.
      return { right: { at: [0.175, 1.09, 0.265], out: 0.2, twist: 0.35, flex: 0.1, shape: "grip" }, add: { chestYaw: 0.04 } };
    case "call":
      // A telephone at the ear, the elbow close to the ribs.
      return { right: { at: [0.128, 1.455, 0.045], out: 0.12, twist: -0.25, flex: 0.3, shape: "grip" }, add: { headRoll: -0.07, headBow: 0.03 } };
    case "one":
      return { right: { at: [0.235, 1.5, 0.2], out: 0.4, twist: -0.6, flex: -0.05, shape: "point" }, add: { headBow: -0.03, chestRoll: 0.03 } };
    case "rub": {
      const s = sin(u * 7.6) * (0.75 + 0.25 * sin(u * 1.9));
      return { right: { at: [0.042, 1.1 + 0.022 * s, 0.25 + 0.022 * s], out: 0.38, twist: 0.2, dev: 0.12, shape: "flat" }, left: { at: [0.042, 1.09 - 0.02 * s, 0.25 - 0.02 * s], out: 0.34, twist: 0.35, dev: 0.12, shape: "cup" }, add: { headBow: 0.05, spineBow: 0.03 } };
    }
    case "palm":
    case "explain":
    case "heave":
    case "touch":
    case "roll":
    case "point":
      return {};
  }
}

/** Where somebody goes, how fast they are, and which way that turns them. */
function travel(actor: Actor, cue: Cue, dt: number): boolean {
  const { at, role } = actor;
  const walk = latest(role.walks, cue.time);
  const [tx, tz] = walk?.to ?? role.start;
  if (walk?.snap !== undefined && actor.snapped !== walk.t) {
    // Somewhere else after a cut: the body starts afresh there.
    actor.snapped = walk.t;
    Object.assign(at, { x: tx, z: tz, vx: 0, vz: 0, facing: walk.snap });
    actor.body.own.fresh = true;
  }
  const [dx, dz] = [tx - at.x, tz - at.z];
  const far = hypot(dx, dz);
  const pace = walk?.pace ?? 1.35;
  const speed = hypot(at.vx, at.vz);
  const wants = far > 0.05 + speed * 0.02;
  // Off with a push, and slower well before the spot.
  const goal = wants ? min(pace, sqrt(2 * 1.7 * far)) : 0;
  const next = speed + clamp(goal - speed, -5 * dt, 2.6 * dt);
  if (far > 1e-4 && wants) {
    // The way there bends, it does not kink.
    const now = speed > 0.15 ? atan2(at.vx, at.vz) : atan2(dx, dz);
    const turn = clamp(wrap(atan2(dx, dz) - now), -4.5 * dt, 4.5 * dt);
    const way = far < 0.5 ? atan2(dx, dz) : now + turn;
    [at.vx, at.vz] = [sin(way) * next, cos(way) * next];
  } else {
    const keep = speed > 1e-5 ? next / speed : 0;
    at.vx *= keep;
    at.vz *= keep;
  }
  at.x += at.vx * dt;
  at.z += at.vz * dt;
  if (wants && walk?.facing !== undefined) at.facing = walk.facing;
  else if (wants && next > 0.25) at.facing = atan2(-at.vx, -at.vz);
  else {
    const face = latest(role.faces, cue.time);
    if (face) {
      if (typeof face.to === "number") at.facing = face.to;
      else {
        const there = cue.find(face.to);
        if (there && hypot(there.x - at.x, there.z - at.z) > 0.2) at.facing = atan2(-(there.x - at.x), -(there.z - at.z));
      }
    } else if (!walk) at.facing = role.start[2];
    else if (walk.snap !== undefined) at.facing = walk.snap;
  }
  return wants && next > 0.1;
}

const eyes = new Vector3();
const pose: HeadPose = { yaw: 0, bow: 0, roll: 0, out: 0 };
/** From where a neck begins to bend up to the joint of the head. */
const NECK = 0.085;
const [v1, v2, v3, v4, v5, v6] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [q1, q2, q3] = [new Quaternion(), new Quaternion(), new Quaternion()];
const [X, Y, Z] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
const basis = new Matrix4();
/** Turned, then bowed, then tipped, as in body.ts. */
const bent = (out: Quaternion, bow: number, yaw: number, roll: number) => out.setFromAxisAngle(Y, yaw).multiply(q3.setFromAxisAngle(X, -bow)).multiply(q3.setFromAxisAngle(Z, roll));
/** A bone that hangs down at rest, pointing along `along`, with its joint across `right`. */
function aim(out: Quaternion, along: Vector3, right: Vector3) {
  const y = v5.copy(along).multiplyScalar(-1);
  const z = v6.crossVectors(right, y).normalize();
  return out.setFromRotationMatrix(basis.makeBasis(v4.crossVectors(y, z), y, z));
}

/** Where the eyes are in the scene. */
export function eyesOf(actor: Actor, out = new Vector3()): Vector3 {
  const { x, y, z, yaw } = actor.body.root;
  out.set(0, 0.14, -0.08).applyQuaternion(actor.turns[B.head]!).add(actor.places[B.head]!);
  const [lx, lz] = [out.x, out.z];
  return out.set(x + cos(yaw) * lx + sin(yaw) * lz, out.y + y, z - sin(yaw) * lx + cos(yaw) * lz);
}
/** From somebody's own metres to the scene. */
function fromOwn(actor: Actor, p: Vector3, out: Vector3) {
  const { x, y, z, yaw } = actor.body.root;
  return out.set(x + cos(yaw) * p.x + sin(yaw) * p.z, y + p.y, z - sin(yaw) * p.x + cos(yaw) * p.z);
}
/** From the scene to somebody's own metres. */
function toOwn(actor: Actor, p: Vector3, out: Vector3) {
  const { x, y, z, yaw } = actor.body.root;
  const [dx, dz] = [p.x - x, p.z - z];
  return out.set(cos(yaw) * dx - sin(yaw) * dz, p.y - y, sin(yaw) * dx + cos(yaw) * dz);
}

/** The bar on the front of the shutter: along x, above its edge, and out from the wall. */
/** These carry a bag, and the arm it hangs on is one piece with it. */
const LADEN = new Set(["sari", "wati", "dito"]);
const BAR = { from: 0, to: 1.12, up: 0.29, z: -0.062 };

/**
 * Lays a palm on `touch`: `along` is where the fingers point and `faces` what the palm looks at, all of the
 * scene. Gives the place of the wrist, and remembers how the hand has to be turned.
 */
function layPalm(actor: Actor, i: 0 | 1, touch: Vector3, along: Vector3, faces: Vector3): Vector3 {
  faces.normalize();
  along.addScaledVector(faces, -along.dot(faces)).normalize();
  const wrist = touch.clone().addScaledVector(along, -0.088).addScaledVector(faces, -0.017);
  // At rest fingers hang down, and the palms look at each other.
  const side = i ? -1 : 1;
  const [y, x] = [v5.copy(along).multiplyScalar(-1), v6.copy(faces).multiplyScalar(-side)];
  const own = q1.setFromAxisAngle(Y, -actor.body.root.yaw);
  const turn = q2.setFromRotationMatrix(basis.makeBasis(x, y, v4.crossVectors(x, y)));
  (actor.palm[i] ??= new Quaternion()).copy(own.multiply(turn));
  actor.palmed[i] = true;
  return wrist;
}

/** One step: legs first, then what the upper body wants, then springs, then bones. */
export function stepActor(actor: Actor, cue: Cue, dt: number) {
  const { at, body, motion, role, springs, beat, seed, weight, manner } = actor;
  actor.clock += dt;
  const t = actor.clock;
  const wants = travel(actor, cue, dt);
  const speed = hypot(at.vx, at.vz);
  stepMotion(motion, { speed, wants, lift: 0, rise: 0, pivot: false, boarding: null, seated: false }, dt);
  stepBody(body, { x: at.x, z: at.z, vx: at.vx, vz: at.vz, lift: 0, rise: 0, facing: at.facing, state: motion.state, since: motion.since, wants, tall: 1, broad: 1 }, cue.ground ?? LEVEL, dt);
  actor.moving += ((wants ? 1 : 0) - actor.moving) * (1 - exp(-dt * 6));
  const still = 1 - actor.moving;

  // ---- What they want to do ----
  const goal = Object.assign(actor.goal, empty());
  const talks = cue.talker === role.id;
  if (talks && cue.mood) actor.mood = cue.mood;
  const mood = MOODS[actor.mood];
  const into = follow(actor.moved, talks ? 1 : 0, 0.55, dt);
  const size = manner.size * (1 + (mood.size - 1) * into);
  actor.talkedFor = talks ? actor.talkedFor + dt : 0;
  // Lips close faster than a jaw falls. In a good mood the corners stay up a little.
  const lips = (talks && cue.lips) || SHUT;
  actor.lips.open += (lips.open - actor.lips.open) * (1 - exp(-dt * (lips.open < actor.lips.open ? 30 : 22)));
  actor.lips.wide += (clamp(lips.wide + mood.smile * (talks ? 0.6 : 1), -1, 1) - actor.lips.wide) * (1 - exp(-dt * (talks ? 18 : 5)));
  if (talks && cue.stress > 0.3) {
    beat.head = max(beat.head, cue.stress);
    const side = actor.speech.lead ? "left" : "right";
    beat[side] = max(beat[side], cue.stress);
  }
  beat.head *= exp(-dt * 5.5);
  beat.right *= exp(-dt * 2.8);
  beat.left *= exp(-dt * 2.8);

  // The weight goes from one leg to the other, and the shoulders level it out.
  if (t > weight.until) {
    weight.side *= -1;
    weight.until = t + 2.6 + (sin(t * 7.1 + seed * 3) * 0.5 + 0.5) * 3.2;
  }
  const lean = weight.side * (0.72 + 0.28 * drift(t, seed)) * still * manner.sway;
  goal.px += lean * 0.042;
  goal.py -= abs(lean) * 0.008;
  goal.roll += lean * 0.045;
  goal.spineRoll -= lean * 0.05;
  goal.chestRoll -= lean * 0.022;
  goal.headRoll += lean * 0.014 + drift(t, seed + 2) * 0.02;
  goal.yaw += lean * 0.05 + drift(t * 0.7, seed + 7) * 0.02;
  // Breath, a little deeper while talking.
  const breath = sin(t * (talks ? 2.1 : 1.55) + seed) * (0.6 + 0.4 * manner.bounce);
  goal.chestBow -= breath * (talks ? 0.02 : 0.013);
  goal.headBow += breath * 0.007;

  // Who they are, and how they mean it.
  goal.spineBow += manner.stoop * 0.6;
  goal.chestBow += manner.stoop * 0.7 - mood.open * into;
  goal.headBow += manner.chin - manner.stoop * 1.1 + (mood.chin + mood.open * 0.6) * into;
  goal.headRoll += manner.tilt + mood.tilt * into * (manner.tilt < 0 ? -1 : 1);
  goal.bow += mood.near * into * still;

  // Words move the head (head.ts), and pull the chest along.
  goal.chestBow += beat.head * 0.035 * size + (talks ? 0.03 : 0);
  goal.spineYaw += (beat.right - beat.left) * 0.05 * size;
  goal.chestYaw += (beat.right - beat.left) * 0.09 * size;
  goal.py -= beat.head * 0.012 * manner.bounce * still;

  // ---- Hands ----
  actor.hold[0] = actor.hold[1] = null;
  actor.palmed[0] = actor.palmed[1] = false;
  actor.grip[0] = actor.grip[1] = "grip";
  const wish: [HandGoal | null, HandGoal | null] = [null, null];
  const set = (i: 0 | 1, hold: Hold, key: string, much: number) => {
    if ((i && LADEN.has(role.who)) || (wish[i] && (wish[i].much ?? 1) >= much)) return;
    wish[i] = { ...hold, key, much };
  };
  /** How much too far away the furthest palm lies. */
  let far: number | null = null;
  const doing = (role.does ?? []).filter(({ t: from, end }) => cue.time >= from && cue.time < end);
  for (const { what, t: from, at: target, left, much = 1, pats } of doing) {
    const { right, left: other, add } = shape(what, cue.time - from);
    if (right) set(left ? 1 : 0, right, `${what}${from}`, much);
    if (other) set(left ? 0 : 1, other, `${what}${from}`, much);
    for (const k in add) goal[k as Channel] += add[k as Channel]! * much * (left && /Yaw|Roll|yaw|roll|px/.test(k) ? -1 : 1);
    if (what === "point" && target) {
      const there = cue.find(target);
      if (there) {
        const own = toOwn(actor, there, v1);
        const side = left ? -1 : 1;
        const from_ = v2.set(0.165 * side, 1.372, 0.018);
        own.sub(from_).normalize().multiplyScalar(0.47).add(from_);
        set(left ? 1 : 0, { at: [own.x * side, own.y, -own.z], out: 0.3, twist: -0.55, shape: "point" }, `point${from}`, much);
        goal.chestYaw += clamp(atan2(-own.x, -own.z), -0.5, 0.5) * 0.3;
      }
    }
    if (what === "touch" && target) {
      const there = cue.find(target);
      if (there) actor.hold[left ? 1 : 0] = there;
    }
    if (what === "palm" && target && typeof target !== "string" && cue.skin) {
      const { skin } = cue;
      const i = left ? 1 : 0;
      const [x, , z] = target;
      const steep = (dx: number, dz: number) => (skin(x + dx, z + dz) - skin(x - dx, z - dz)) / 0.12;
      const out_ = new Vector3(-steep(0.06, 0), 1, -steep(0, 0.06)).normalize();
      // It goes up slowly and comes down fast.
      const lift = max(0, ...(pats ?? []).map((down) => ramp(down - 0.42, down - 0.16, cue.time) * (1 - ramp(down - 0.14, down, cue.time))));
      const touch = new Vector3(x, skin(x, z), z);
      const clear = (p: Vector3) => (p.y - skin(p.x, p.z)) * out_.y;
      // Bodywork is round: the palm rests on the highest part under it.
      const along = v2.set(-sin(at.facing), 0, -cos(at.facing));
      along.add(v3.set(-along.z, 0, along.x).multiplyScalar(left ? 0.22 : -0.22)).normalize();
      let least = Infinity;
      for (const [far, side] of [[-0.06, 0], [-0.03, 0.03], [-0.03, -0.03], [0.02, 0.03], [0.02, -0.03]] as const)
        least = min(least, clear(v1.copy(touch).addScaledVector(along, far).add(v4.set(-along.z, 0, along.x).multiplyScalar(side)).addScaledVector(out_, -((along.dot(out_)) * far))));
      touch.addScaledVector(out_, max(0, -least) + 0.003 + lift * 0.075);
      const p = layPalm(actor, i, touch, along.addScaledVector(out_, -0.25 * lift), v3.copy(out_).negate());
      actor.hold[i] = p;
      actor.grip[i] = "flat";
      actor.cloth[i] = { clear: (q) => clear(fromOwn(actor, q, new Vector3())), much: 1 - lift };
      const own = toOwn(actor, p, v1);
      set(i, { at: [own.x * (i ? -1 : 1), own.y, -own.z], twist: -0.8, out: 0.35, shape: "flat" }, `palm${from}`, 1);
      far = max(far ?? 0, own.distanceTo(actor.places[i ? B.upperArmL : B.upperArmR]!) - (lift > 0 ? 0.52 : 0.45));
    }
    if (what === "roll" && target) {
      const there = cue.find(target);
      if (there && cue.roll) {
        const { reach, thick } = cue.roll;
        const go = [graspAt(reach, 0), graspAt(reach, 1)] as const;
        for (const i of [0, 1] as const) {
          const { round, off, holds } = go[i];
          const r = thick + off;
          // The palm lies on the cloth, fingers across the roll; in the air it droops from the wrist.
          const droop = 0.35 * (1 - holds);
          const out_ = v1.set(0, cos(round) * 0.86, sin(round) * 1.08);
          const touch = new Vector3(there.x + (i ? 0.2 : 0.03) - 0.05 * (1 - holds), there.y + out_.y * r, there.z + out_.z * r);
          // Every fold counts: the palm goes up and down with what is under it, and is pressed into it a little.
          const clear = cue.roll.clear;
          if (clear) {
            let least = Infinity;
            for (const [back, side] of [[-0.05, 0], [-0.015, 0.03], [-0.015, -0.03], [0.03, 0.025], [0.03, -0.025]] as const) {
              const a = round + back / max(0.1, r);
              least = min(least, clear(v2.set(touch.x + side + back * 0.4, there.y + cos(a) * 0.86 * r, there.z + sin(a) * 1.08 * r)));
            }
            touch.addScaledVector(out_, follow(actor.press[i], clamp(off - least - 0.003, -0.05, 0.05), 0.07, dt));
            actor.cloth[i] = { clear: (p) => clear(fromOwn(actor, p, new Vector3())), much: ramp(0.35, 0.9, holds) };
          }
          const p = layPalm(actor, i, touch, v2.set(0.42 + 0.12 * i, -sin(round + droop), cos(round + droop)), v3.set(0, -cos(round + droop), -sin(round + droop)));
          actor.hold[i] = p;
          const own = toOwn(actor, p, v1);
          // It pushes with the heel of the palm first, and folds over the top at the end.
          set(i, { at: [own.x * (i ? -1 : 1), own.y, -own.z], twist: -0.82 + 0.1 * round, out: 0.42 - 0.12 * round, flex: -0.12 + 0.42 * round - 0.28 * (1 - holds), dev: 0.08 * round, shape: holds > 0.55 ? (round > 0.25 ? "grip" : "cup") : "loose" }, `roll${from}`, 1);
          actor.grip[i] = holds > 0.55 ? (round > 0.25 ? "grip" : "cup") : "loose";
        }
        // Whoever cannot get there bends over further, before the arm is straight.
        const short = follow(actor.reaches, clamp(max(...([0, 1] as const).map((i) => (actor.hold[i] ? toOwn(actor, actor.hold[i]!, v1).distanceTo(actor.places[i ? B.upperArmL : B.upperArmR]!) : 0))) - 0.44, 0, 0.15), 0.25, dt);
        goal.bow += short * 1.3;
        goal.spineBow += short * 1.3;
        goal.pz -= short * 0.5;
        // The hand that goes forward takes its shoulder along; the back leans in behind both.
        const apart = go[0].round - go[1].round;
        const weight = go[0].holds + go[1].holds - 1;
        goal.bow += 0.06 + 0.03 * weight;
        goal.spineBow += 0.09 + 0.05 * weight;
        goal.chestBow += 0.05;
        goal.chestYaw += 0.13 * apart;
        goal.spineYaw += 0.07 * apart;
        goal.chestRoll += 0.05 * (go[1].off - go[0].off) * 12;
        goal.spineRoll += 0.03 * apart;
        goal.headYaw -= 0.12 * apart;
        goal.headBow += 0.06 + 0.04 * weight;
        goal.py -= 0.03 + 0.018 * weight;
        goal.pz -= 0.02 * weight;
        goal.shrug += 0.08;
      }
    }
    if (what === "heave" && target) {
      const there = cue.find(target);
      if (there) {
        // Both hands under the edge in front of oneself, and the legs do the work.
        const { x } = body.root;
        const pull = cue.strain;
        const high = ramp(1.0, 1.55, there.y);
        // Past the reach of the arms the edge leaves the hands, without a jolt.
        const edge = there.y < 1.74 ? there.y : 1.74 + 0.12 * (1 - exp(-(there.y - 1.74) / 0.12));
        // Fingers hook under it from below at first, lie flat at the chest, and point up a little overhead.
        const flat = -0.34 + 0.34 * ramp(0.55, 1.25, there.y) + 0.12 * ramp(1.25, 1.75, there.y);
        for (const i of [0, 1] as const) {
          const side = i ? -1 : 1;
          const at = x + side * (0.2 + 0.05 * high);
          // At the start who can reach the bar on the front takes it with that hand, and the edge with the other.
          // Once it is at the chest and stands still, both take a new hold under the edge, one after the other.
          const bar = at > BAR.from && at < BAR.to;
          if (there.y > 0.8 && pull < 0.55) actor.regrip[i] += dt;
          const p = clamp((actor.regrip[i] - (bar ? 0 : 0.17)) / 0.52, 0, 1);
          const w = p * p * p * (10 - 15 * p + 6 * p * p);
          const away = 16 * p * p * (1 - p) * (1 - p);
          const under = new Vector3(at, edge - 0.012, there.z - 0.034);
          const first = bar ? new Vector3(at, there.y + BAR.up + 0.004, BAR.z + 0.03) : under.clone();
          const touch = first.lerp(under, w).add(v1.set(side * 0.02 * away, -0.085 * away, 0.085 * away));
          const tilt = (bar ? -0.8 : flat) * (1 - w) + flat * w - 0.3 * away;
          const wrist = layPalm(actor, i, touch, v2.set(-side * 0.12, sin(tilt), -cos(tilt)), v3.set(0, cos(tilt), sin(tilt)));
          actor.hold[i] = wrist;
          actor.grip[i] = p > 0 && p < 0.97 ? "flat" : bar && p < 0.5 ? "bar" : high > 0.6 ? "open" : "hook";
          const own = toOwn(actor, wrist, v1);
          set(i, { at: [own.x * side, own.y, -own.z], twist: 0.86, out: 0.2 + 0.25 * high, shape: actor.grip[i] }, `heave${from}`, 1);
        }
        const low = 1 - ramp(0.75, 1.45, there.y);
        goal.py -= 0.02 + 0.15 * low + 0.075 * (1 - pull) * (1 - 0.35 * low);
        goal.bow += 0.05 + 0.22 * low + 0.08 * (1 - pull);
        goal.spineBow += 0.17 * low - 0.09 * pull * (1 - low);
        goal.chestBow += 0.05 * low - 0.07 * high;
        goal.headBow -= 0.14 * low + 0.22 * high;
        goal.pz += 0.03 * low - 0.03 * pull;
        goal.shrug += 0.25 * pull + 0.25 * high;
        goal.spineRoll += 0.02 * sin(t * 2.1 + seed);
        goal.px *= 0.3;
        goal.roll *= 0.3;
      }
    }
  }
  if (far !== null) {
    // Leans on it, and as far over as it takes to bend the arms a little.
    actor.over = clamp(actor.over + clamp(far, -0.1, 0.1) * dt * 4, 0, 0.6);
    const { over } = actor;
    goal.bow += 0.06 + over;
    goal.spineBow += 0.08 + over * 0.6;
    goal.chestBow += over * 0.2;
    goal.headBow -= over * 0.7;
    goal.pz -= over * 0.12;
  } else actor.over *= exp(-dt * 4);
  // Nobody talks with dead arms: hands go with the words by themselves.
  const words = stepSpeech(actor.speech, { talks: talks && still > 0.4, mood: actor.mood, stress: cue.stress, ahead: talks ? (cue.ahead ?? null) : null, size, quick: manner.quick, lift: manner.lift }, dt);
  if (t > actor.ease.until && actor.speech.phase === "rest") {
    actor.ease.turn++;
    actor.ease.now = manner.ease[actor.ease.turn % manner.ease.length]!;
    actor.ease.until = t + 6 + 5 * (0.5 + 0.5 * sin(t * 3.3 + seed * 7));
  }
  const rests = still > 0.75 ? easeOf(actor.ease.now) : [null, null];
  // Two hands that hold each other let go together.
  const apart = actor.ease.now === "clasp" || actor.ease.now === "behind" ? wish[0] || wish[1] || words.hands[0] || words.hands[1] : null;
  for (const i of [0, 1] as const) {
    const to = i && LADEN.has(role.who) ? HANG : wish[i] ?? words.hands[i] ?? (apart ? null : rests[i]) ?? HANG;
    stepHand(actor.hands[i], to, manner.quick, wish[i] ? (talks ? cue.stress * 0.35 : 0) : words.beat[i], t + seed * 3, dt);
  }
  // The shoulders go where the hands do.
  const [reach, other] = actor.hands.map(({ now }) => now[7]! * (now[2]! + now[0]! * 0.4)) as [number, number];
  goal.chestYaw += (reach - other) * 0.32;
  goal.spineYaw += (reach - other) * 0.14;
  goal.chestRoll += actor.hands.reduce((sum, { now }, i) => sum + now[7]! * max(0, now[1]! - 1.15) * (i ? -0.12 : 0.12), 0);

  // ---- Eyes: whoever talks, after a moment ----
  if (actor.heard.who !== cue.talker) Object.assign(actor.heard, { who: cue.talker, since: 0 });
  actor.heard.since += dt;
  const look = latest(role.looks, cue.time);
  let gaze: Vector3 | null = null;
  if (look) gaze = look.at ? cue.find(look.at) : null;
  else if (cue.talker && !talks && actor.heard.since > 0.22 + (seed % 1) * 0.25) gaze = cue.find(cue.talker);
  // Without anything to look at, straight on, along with the feet.
  let [side, down] = [0, 0];
  if (gaze) {
    eyesOf(actor, eyes);
    const [dx, dy, dz] = [gaze.x - eyes.x, gaze.y - eyes.y, gaze.z - eyes.z];
    side = clamp(wrap(atan2(-dx, -dz) - body.root.yaw), -1.35, 1.35);
    down = clamp(-atan2(dy, hypot(dx, dz)), -0.6, actor.hold[0] || actor.hold[1] ? 0.4 : 0.65) * 0.9;
    goal.chestYaw += side * 0.22;
    goal.spineYaw += side * 0.13;
  }
  stepHead(actor.head, {
    yaw: body.root.yaw + side, bow: down, talks, talkedFor: actor.talkedFor, hears: Boolean(cue.talker) && !talks, stress: cue.stress, ahead: talks ? (cue.ahead ?? null) : null,
    size: 0.55 + 0.45 * size, quick: manner.quick, nod: mood.nod, busy: Boolean(actor.hold[0] || actor.hold[1]),
  }, dt, pose);

  for (const k of CH) follow(springs[k], goal[k], LATE[k] / manner.quick, dt);
  const s = (k: Channel) => springs[k].at;

  // ---- Bones: everything above the feet hangs together anew ----
  const { places, turns } = actor;
  const [from, was] = [body.places, body.turns];
  turns[B.hips]!.copy(was[B.hips]!).multiply(bent(q1, s("bow"), s("yaw"), s("roll")));
  places[B.hips]!.copy(from[B.hips]!);
  places[B.hips]!.x += s("px");
  places[B.hips]!.y += s("py");
  places[B.hips]!.z += s("pz");
  // As low as the legs need it.
  for (const [thigh, foot] of [[B.thighR, B.footR], [B.thighL, B.footL]] as const) {
    const hip = v1.set(REST[thigh]![0], REST[thigh]![1] - REST[0]![1], 0).applyQuaternion(turns[B.hips]!).add(places[B.hips]!);
    const ankle = from[foot]!;
    const flat = hypot(hip.x - ankle.x, hip.z - ankle.z);
    const most = ankle.y + sqrt(max(0.01, 0.826 * 0.826 - flat * flat));
    if (hip.y > most) places[B.hips]!.y -= hip.y - most;
  }
  const hang = (bone: number, parent: number, bow: number, yaw: number, roll: number) => {
    const [a, b] = [REST[bone]!, REST[parent]!];
    places[bone]!.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]).applyQuaternion(turns[parent]!).add(places[parent]!);
    turns[bone]!.copy(turns[parent]!).multiply(q2.copy(was[parent]!).invert().multiply(was[bone]!));
    if (bow || yaw || roll) turns[bone]!.multiply(bent(q1, bow, yaw, roll));
  };
  hang(B.spine, B.hips, s("spineBow"), s("spineYaw"), s("spineRoll"));
  hang(B.chest, B.spine, s("chestBow"), s("chestYaw"), s("chestRoll"));
  // The head keeps its own way, whatever the chest does under it, as far as a neck goes.
  const ahead = v1.set(0, 0, -1).applyQuaternion(turns[B.chest]!);
  const [chestYaw, chestBow] = [atan2(-ahead.x, -ahead.z), -Math.asin(clamp(ahead.y, -1, 1))];
  const chestRoll = Math.asin(clamp(v1.set(1, 0, 0).applyQuaternion(turns[B.chest]!).y, -1, 1));
  const yaw = s("headYaw") + soft(wrap(pose.yaw - body.root.yaw - chestYaw), 1.15);
  const bow = s("headBow") + soft(pose.bow - chestBow * 0.75, 0.7);
  const roll = s("headRoll") + pose.roll - clamp(chestRoll * 0.7, -0.2, 0.2);
  hang(B.head, B.chest, bow, yaw, roll);
  // A neck bends all the way up, not only at its top.
  places[B.head]!.add(v1.set(0, NECK, 0).applyQuaternion(bent(q1, bow * 0.5, yaw * 0.5, roll * 0.5)).add(v2.set(0, -NECK, -pose.out)).applyQuaternion(turns[B.chest]!));
  for (const i of [0, 1] as const) {
    const [upper, fore, side] = i ? ([B.upperArmL, B.foreArmL, -1] as const) : ([B.upperArmR, B.foreArmR, 1] as const);
    const hand = actor.hands[i];
    const [hx, hy, hz, twist, out, , , has] = hand.now as unknown as [number, number, number, number, number, number, number, number];
    hang(upper, B.chest, 0, 0, 0);
    // A shoulder comes up with a shrug, and with an arm that reaches high.
    places[upper]!.y += 0.03 * s("shrug") + 0.03 * has * ramp(1.15, 1.75, hy);
    // It also goes along forward, and in when the arm crosses the body.
    places[upper]!.add(v1.set(-side * 0.02 * has * ramp(0.15, -0.1, hx), 0, -0.032 * has * ramp(0.12, 0.42, hz)).applyQuaternion(turns[B.chest]!));
    hang(fore, upper, 0, 0, 0);
    const wish = v1.set(hx * side, hy, -hz);
    // A hand on its way overhead swings out in front: straight up would lead through its own shoulder.
    const [aside, over] = [wish.x - 0.165 * side, wish.y - 1.372];
    const swing = Math.sqrt(max(0, 0.36 * 0.36 - aside * aside - over * over));
    wish.z -= max(0, swing + wish.z) * ramp(0.7, 2, abs(hand.soft[1]!.speed)) * ramp(1.2, 1.4, hy);
    // Hands belong to the chest: they go where it goes.
    const rest = REST[B.chest]!;
    wish.set(wish.x - rest[0], wish.y - rest[1], wish.z - rest[2]).applyQuaternion(turns[B.chest]!).add(places[B.chest]!);
    let much = has;
    const hold = actor.hold[i];
    if (hold) actor.heldAt[i].copy(hold);
    follow(actor.held[i], hold ? 1 : 0, 0.3, dt);
    const held = clamp(actor.held[i].at, 0, 1);
    if (held > 0.002) {
      wish.lerp(toOwn(actor, actor.heldAt[i], v2), much > 0.01 ? held : 1);
      much = max(much, held);
    }
    if (held > 0.5) hand.goal = { ...hand.goal, shape: actor.grip[i] };
    if (much > 0.002) arm(actor, i, wish, much, out);
    let turned = -twist * side * (PI / 2) * much;
    // A palm that lies on something says how the forearm has to turn, and the wrist does the rest.
    follow(actor.flat[i], actor.palmed[i] ? 1 : 0, 0.22, dt);
    const palm = actor.palm[i];
    if (!palm || actor.flat[i].at < 0.01) actor.twist[i] = turned;
    const flat = palm ? clamp(actor.flat[i].at, 0, 1) : 0;
    if (palm && flat > 0.002) {
      const rel = q1.copy(turns[fore]!).invert().multiply(palm);
      const { axis } = ARMS[i]!;
      const angle = 2 * atan2(rel.x * axis.x + rel.y * axis.y + rel.z * axis.z, rel.w);
      // The short way round from how it was, or it would flip over at the far end.
      const goalTwist = clamp(actor.twist[i] + wrap(angle - actor.twist[i]), -2.6, 2.6);
      actor.twist[i] += (goalTwist - actor.twist[i]) * (1 - exp(-dt * 16));
      turned += (actor.twist[i] - turned) * flat;
    }
    turns[fore]!.multiply(q1.setFromAxisAngle(ARMS[i]!.axis, turned * 0.5));
    // Muscles have a limit, and take a moment to get up to it.
    for (const [k, bone] of [[i * 2, upper], [i * 2 + 1, fore]] as const) {
      const last = actor.arms[k]!;
      const off = last.turn.angleTo(turns[bone]!);
      last.fast = min(off / dt, last.fast + 90 * dt, 10.5);
      if (t > dt * 1.5 && off > last.fast * dt) turns[bone]!.copy(q1.copy(last.turn).rotateTowards(turns[bone]!, last.fast * dt));
      last.turn.copy(turns[bone]!);
    }
    places[fore]!.set(REST[fore]![0] - REST[upper]![0], REST[fore]![1] - REST[upper]![1], REST[fore]![2] - REST[upper]![2]).applyQuaternion(turns[upper]!).add(places[upper]!);
    // What lies between two bones turns half as far as they do, and bulges out of a bend.
    const [shoulder, elbow, middle] = halvesOf(i);
    places[shoulder]!.copy(places[upper]!);
    turns[shoulder]!.copy(turns[B.chest]!).slerp(turns[upper]!, 0.5);
    const straight = q2.copy(turns[fore]!).multiply(q3.setFromAxisAngle(ARMS[i]!.axis, -turned * 0.5));
    const fold = turns[upper]!.angleTo(straight);
    turns[elbow]!.copy(turns[upper]!).slerp(straight, 0.5);
    places[elbow]!.copy(places[fore]!).add(v1.set(0, 0, 0.016 * sin(min(PI, fold) / 2)).applyQuaternion(turns[elbow]!));
    // A forearm twists little at the elbow and nearly all at the wrist, never in one place.
    turns[middle]!.copy(straight).multiply(q3.setFromAxisAngle(ARMS[i]!.axis, turned * 0.85));
    places[middle]!.copy(v1.copy(ARMS[i]!.wrist).multiplyScalar(0.5).applyQuaternion(turns[fore]!)).add(places[fore]!);
    turns[fore]!.copy(straight).multiply(q3.setFromAxisAngle(ARMS[i]!.axis, turned * 0.25));
    layHand(hand, i, v1.copy(ARMS[i]!.wrist).applyQuaternion(turns[fore]!).add(places[fore]!), turns[middle]!, turned * 0.15, places, turns, palm, flat, actor.cloth[i]);
    actor.cloth[i] = null;
  }
  legs(actor);
}

const ARMS = [0, 1].map((i) => {
  const [upper, fore, palm] = [REST[i ? B.upperArmL : B.upperArmR]!, REST[i ? B.foreArmL : B.foreArmR]!, [i ? -WRIST[0] : WRIST[0], WRIST[1], WRIST[2]] as const].map(([x, y, z]) => new Vector3(x, y, z)) as [Vector3, Vector3, Vector3];
  const [a, b] = [fore.clone().sub(upper), palm.clone().sub(fore)];
  const back = (along: Vector3) => aim(new Quaternion(), along.clone().normalize(), new Vector3(1, 0, 0)).invert();
  return { long: a.length(), short: b.length(), upperBack: back(a), foreBack: back(b), wrist: b, axis: b.clone().normalize().multiplyScalar(-1) };
});
const [a1, a2, a3, a4, a5, a6] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const [t1, t2] = [new Quaternion(), new Quaternion()];
/** Bends an arm so that its wrist gets to `goal`, as far as `much` says. */
function arm({ places, turns }: Actor, i: 0 | 1, goal: Vector3, much: number, out: number) {
  const [upper, fore] = i ? [B.upperArmL, B.foreArmL] : [B.upperArmR, B.foreArmR];
  const { long, short, upperBack, foreBack, wrist } = ARMS[i]!;
  const [shoulder, elbow] = [places[upper]!, places[fore]!];
  const now = a1.copy(wrist).applyQuaternion(turns[fore]!).add(elbow);
  // Half the way there is on a bow round the shoulder, not straight through the ribs.
  const to = a2.lerpVectors(now, goal, much).sub(shoulder);
  // An arm slows down before it is straight; it never hits its end.
  const [free, most] = [0.445, min(REACH, (long + short) * 0.985)];
  const wants = max(0.13, to.length() + 0.03 * sin(PI * much));
  const far = wants < free ? wants : free + (most - free) * (1 - exp(-(wants - free) / (most - free)));
  to.normalize();
  const side = i ? -1 : 1;
  // Elbows point down and back, and out as told; of a raised arm outward and in front.
  const up = ramp(-0.3, 0.8, to.y);
  const pole = a3.set(side * (0.25 + out + up * 0.7), -1 + up * 0.75, 0.34 - up * 0.9).applyQuaternion(turns[B.chest]!);
  const was = a4.copy(elbow).sub(shoulder).normalize();
  pole.normalize().lerp(was, (1 - much) * (1 - much));
  pole.addScaledVector(to, -pole.dot(to)).normalize();
  const along = (long * long - short * short + far * far) / (2 * far);
  const bend = a5.copy(shoulder).addScaledVector(to, along).addScaledVector(pole, sqrt(max(0, long * long - along * along)));
  const hand = a6.copy(shoulder).addScaledVector(to, far);
  const [one, two] = [a1.copy(bend).sub(shoulder).normalize(), a3.copy(hand).sub(bend).normalize()];
  const right = a4.crossVectors(one, two);
  if (right.lengthSq() < 1e-5) right.set(1, 0, 0).applyQuaternion(turns[B.chest]!);
  right.normalize();
  aim(t1, one, right).multiply(upperBack);
  aim(t2, two, right).multiply(foreBack);
  // Straight arms have no plane of their own, so ease from what they were.
  const w = ramp(0, 0.5, much);
  turns[upper]!.slerp(t1, w);
  elbow.set(REST[fore]![0] - REST[upper]![0], REST[fore]![1] - REST[upper]![1], REST[fore]![2] - REST[upper]![2]).applyQuaternion(turns[upper]!).add(shoulder);
  turns[fore]!.slerp(t2, w);
}

const [THIGH, SHIN] = [REST[B.thighR]![1] - REST[B.shinR]![1], REST[B.shinR]![1] - REST[B.footR]![1]];
/** The feet stay where body.ts put them; the knees give for the hips. */
function legs({ body, places, turns }: Actor) {
  for (const [thigh, shin, foot, toes] of [[B.thighR, B.shinR, B.footR, B.toesR], [B.thighL, B.shinL, B.footL, B.toesL]] as const) {
    for (const k of [foot, toes]) {
      places[k]!.copy(body.places[k]!);
      turns[k]!.copy(body.turns[k]!);
    }
    const hip = places[thigh]!.set(REST[thigh]![0], REST[thigh]![1] - REST[0]![1], 0).applyQuaternion(turns[B.hips]!).add(places[B.hips]!);
    const along = v1.copy(places[foot]!).sub(hip);
    const far = clamp(along.length(), 0.25, (THIGH + SHIN) * 0.998);
    along.normalize();
    const right = v2.set(1, 0, 0).applyQuaternion(body.turns[thigh]!);
    right.addScaledVector(along, -right.dot(along)).normalize();
    const angle = Math.acos(clamp((THIGH * THIGH + far * far - SHIN * SHIN) / (2 * THIGH * far), -1, 1));
    const upper = v3.copy(along).applyAxisAngle(right, angle);
    const knee = places[shin]!.copy(hip).addScaledVector(upper, THIGH);
    aim(turns[thigh]!, a1.copy(upper), right);
    aim(turns[shin]!, a2.copy(places[foot]!).sub(knee).normalize(), right);
  }
}

/** The wrist (0 right, 1 left) in the scene. */
export function wristOf(actor: Actor, i: 0 | 1, out: Vector3): Vector3 {
  const { x, y, z, yaw } = actor.body.root;
  const fore = i ? B.foreArmL : B.foreArmR;
  out.copy(ARMS[i]!.wrist).applyQuaternion(actor.turns[fore]!).add(actor.places[fore]!);
  const [lx, lz] = [out.x, out.z];
  return out.set(x + cos(yaw) * lx + sin(yaw) * lz, out.y + y, z - sin(yaw) * lx + cos(yaw) * lz);
}

/** Every joint and tip of the fingers of a hand in the scene, thumb first, three for each. */
export function fingersOf(actor: Actor, i: 0 | 1): Vector3[] {
  const { x, y, z, yaw } = actor.body.root;
  return handPoints(i, actor.places, actor.turns).map((p) => new Vector3(x + cos(yaw) * p.x + sin(yaw) * p.z, y + p.y, z - sin(yaw) * p.x + cos(yaw) * p.z));
}

/** Where a bone of somebody is in the scene, or a point `off` it. */
export function boneOf(actor: Actor, name: (typeof BONES)[number], out: Vector3, off?: Vector3): Vector3 {
  const { x, y, z, yaw } = actor.body.root;
  const bone = BONES.indexOf(name);
  out.copy(actor.places[bone]!);
  if (off) out.add(off.clone().applyQuaternion(actor.turns[bone]!));
  return out.set(x + cos(yaw) * out.x + sin(yaw) * out.z, y + out.y, z - sin(yaw) * out.x + cos(yaw) * out.z);
}
