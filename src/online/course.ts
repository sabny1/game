// The street races as the server knows them. Kept apart from the game, which would bring the whole
// town along; tests/online.test.ts checks that both agree. By day once round Kayutangan, 1.9 km, as
// many pairs as like. At night down Kayutangan and round the Tugu, 1.7 km: one race at a time, on
// streets that are closed for it, and with a stake if both want one.
export interface Gate {
  x: number;
  z: number;
  /** The least number of seconds from the gate before, for the fastest car there is. */
  least: number;
}
/** In this order, by day. */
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

// ---- Race nights ----

/** Down Jl. Kahuripan, round the Tugu, up Jl. Majapahit and back past Kedai Mampir. */
export const NIGHT_GATES: readonly Gate[] = [
  { x: -79, z: 290, least: 7 },
  { x: 3, z: -64, least: 7 },
  { x: 188, z: 238, least: 6 },
  { x: 84, z: 521, least: 8 },
];
export const NIGHT_GRID = { x: 111, z: 521 };
export type CourseName = "day" | "night";
export const COURSES = { day: { gates: GATES, grid: GRID }, night: { gates: NIGHT_GATES, grid: NIGHT_GRID } } as const;
/** Hours of the town between which the streets may be closed. */
export const NIGHT = { from: 20, to: 3 } as const;
export const isRaceNight = (hour: number) => hour >= NIGHT.from || hour < NIGHT.to;
/** Hours of the town until the next night begins. */
export const untilNight = (hour: number) => (isRaceNight(hour) ? 0 : NIGHT.from - hour);
/** Whole OJIR that each of them may put aside. The contract takes no more than 25. */
export const STAKES = [0, 5, 10, 25] as const;
/** Milliseconds: everybody hears of a race so long before it starts, and the streets close so long before. */
export const NOTICE = 60_000;
export const CLOSING = 20_000;
/** Milliseconds that each of them has to put the stake aside. */
export const PAYS = 90_000;
/** Milliseconds from the first stake until a race that still waits is called off. The contract gives stakes back after 20 minutes (HOLD in
 *  contracts/griya), and before that the race has to be announced and driven, and the winner needs time to collect. */
export const PATIENT = 1200_000 - NOTICE - LONGEST * 1000 - 120_000;
/** Pairs that may wait for the streets. */
export const MOST_WAITING = 3;
