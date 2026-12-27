// The street race as the server knows it. Kept apart from the game, which would bring the whole
// town along; tests/online.test.ts checks that both agree. Once round Kayutangan: 1.9 km.
export interface Gate {
  x: number;
  z: number;
  /** The least number of seconds from the gate before, for the fastest car there is. */
  least: number;
}
/** In this order. */
export const GATES: readonly Gate[] = [
  { x: 453, z: 483, least: 9 },
  { x: -125, z: 679, least: 13 },
  { x: 230.03, z: 915.43, least: 10 },
];
/** Metres from its middle within which a gate counts. The streets there are up to 24 m wide. */
export const REACH = 22;
export const GRID = { x: 204.03, z: 946.34 };
/** Milliseconds from yes to go, enough to be brought there and to look round. */
export const LIGHTS = 9000;
/** A race ends by itself after this many seconds, and this long after the first is home. */
export const LONGEST = 300;
export const LAST_CHANCE = 45;
/** Metres a second that no car in town reaches. Whoever does was not driving. */
export const TOO_FAST = 95;
