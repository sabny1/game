// What the player's body is doing: one state at a time, for everything from standing to driving.
import type { Social } from "./feel.ts";
import { TUNE } from "./tuning.ts";

export type State = "idle" | "walk" | "run" | "sprint" | "stop" | "pivot" | "coil" | "jump" | "fall" | "land" | "enter" | "drive" | "leave" | "sit" | Social;
/** Seconds a greeting takes. It ends by itself; talking and dancing go on until told otherwise. */
export const GREET = 2.6;
export interface Motion {
  state: State;
  before: State;
  /** Seconds in this state. */
  since: number;
  /** Counts changes, so that others notice each of them. */
  changes: number;
  /** The greeting, talk or dance that is over, by itself or by walking off, while it is still asked for. */
  over: Social | null;
}
export const createMotion = (): Motion => ({ state: "idle", before: "idle", since: 0, changes: 0, over: null });

/** All it needs to know. The speed is the real one, not the key that is held. */
export interface Facts {
  speed: number;
  /** A direction is asked for. */
  wants: boolean;
  lift: number;
  rise: number;
  /** Braking to go the other way. */
  pivot: boolean;
  /** Bending the knees for a jump. */
  coil?: boolean;
  boarding: "in" | "out" | null;
  /** On the motorbike or in the car. */
  seated: boolean;
  /** On a chair. */
  resting?: boolean;
  /** Asked to greet, talk or dance. Happens only while standing. */
  social?: Social | null;
}

const GAITS: State[] = ["walk", "run", "sprint"];
/** By speed, and a little stubborn, so that it does not flicker between two. */
function gait(speed: number, now: State): State {
  const [toRun, toSprint] = [(TUNE.walk + TUNE.run) / 2, (TUNE.run + TUNE.sprint) / 2];
  const rank = GAITS.indexOf(now);
  if (speed > toSprint + (rank === 2 ? -0.35 : 0.1)) return "sprint";
  if (speed > toRun + (rank >= 1 ? -0.35 : 0.1)) return "run";
  return "walk";
}

export function nextState({ state, since, over }: Motion, f: Facts): State {
  // Vehicles first: getting in ends by sitting, and getting out by standing.
  if (f.resting) return "sit";
  if (f.boarding === "in") return "enter";
  if (f.seated) return "drive";
  if (f.boarding === "out") return "leave";
  if (f.lift > 0) return f.rise > 0 ? "jump" : "fall";
  if (state === "jump" || state === "fall") return "land";
  if (f.coil) return "coil";
  // Running on, a landing takes one step.
  if (state === "land" && since < TUNE.land * (f.wants && f.speed > 1 ? 0.5 : 1)) return "land";
  if (f.pivot) return "pivot";
  if (state === "pivot" && since < 0.12) return "pivot";
  if (f.wants) return gait(f.speed, state);
  if (f.speed > 0.12) return "stop";
  if (!f.social || f.social === over || (state === "greet" && f.social === "greet" && since >= GREET)) return "idle";
  return f.social;
}

/** Moves on by `dt`. True when the state has changed. */
export function stepMotion(motion: Motion, facts: Facts, dt: number): boolean {
  motion.since += dt;
  const social = facts.social ?? null;
  if (social !== motion.over) motion.over = null;
  const next = nextState(motion, facts);
  if (next === motion.state) return false;
  // Whoever stops halfway does not begin again until asked again.
  if (social && motion.state === social) motion.over = social;
  motion.before = motion.state;
  motion.state = next;
  motion.since = 0;
  motion.changes++;
  return true;
}
