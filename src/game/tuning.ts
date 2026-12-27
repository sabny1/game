// Every number that decides how moving on foot feels. The panel at "/play?tune" changes them while the game runs.

export const TUNE = {
  // ---- Physics ----
  /** Steps per second. The picture is drawn in between two of them. */
  rate: 60,
  /** Metres per second. */
  walk: 1.6,
  run: 4,
  sprint: 6.5,
  /** Metres per second gained each second, and lost when nothing is pressed. */
  gainWalk: 7,
  gainRun: 7,
  gainSprint: 5,
  brake: 10,
  /** Radians per second that the way one goes can bend, slow and at full speed. */
  bendSlow: 13,
  bendFast: 4.4,
  /** Faster than this, and further round than this, one brakes and pushes off the other way. */
  pivotSpeed: 2.6,
  pivotAngle: 2.1,
  pivotPush: 19,
  jump: 3.75,
  gravity: 12.5,
  gravityDown: 16.5,
  /** Seconds the knees bend before a jump, standing and on the move. */
  coil: 0.11,
  coilMoving: 0.06,

  // ---- Body ----
  /** Radians per second the body turns at most, slow and at full speed, and turning right round. */
  turnSlow: 10,
  turnFast: 5.2,
  turnPivot: 9.5,
  /** How firmly it follows. */
  turnStiff: 16,
  /** Seconds from one way of moving to another. */
  blend: 0.2,
  /** Forward lean for each metre per second squared, and into a bend. */
  leanGain: 0.017,
  leanBend: 0.011,
  /** Seconds after touching down. */
  land: 0.3,
  /** Seconds to get in and out. */
  enterCar: 2.1,
  enterRide: 1.9,
  sitDown: 1,
  /** Out takes this share of the time in. */
  leave: 0.8,

  // ---- Feet ----
  /** Metres for a left and a right step at the three speeds. */
  cycleWalk: 1.36,
  cycleRun: 2.55,
  cycleSprint: 3.6,
  /** Part of that time each foot is on the ground. */
  downWalk: 0.61,
  downRun: 0.36,
  downSprint: 0.27,
  /** Cycles per second at least, so that the first step comes at once. */
  slowest: 1.15,
  /** Metres between the feet. */
  apart: 0.17,
  /** How far one may stand from where the feet are before a foot follows, and the time that takes. */
  settle: 0.1,
  settleTime: 0.27,
  /** Metres the hips may sink to reach the lower foot. */
  sink: 0.2,
  /** How much one stride differs from the next. */
  vary: 0.035,

  // ---- Condition, load and ground: see mood.ts ----
  /** Part of its length a stride loses: out of breath, tired, with a box, on wet or soft ground, and for each metre up in a metre. */
  shortSpent: 0.16,
  shortTired: 0.08,
  shortBox: 0.12,
  shortCare: 0.13,
  shortClimb: 0.38,
  /** Part of its time on the ground that a sore foot loses. */
  limp: 0.27,
  /** Metres that dizzy feet stray to the side. */
  stray: 0.075,
  /** At a sprint in the wet one step in so many slips, and how many metres. */
  slipOnce: 12,
  slipFar: 0.075,

  // ---- Camera on foot ----
  behind: 3.1,
  behindIndoors: 1.6,
  runBehind: 0.75,
  beside: 0.42,
  /** Seconds it trails: over the ground, and up and down. */
  trail: 0.07,
  trailUp: 0.14,
  /** How quickly it moves back out after something was in the way. */
  easeOut: 3.2,
  wider: 6,
  /** Metres it sways with the steps at a sprint. */
  sway: 0.012,
};
export type Tune = typeof TUNE;
export const FACTORY: Readonly<Tune> = Object.freeze({ ...TUNE });

/** A spring that never swings past its goal. The same at any frame rate. `time` is about how long it trails behind. */
export interface Spring {
  at: number;
  speed: number;
}
export const spring = (at = 0): Spring => ({ at, speed: 0 });
export function follow(s: Spring, goal: number, time: number, dt: number): number {
  const w = 2 / Math.max(1e-4, time);
  const e = Math.exp(-w * dt);
  const off = s.at - goal;
  const j = (s.speed + w * off) * dt;
  s.speed = (s.speed - w * j) * e;
  return (s.at = goal + (off + j) * e);
}
