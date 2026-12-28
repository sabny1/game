// The streets of race nights: down Kayutangan and Jl. Kahuripan, round the Tugu and home along Jl.
// Majapahit. The line to drive, how far the closed carriageway reaches, and where it is shut off.
import { createPath, forward, nearestRoad, type Path, type Point, ROADS, roadDistance } from "../game/layout.ts";
import type { Obstacle } from "../game/ride.ts";
import { createTrack, type Track, wayThrough } from "../missions/track.ts";
import { NIGHT_GATES, NIGHT_GRID } from "./course.ts";

const VIA: readonly Point[] = [NIGHT_GRID, { x: -85, z: 357 }, { x: -48, z: 166 }, { x: -35, z: -37 }, { x: 59, z: 12 }, { x: 135, z: 135 }, { x: 184, z: 217 }, { x: 84, z: 521 }];
let kept: { track: Track; middle: Path } | undefined;
function plan() {
  if (kept) return kept;
  const way = wayThrough(VIA, 1);
  const line = way.filter((p, i) => i === 0 || Math.hypot(p.x - way[i - 1]!.x, p.z - way[i - 1]!.z) > 0.2);
  kept = { track: createTrack(line, { grip: 8, brakes: 8, top: 40 }), middle: createPath(line) };
  return kept;
}
export const nightTrack = (): Track => plan().track;
export const nightGates = () => NIGHT_GATES.map((at, i) => ({ at: { x: at.x, z: at.z }, name: ["Jl. Kahuripan", "Bundaran Tugu", "Jl. Majapahit", "Finish"][i]! }));

/** The middle of the streets every few metres, with half their width. */
let ribs: { x: number; z: number; heading: number; half: number }[] | undefined;
const RIB = 4;
export const streetRibs = () =>
  (ribs ??= Array.from({ length: Math.floor(plan().middle.length / RIB) + 1 }, (_, i) => {
    const at = plan().middle.at(i * RIB);
    return { x: at.x, z: at.z, heading: at.heading, half: nearestRoad(at, 1).road.width / 2 };
  }));
/** Metres to the closed carriageway: below zero on it. */
export function toCircuit(x: number, z: number): number {
  let best = Infinity;
  for (const rib of streetRibs()) best = Math.min(best, Math.hypot(rib.x - x, rib.z - z) - rib.half);
  return best;
}

export interface Shut extends Point {
  heading: number;
  width: number;
  /** Where whoever has to leave with a vehicle finds themselves, looking away. */
  out: Point & { heading: number };
}
let shuts: Shut[] | undefined;
/** Every street that runs into the circuit is shut a few metres before it. */
export function sideStreets(): readonly Shut[] {
  if (shuts) return shuts;
  shuts = [];
  for (const { path, width, kind } of ROADS) {
    if (kind > 2 || width < 4) continue;
    for (let d = 0; d <= path.length; d += 1.5) {
      const at = path.at(d);
      const far = toCircuit(at.x, at.z);
      if (far < 4.5 || far > 7 || shuts.some((s) => Math.hypot(s.x - at.x, s.z - at.z) < 9)) continue;
      // Which way leads out, and is there still street a little further on?
      const ahead = forward(at.heading);
      const away = toCircuit(at.x + ahead.x * 3, at.z + ahead.z * 3) > far ? 0 : Math.PI;
      const go = forward(at.heading + away);
      const next = { x: at.x + go.x * 11, z: at.z + go.z * 11 };
      // A second carriageway of the same street, alongside: only cars that turn off need a barrier.
      if (toCircuit(next.x, next.z) < far + 3) continue;
      shuts.push({ x: at.x, z: at.z, heading: at.heading + away, width, out: { ...next, heading: at.heading + away } });
    }
  }
  return shuts;
}
/** Vehicles cannot pass there. */
let blocks: Obstacle[] | undefined;
export const blocksNow = () => (blocks ??= sideStreets().map(({ x, z, heading, width }) => ({ x, z, heading: heading + Math.PI / 2, halfWidth: 0.35, halfLength: width / 2 + 0.6 })));

const PITCH = 2.3;
let rails: (Point & { heading: number })[] | undefined;
/** Low steel barriers along both kerbs, with gaps where streets come in. */
export function railSpots() {
  if (rails) return rails;
  rails = [];
  const { middle } = plan();
  for (let d = 2; d < middle.length - 2; d += PITCH) {
    const at = middle.at(d);
    const left = forward(at.heading + Math.PI / 2);
    const { half } = streetRibs()[Math.round(d / RIB)] ?? streetRibs().at(-1)!;
    for (const side of [1, -1]) {
      const spot = { x: at.x + left.x * side * (half + 0.28), z: at.z + left.z * side * (half + 0.28) };
      // Only at a kerb: neither in a junction nor on the road itself.
      const edge = roadDistance(spot.x, spot.z);
      if (edge < -0.4 || edge > 1.2 || toCircuit(spot.x, spot.z) < 0.05) continue;
      rails.push({ ...spot, heading: at.heading + Math.PI / 2 });
    }
  }
  return rails;
}
/** On the pavement at the finish, looking at the street. */
export const STAND = (() => {
  const { x } = NIGHT_GATES.at(-1)!;
  return { x: x + 6, z: 510.8, heading: Math.PI };
})();
