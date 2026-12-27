// One key for two things on foot: Space once jumps, Space over and over runs.

/** Presses closer together than this are one streak, in milliseconds. */
export const STREAK = 380;
/** The legs keep running for this long after the last press, so that a press after a short pause is a jump on the run. */
export const LINGER = 750;
/** From this many presses in a row on it is a sprint. */
export const SPRINT_AT = 6;

/** On the move the first press waits this long for a second one, so that a run does not begin with a hop. */
export const DOUBT = 220;

export interface Taps {
  count: number;
  at: number;
  held: boolean;
  /** Whether the press that is down now is a jump. */
  jump: boolean;
  /** Not known yet whether that press is a jump or the start of a run. */
  doubt: boolean;
}
export const createTaps = (): Taps => ({ count: 0, at: -Infinity, held: false, jump: false, doubt: false });

export function pressTap(taps: Taps, now: number, moving = false) {
  const streak = now - taps.at < STREAK;
  // A jump in the middle of a run does not end the run.
  const running = paceOfTaps(taps, now) !== "walk";
  taps.count = streak ? taps.count + 1 : running ? taps.count : 1;
  taps.doubt = !streak && moving && !running;
  taps.jump = !streak && !taps.doubt;
  taps.at = now;
  taps.held = true;
}

export function releaseTap(taps: Taps, now: number) {
  // Holding the last press down keeps running, and it lingers from when it is let go.
  if (taps.held && taps.count > 1 && !taps.jump) taps.at = Math.max(taps.at, now - STREAK / 2);
  taps.held = taps.jump = false;
}

/** True once, when nobody pressed again: then it was a jump. */
export function settleTap(taps: Taps, now: number) {
  if (!taps.doubt || now - taps.at < DOUBT) return false;
  taps.doubt = false;
  return true;
}

export function paceOfTaps({ count, at, held }: Taps, now: number): "walk" | "run" | "sprint" {
  if (count < 2 || (!held && now - at > LINGER)) return "walk";
  return count >= SPRINT_AT ? "sprint" : "run";
}
