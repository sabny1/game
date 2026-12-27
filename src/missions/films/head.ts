// A head is not bolted to the chest. It stays where it looks while the body moves under it, goes
// first in a turn and dips on the way, never rests its eyes on one spot for long, and marks words:
// up a little before one, down on it, and hardly ever twice in the same way.
import { follow, type Spring, spring } from "../../game/tuning.ts";

const { abs, exp, max, min, sin, sign } = Math;
const clamp = (v: number, a: number, b: number) => min(b, max(a, v));
const wrap = (a: number) => Math.atan2(sin(a), Math.cos(a));
/** Chance, but the same one every time. */
const chance = (n: number) => {
  const v = sin(n * 127.1 + 3.7) * 43758.5453;
  return v - Math.floor(v);
};

export interface HeadNow {
  /** Where it looks: the way in the scene, and how far down. Each goes through two springs, so that it also starts softly. */
  yaw: [Spring, Spring];
  bow: [Spring, Spring];
  /** The eyes wander: how far off right now, and until when. */
  off: { yaw: number; bow: number; until: number };
  /** Held for a while after a word: turned or tipped to one side. */
  pose: { yaw: number; roll: number; out: number };
  posed: { yaw: Spring; roll: Spring; out: Spring };
  /** A knock with a word swings back a little too far. */
  knock: { goal: number; at: number; speed: number };
  /** Nods of a listener: since when, how strong and how fast. */
  yes: { since: number; much: number; fast: number; next: number };
  count: number;
  clock: number;
  fresh: boolean;
}
export const createHead = (seed: number): HeadNow => ({
  yaw: [spring(), spring()], bow: [spring(), spring()], off: { yaw: 0, bow: 0, until: 0 }, pose: { yaw: 0, roll: 0, out: 0 },
  posed: { yaw: spring(), roll: spring(), out: spring() }, knock: { goal: 0, at: 0, speed: 0 }, yes: { since: 9, much: 0, fast: 1, next: 1 }, count: Math.floor(seed * 97), clock: 0, fresh: true,
});

export interface HeadCue {
  /** The way to what it looks at, in the scene, and how far down that is. */
  yaw: number;
  bow: number;
  talks: boolean;
  talkedFor: number;
  /** Somebody else talks. */
  hears: boolean;
  stress: number;
  ahead: { in: number; weight: number } | null;
  size: number;
  quick: number;
  nod: number;
  /** Hands at work: the eyes stay on it. */
  busy: boolean;
}
/** `yaw` is a way in the scene; everything else comes on top of the body. `out` is a chin put forward, in metres. */
export interface HeadPose {
  yaw: number;
  bow: number;
  roll: number;
  out: number;
}

export function stepHead(head: HeadNow, cue: HeadCue, dt: number, out: HeadPose): HeadPose {
  const { off, pose, posed, knock, yes } = head;
  const { talks, stress, ahead, size, quick } = cue;
  const t = (head.clock += dt);

  // ---- Where the eyes are ----
  if (t > off.until) {
    const n = ++head.count;
    // Whoever begins to talk looks for the words beside the other's face, and comes back to it.
    const seeks = talks && (cue.talkedFor < 0.3 || chance(n + 0.3) < 0.3);
    const far = cue.busy ? 0.025 : seeks ? 0.24 : 0.07;
    off.yaw = far * (seeks ? sign(chance(n) - 0.5) * (0.6 + 0.4 * chance(n + 0.7)) : chance(n) * 2 - 1);
    off.bow = far * (seeks ? 0.45 * (chance(n + 0.5) - 0.65) : 0.6 * (chance(n + 0.5) * 2 - 1));
    off.until = t + (seeks ? 0.45 + 0.5 * chance(n + 0.2) : 0.9 + 2.2 * chance(n + 0.2));
  }
  if (head.fresh) {
    for (const s of head.yaw) s.at = cue.yaw;
    for (const s of head.bow) s.at = cue.bow;
    head.fresh = false;
  }
  const [first, second] = head.yaw;
  const way = second.at + wrap(cue.yaw + off.yaw - second.at);
  first.at = second.at + wrap(first.at - second.at);
  follow(second, follow(first, way, 0.1 / quick, dt), 0.2 / quick, dt);
  follow(head.bow[1], follow(head.bow[0], cue.bow + off.bow, 0.1 / quick, dt), 0.21 / quick, dt);

  // ---- Words ----
  if (talks && stress > 0.3) {
    const n = ++head.count;
    const [which, side] = [chance(n + 0.1), chance(n + 0.9) < 0.72 ? -sign(pose.yaw + pose.roll || chance(n) - 0.5) : sign(pose.yaw + pose.roll || 1)];
    const much = stress * size * (0.75 + 0.5 * chance(n + 0.4));
    if (which < 0.36) knock.goal = 0.2 * much * cue.nod;
    else if (which < 0.6) [pose.yaw, pose.roll, knock.goal] = [side * 0.15 * much, side * -0.04 * much, 0.12 * much * cue.nod];
    else if (which < 0.84) [pose.roll, pose.yaw, knock.goal] = [side * 0.13 * much, side * 0.05 * much, 0.11 * much * cue.nod];
    else [pose.out, knock.goal] = [0.022 * much, -0.07 * much];
  }
  // Before a strong word the chin goes up, and where a phrase ends it comes to rest lower.
  const ready = talks && ahead && ahead.in < 0.26 && ahead.weight > 0.4 ? -0.07 * ahead.weight * size : 0;
  const rests = talks && cue.talkedFor > 0.6 && (!ahead || ahead.in > 0.6) ? 0.05 : 0;
  knock.speed += ((knock.goal + ready + rests - knock.at) * 190 - knock.speed * 17) * dt;
  knock.at += knock.speed * dt;
  knock.goal *= exp(-dt * 6.5);
  const lets = exp(-dt * (talks ? 0.75 : 1.6));
  pose.yaw *= lets;
  pose.roll *= lets;
  pose.out *= exp(-dt * 1.8);
  follow(posed.yaw, pose.yaw, 0.2 / quick, dt);
  follow(posed.roll, pose.roll, 0.26 / quick, dt);
  follow(posed.out, pose.out, 0.2 / quick, dt);

  // ---- Listening: a nod after a word that mattered, now and then a head held aside ----
  yes.since += dt;
  yes.next -= dt;
  if (cue.hears && !cue.busy && stress > 0.5 && yes.next < 0) {
    const n = ++head.count;
    if (chance(n) < 0.55) Object.assign(yes, { since: -0.18 - 0.2 * chance(n + 0.6), much: 0.07 + 0.08 * chance(n + 0.2), fast: 8 + 4 * chance(n + 0.8) });
    else pose.roll = (chance(n + 0.3) - 0.5) * 0.2;
    yes.next = 1.3 + 2 * chance(n + 0.5);
  }
  const nods = yes.since > 0 ? yes.much * exp(-yes.since * 1.9) * (0.5 - 0.5 * Math.cos(yes.since * yes.fast)) : 0;

  // On its way round a head dips and leans into the turn.
  const fast = clamp(second.speed, -3, 3);
  out.yaw = second.at + posed.yaw.at;
  out.bow = head.bow[1].at + knock.at + nods + abs(fast) * 0.04;
  out.roll = posed.roll.at + fast * 0.035;
  out.out = posed.out.at;
  return out;
}
