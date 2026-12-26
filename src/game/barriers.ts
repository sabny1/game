// Plastic barriers filled with water, in rows down the middle of the road, where
// the photographs show them. No imports from layout.ts, which needs them itself.
import type { Point } from "./roads.ts";

export const SEMERU = "Jl. Semeru";
/** Each row runs the way the traffic beside it does. */
export const WATER_BARRIERS: Point[][] = [
  // Semeru, from past the crossing to where the road forks.
  [{ x: -115.3, z: 543 }, { x: -116, z: 565 }, { x: -116.9, z: 595 }, { x: -116.8, z: 600 }, { x: -116.6, z: 619 }],
  // Kahuripan at Belakang RSU: in the middle, and along the mouth of Brawijaya.
  [{ x: -75.6, z: 266.4 }, { x: -74.8, z: 260.4 }],
  [{ x: -73.5, z: 285.4 }, { x: -73.2, z: 278.4 }],
];
export const BARRIER_STEP = 1.72;
export const waterBarriers = () =>
  WATER_BARRIERS.flatMap((line) => line.slice(1).map((b, i) => ({ ax: line[i]!.x, az: line[i]!.z, bx: b.x, bz: b.z })));
