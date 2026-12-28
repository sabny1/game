// The coffee shop's plot: rooms, garden and parking yard as walls and boxes to move
// around. cafe-plan.json is written by scripts/blender/cafe.py together with the
// model, so what you see is what you bump into.
import plan from "./cafe-plan.json" with { type: "json" };
import map from "./malang-map.json" with { type: "json" };
import type { Point } from "./roads.ts";

const [SHOP_X, SHOP_CURB] = map.shop as [number, number, number];
/** Origin of the coffee shop's plot, 6.9 m in from the kerb. */
export const KEDAI: Point = { x: SHOP_X, z: SHOP_CURB - 6.9 };

interface Box extends Point {
  heading: number;
  halfWidth: number;
  halfLength: number;
}
type Rect = readonly [x0: number, z0: number, x1: number, z1: number];

/** Everything below is in metres from KEDAI: x to the right as seen from the street, z towards it. */
export const HALL = { left: -11.5, right: 3.5, front: -0.5, bar: -14, back: -19, terrace: 3.15 };
const PLOT: Rect = [-12.7, -33.2, 18.7, 6.9];
const GARDEN: Rect = [-12.6, -33, 4, -19];
const YARD: Rect = [4.3, -22, 18.5, 6.75];

export const fromCafe = (x: number, z: number): Point => ({ x: KEDAI.x + x, z: KEDAI.z + z });
const toCafe = (p: Point): Point => ({ x: p.x - KEDAI.x, z: p.z - KEDAI.z });
const within = ({ x, z }: Point, [x0, z0, x1, z1]: Rect, room = 0) => x > x0 - room && x < x1 + room && z > z0 - room && z < z1 + room;

/** Is this on the coffee shop's land, from the kerb to the end of the garden? */
export const onPlot = (p: Point, room = 0) => within(toCafe(p), PLOT, room);

export const cafeWalls = () =>
  (plan.walls as unknown as Rect[]).map(([x0, z0, x1, z1]) => {
    const [a, b] = [fromCafe(x0, z0), fromCafe(x1, z1)];
    return { ax: a.x, az: a.z, bx: b.x, bz: b.z };
  });

// ---- Parking yard ----

export interface Guest extends Point {
  /** Name of the vehicle's shape. */
  model: string;
  /** Bikes lean on their stands. */
  bike: boolean;
  heading: number;
  colour: string;
}
const COATS = ["#1c1d21", "#8f2a22", "#d9d6ce", "#28446a", "#3f4a3a", "#b98d3a", "#6b6f75"];
/** What stands in the yard: scooters under the roof, cars along the shop. */
export const GUESTS: Guest[] = [
  ...[0, 1, 2, 4, 5, 6, 8, 9, 11, 12, 13, 15, 16].map((bay, i) => ({
    ...fromCafe(17.1 + (i % 3) * 0.06, -19.55 + bay * 0.9),
    model: (["matic", "matic", "retro", "bebek", "matic", "maxi", "cafe"] as const)[i % 7]!,
    bike: true,
    heading: -Math.PI / 2 + ((i * 7) % 5) * 0.035 - 0.07,
    colour: COATS[(i * 3) % COATS.length]!,
  })),
  ...([[0, "hatch", 4], [1, "sedan", 0], [3, "mpv", 2]] as const).map(([bay, model, coat]) => ({
    ...fromCafe(7.45, -18.95 + bay * 2.5),
    model,
    bike: false,
    heading: bay === 1 ? -Math.PI / 2 : Math.PI / 2,
    colour: COATS[coat]!,
  })),
];

/** Furniture, posts and parked vehicles. */
export const CAFE_BOXES: Box[] = [
  ...(plan.boxes as unknown as Rect[]).map(([x0, z0, x1, z1]) => ({
    ...fromCafe((x0 + x1) / 2, (z0 + z1) / 2),
    heading: 0,
    halfWidth: (x1 - x0) / 2,
    halfLength: (z1 - z0) / 2,
  })),
  ...GUESTS.map(({ x, z, heading, bike }) => ({ x, z, heading, halfWidth: bike ? 0.36 : 0.92, halfLength: bike ? 0.92 : 2.15 })),
];
/** The ones a scooter can hit. */
export const YARD_BOXES = CAFE_BOXES.filter((box) => within(toCafe(box), YARD, 0.3));

/** Where wheels may go: the yard with its drive to the road, and the bays that are free. */
const LANES: Rect[] = [
  [4.9, -21.8, 15.9, 8.2],
  [15, -3.6, 18.1, 0.7],
];
/** How far a circle at `p` sticks out of the yard, and the nearest place inside it. The drive reaches into the road, so that something as wide as a car is on one or the other all the way. */
export function keepOnYard(p: Point, radius: number) {
  const at = toCafe(p);
  let best = { over: Infinity, spot: p };
  for (const [x0, z0, x1, z1] of LANES) {
    const x = Math.max(x0 + radius, Math.min(x1 - radius, at.x));
    const z = Math.max(z0 + radius, Math.min(z1 + (z1 > 8 ? radius : -radius), at.z));
    const over = Math.hypot(x - at.x, z - at.z);
    if (over < best.over) best = { over, spot: fromCafe(x, z) };
  }
  return best;
}
export const inYard = (p: Point) => within(toCafe(p), YARD) && keepOnYard(p, 0).over === 0;
/** Where the player's car waits: along the shop, nose out. */
export const carBay = () => ({ ...fromCafe(7.5, -8.95), heading: -Math.PI / 2 });
/** Where players come into town: on the yard between the shop and the bays, looking at their car and their motorbike. A few places, so that not everybody stands in one. */
export const MOST_ARRIVALS = 8;
export const arrival = (n: number) => ({ ...fromCafe(8.4 + (n % 4) * 1.7, 2.2 - Math.floor((n % MOST_ARRIVALS) / 4) * 1.6), heading: -0.35 });
/** The free bay nearest to the street. */
export const freeBay = () => ({ ...fromCafe(17, -0.2), heading: -Math.PI / 2 });

// ---- On foot ----

export const inHall = (p: Point) => within(toCafe(p), [HALL.left, HALL.back, HALL.right, HALL.front]);
/** Height of the floor above the pavement. */
export function cafeFloor(p: Point): number {
  const at = toCafe(p);
  if (within(at, [HALL.left, HALL.back, HALL.right, HALL.terrace])) return 0.12;
  return within(at, GARDEN) || within(at, YARD) ? 0.02 : 0;
}
/** In front of the till. */
export const orderSpot = () => ({ ...fromCafe(-3.5, -9.35), heading: 0 });
/** Standing room along the bar. */
export const atCounter = (p: Point) => within(toCafe(p), [-6.6, -10.5, 1.3, -8.1]);
