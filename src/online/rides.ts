// Rides from player to player, as the game and the server both know them.
import type { Point2 } from "./protocol.ts";

/** Whole OJIR: two, and one more for every 400 metres as the crow flies. The contract holds them until the goal. */
export const fareOf = (from: Point2, to: Point2) => Math.min(12, 2 + Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 400));
/** Milliseconds a driver has to answer, and each of the two for the contract. */
export const JOB_LEFT = 16_000;
export const PAYS = 90_000;
/** Milliseconds to come, and to drive. The contract gives everything back after 20 minutes, and the driver needs two of them to collect. */
export const RIDES = 8 * 60_000;
/** Metres a second as the crow flies. Whoever is there sooner did not drive. */
export const SWIFT = 50;
/** Drivers asked before the town's own drivers take over. */
export const MOST_ASKED = 3;
/** Metres. */
export const FETCHES = 1500;
export const NEAR_ENOUGH = 60;
export const BOARDS = 14;
export const GOAL = 35;
