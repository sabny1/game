// Petrol stations and charging points. Their names are made up, and paying there is play
// money that never touches Stellar. The model comes from scripts/blender/station.py. Each
// stands on a lot that is empty on the map. Plain data and maths.
import plan from "./station.json" with { type: "json" };
import { onApron } from "../workshop/place.ts";
import type { Obstacle } from "./ride.ts";
import type { Point } from "./layout.ts";
import type { Tank } from "./vehicles.ts";

export interface Station extends Point {
  /** Looks at its road, as `facing` 0 looks towards +z. LOT says how far off the kerb is. */
  facing: number;
  kind: Tank["kind"];
  street: string;
}
/** Half as wide as the lot, and how far it reaches in front of the middle, with the pavement, and behind it. */
export const LOT = { petrol: { w: 12, d: 8.5, back: 11 }, battery: { w: 7.6, d: 6, back: 6 } } as const;
export const STATIONS: readonly Station[] = [
  { x: -804.9, z: 1484.5, facing: 0.91, kind: "petrol", street: "Jl. Retawu" },
  { x: 573.1, z: 820.4, facing: -0.459, kind: "petrol", street: "Jl. KH Hasyim Asy'ari" },
  { x: 241.3, z: -440.8, facing: 2.849, kind: "petrol", street: "Jl. Panglima Sudirman" },
  { x: 207.3, z: 923, facing: 0.868, kind: "battery", street: "Jl. Kawi" },
  { x: -364.2, z: -542.6, facing: 0.729, kind: "battery", street: "Jl. Urip Sumoharjo" },
];
export const STATION_NAMES: Record<Tank["kind"], string> = { petrol: "Laju Petrol", battery: "Setrum Charging" };

export function fromStation({ x, z, facing }: Station, right: number, out: number): Point {
  const [cos, sin] = [Math.cos(facing), Math.sin(facing)];
  return { x: x + cos * right + sin * out, z: z - sin * right + cos * out };
}
export const toStation = ({ x, z, facing }: Station, p: Point): Point => {
  const [cos, sin, dx, dz] = [Math.cos(facing), Math.sin(facing), p.x - x, p.z - z];
  return { x: cos * dx - sin * dz, z: sin * dx + cos * dz };
};
/** Nothing else is built or planted here. The pavement in front stays free for whoever walks past. */
export const STATION_PLOTS: Point[][] = STATIONS.map((s) => {
  const { w, d, back } = LOT[s.kind];
  return ([[-w, -back], [w, -back], [w, d - 2.1], [-w, d - 2.1]] as const).map(([x, z]) => fromStation(s, x, z));
});

/** On the pavement where cars drive in and out: no trees, lamps or poles there. */
export const atEntrance = (p: Point) =>
  onApron(p, 0.8) || STATIONS.some((s) => {
    if (Math.abs(s.x - p.x) > 22 || Math.abs(s.z - p.z) > 22) return false;
    const [{ x, z }, { w, d }] = [toStation(s, p), LOT[s.kind]];
    return Math.abs(x) < w + 0.6 && z > d - 3.2 && z < d + 3;
  });

/** Where nozzles and plugs hang, seen from the middle of a station: middle of the grip, which side is out, and the mast their hose comes from. */
export const HOLDERS = plan.holders as Record<Tank["kind"], { at: number[]; side: number; from: number[]; colour: string }[]>;
/** Hinges of the cold cabinets in the shop. */
export const DOORS = plan.doors as [x: number, z: number][];

/** What stands in the way, as scripts/blender/station.py has it. The camera looks over whatever is low. */
const isIsland = ([, z0, , z1]: number[]) => z0 === 0.4 && z1 === 1.6;
const boxesOf = (low: boolean, islands = true): Obstacle[] =>
  STATIONS.flatMap((s) =>
    plan.solids[s.kind]
      .filter((box) => Boolean(box[4]) === low && (islands || !isIsland(box)))
      .map(([x0, z0, x1, z1]) => ({ ...fromStation(s, (x0! + x1!) / 2, (z0! + z1!) / 2), heading: s.facing, halfWidth: (x1! - x0!) / 2, halfLength: (z1! - z0!) / 2 })),
  );
const HIGH = boxesOf(false);
export const STATION_BOXES: Obstacle[] = [...HIGH, ...boxesOf(true)];
/** For whoever is on foot: they can step onto the islands under the pumps. */
export const STATION_FURNITURE: Obstacle[] = [...HIGH, ...boxesOf(true, false)];
const ISLANDS = plan.solids.petrol.filter(isIsland);
/** How far the floor there lies above the pavement. */
export function stationFloor(p: Point): number {
  const s = stationNear(p, 17);
  if (!s) return 0;
  const [{ x, z }, { w, d, back }] = [toStation(s, p), LOT[s.kind]];
  if (Math.abs(x) > w || z > d - 2.1 || z < -back) return 0;
  return s.kind === "petrol" && ISLANDS.some(([x0, z0, x1, z1]) => x > x0! && x < x1! && z > z0! && z < z1!) ? 0.17 : 0.02;
}
export const stationWalls = () =>
  HIGH.flatMap(({ x, z, heading, halfWidth: w, halfLength: l }) => {
    const [cos, sin] = [Math.cos(heading), Math.sin(heading)];
    const ends = ([[-w, -l], [w, -l], [w, l], [-w, l]] as const).map(([a, b]) => ({ x: x + cos * a + sin * b, z: z - sin * a + cos * b }));
    return ends.map((a, i) => ({ ax: a.x, az: a.z, bx: ends[(i + 1) % 4]!.x, bz: ends[(i + 1) % 4]!.z }));
  });

/** How far a circle at `p` sticks out of the nearest station's yard, and the nearest place inside it. Wheels may cross the pavement anywhere in front, far enough for a whole car to be on the road. */
export function keepOnStation(p: Point, radius: number) {
  let best = { over: Infinity, spot: p };
  for (const s of STATIONS) {
    if (Math.abs(s.x - p.x) > 22 || Math.abs(s.z - p.z) > 22) continue;
    const { w, d, back } = LOT[s.kind];
    const at = toStation(s, p);
    const x = Math.max(-w + radius, Math.min(w - radius, at.x));
    const z = Math.max(-back + radius, Math.min(d + 1.6 + radius, at.z));
    const over = Math.hypot(x - at.x, z - at.z);
    if (over < best.over) best = { over, spot: fromStation(s, x, z) };
  }
  return best;
}
export const stationNear = (p: Point, reach: number): Station | null => STATIONS.find((s) => Math.hypot(s.x - p.x, s.z - p.z) < reach) ?? null;
export const nearestStation = (p: Point, kind: Tank["kind"]): Station =>
  STATIONS.filter((s) => s.kind === kind).reduce((a, b) => (Math.hypot(a.x - p.x, a.z - p.z) <= Math.hypot(b.x - p.x, b.z - p.z) ? a : b));

/** The shop at every petrol station, seen from its middle: inner walls, and the ceiling above the pavement. */
export const MART = { x0: -9.26, z0: -10.68, x1: 3.48, z1: -4.74, top: 2.97 };
/** Which station's shop somebody is in. */
export function martAt(p: Point): Station | null {
  const s = stationNear(p, 16);
  if (s?.kind !== "petrol") return null;
  const { x, z } = toStation(s, p);
  return x > MART.x0 && x < MART.x1 && z > MART.z0 && z < MART.z1 ? s : null;
}
