// The kampung behind the gates of Kayutangan: narrow paved lanes between houses that
// touch. Lanes follow OpenStreetMap and the village's own map; the ten old houses follow
// the photographs on kajoetanganheritagevillage.com (docs/kampung-kajoetangan.md). Where
// each of the other houses stands is ours. scripts/kampung-plan.mjs lines them up and
// scripts/blender/kampung.py builds them. No imports from layout.ts, which needs this.
import plan from "./kampung-plan.json" with { type: "json" };
import type { Point } from "./roads.ts";

/** Everything between the shops of Kayutangan and the lane along the river. */
export const KAMPUNG: Point[] = (
  [[64, 541], [122, 541], [122, 531], [126.5, 531], [126.5, 541], [166, 541], [167, 531.5], [173, 531.5], [170.5, 548], [165.4, 576], [166, 622], [154, 661.6], [96, 639.6], [64, 629], [60, 604]] as const
).map(([x, z]) => ({ x, z }));

export function inKampung(x: number, z: number): boolean {
  if (x < 60 || x > 173 || z < 531 || z > 661) return false;
  let inside = false;
  for (let i = 0, j = KAMPUNG.length - 1; i < KAMPUNG.length; j = i++) {
    const [a, b] = [KAMPUNG[i]!, KAMPUNG[j]!];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

export interface Lot {
  name: string;
  /** Goes round the plot. The first side is the front, from left to right as seen from the lane. */
  points: Point[];
  /** Metres from the lane to the house. */
  yard: number;
  /** Stands behind the others, so only its roof shows. */
  back?: boolean;
}
export const LOTS = plan.lots as Lot[];
/** Walls between the houses, from left to right as seen from the lane. */
export const LOT_WALLS = plan.walls as [Point, Point][];
export const LANES = plan.lanes as { width: number; points: Point[] }[];

/** Metres between the houses. Gang 4 and Gang 6 take a motorbike, the others two people side by side. */
export const LANE = 2.7;
export const SIDE_LANE = 2.1;

/** A point every `step` metres along the lanes, and which way the lane runs there. */
export function alongLanes(step: number, from = step / 2) {
  const list: (Point & { ux: number; uz: number; half: number })[] = [];
  for (const { width, points } of LANES) {
    let left = from;
    points.slice(1).forEach((b, i) => {
      const a = points[i]!;
      const long = Math.hypot(b.x - a.x, b.z - a.z);
      const [ux, uz] = [(b.x - a.x) / long, (b.z - a.z) / long];
      for (; left < long; left += step) list.push({ x: a.x + ux * left, z: a.z + uz * left, ux, uz, half: width / 2 });
      left -= long;
    });
  }
  return list;
}

const LIVING = ["wati", "tono", "yati", "slamet", "lina", "ahmad", "dewi", "eko"];
/** Neighbours who stop to talk at the side of a lane, in twos. There is room to pass. */
export function neighbours() {
  return alongLanes(19, 11).flatMap(({ x, z, ux, uz, half }, k) => {
    const side = (half - 0.34) * (k % 2 ? 1 : -1);
    const [sx, sz] = [x - uz * side, z + ux * side];
    return [-1, 1].map((way) => ({
      x: sx + ux * 0.42 * way,
      z: sz + uz * 0.42 * way,
      facing: Math.atan2(-ux * way, -uz * way) + way * (k % 2 ? 0.35 : -0.35),
      model: LIVING[(k * 2 + (way > 0 ? 1 : 0)) % LIVING.length]!,
      colour: ["#7a3a30", "#cfc7b6", "#4a5138", "#2a3340", "#8a6f5c"][(k * 3 + way + 1) % 5]!,
    }));
  });
}
