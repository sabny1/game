// What the player's body is doing: one state at a time, for everything from standing to driving.
import { TUNE } from "./tuning.ts";

export type State = "idle" | "walk" | "run" | "sprint" | "stop" | "pivot" | "jump" | "fall" | "land" | "enter" | "drive" | "leave" | "sit";
export interface Motion {
  state: State;
  before: State;
  /** Seconds in this state. */
  since: number;
  /** Counts changes, so that others notice each of them. */
  changes: number;
}
export const createMotion = (): Motion => ({ state: "idle", before: "idle", since: 0, changes: 0 });

/** All it needs to know. The speed is the real one, not the key that is held. */
export interface Facts {
  speed: number;
  /** A direction is asked for. */
  wants: boolean;
  lift: number;
  rise: number;
  /** Braking to go the other way. */
  pivot: boolean;
  boarding: "in" | "out" | null;
  /** On the motorbike or in the car. */
  seated: boolean;
  /** On a chair. */
  resting?: boolean;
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

export function nextState({ state, since }: Motion, f: Facts): State {
  // Vehicles first: getting in ends by sitting, and getting out by standing.
  if (f.resting) return "sit";
  if (f.boarding === "in") return "enter";
  if (f.seated) return "drive";
  if (f.boarding === "out") return "leave";
  if (f.lift > 0) return f.rise > 0 ? "jump" : "fall";
  if (state === "jump" || state === "fall") return "land";
  // Running on, a landing takes one step.
  if (state === "land" && since < TUNE.land * (f.wants && f.speed > 1 ? 0.5 : 1)) return "land";
  if (f.pivot) return "pivot";
  if (state === "pivot" && since < 0.12) return "pivot";
  if (f.wants) return gait(f.speed, state);
  return f.speed > 0.12 ? "stop" : "idle";
}

/** Moves on by `dt`. True when the state has changed. */
export function stepMotion(motion: Motion, facts: Facts, dt: number): boolean {
  motion.since += dt;
  const next = nextState(motion, facts);
  if (next === motion.state) return false;
  motion.before = motion.state;
  motion.state = next;
  motion.since = 0;
  motion.changes++;
  return true;
}
