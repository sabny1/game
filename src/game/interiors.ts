// What is behind the front doors of the houses that are for sale, as plain data: three kinds of
// house, each on ground of its own outside the town. The house-*-plan.json files are written by
// scripts/blender/interiors.py together with the models. Every house of a kind looks the same inside.
import family from "./house-family-plan.json" with { type: "json" };
import small from "./house-small-plan.json" with { type: "json" };
import tall from "./house-tall-plan.json" with { type: "json" };
import { type Barriers, createBarriers, CURB_HEIGHT } from "./layout.ts";
import type { Obstacle } from "./ride.ts";
import type { Point } from "./roads.ts";
import type { Seat } from "./seats.ts";

export type InsideKind = "small" | "family" | "tall";
type Line = [number, number, number, number];
interface Plan {
  /** Half the width and half the depth. */
  half: number[];
  /** The front door, which is shut. */
  door: number[];
  /** Downstairs and upstairs. */
  walls: number[][][];
  boxes: number[][][];
  /** x0, top, x1, foot of the stairs, and the height of the upper floor. */
  stair: number[] | null;
  up: number;
  beds: number[][];
  seats: number[][];
  /** x, y, z, width, height, turn, picture, and 1 if it glows. */
  hung: (string | number)[][];
}
export interface Inside extends Point { kind: InsideKind; plan: Plan }

/** East of the museum, a hundred metres apart. */
const EAST = 3600;
export const INSIDES: readonly Inside[] = ([["small", small], ["family", family], ["tall", tall]] as const).map(([kind, plan], i) => ({ kind, plan: plan as Plan, x: EAST, z: i * 100 }));
/** The house around this spot, or null in town. */
export const insideOf = (p: Point): Inside | null => (p.x < EAST - 200 ? null : INSIDES[Math.max(0, Math.min(2, Math.round(p.z / 100)))]!);

/** Which kind a house is: every floor from the street is there inside, and small ones are small. */
export const kindOf = ({ floors, built }: { floors: number; built: number }): InsideKind => (floors > 1 ? "tall" : built < 200 ? "small" : "family");
export const placeOf = (kind: InsideKind) => INSIDES.find((inside) => inside.kind === kind)!;

const FLOOR = 0.12;
const made = new Map<Inside, { walls: Barriers; boxes: Obstacle[] }[]>();
function floors(inside: Inside) {
  const known = made.get(inside);
  if (known) return known;
  const all = inside.plan.walls.map((lines, i) => {
    const walls = createBarriers(4);
    for (const [x0, z0, x1, z1] of lines as Line[]) walls.add({ ax: inside.x + x0, az: inside.z + z0, bx: inside.x + x1, bz: inside.z + z1 });
    const boxes = (inside.plan.boxes[i] as Line[]).map(([x0, z0, x1, z1]) => ({ x: inside.x + (x0 + x1) / 2, z: inside.z + (z0 + z1) / 2, heading: 0, halfWidth: (x1 - x0) / 2, halfLength: (z1 - z0) / 2 }));
    return { walls, boxes };
  });
  made.set(inside, all);
  return all;
}
export const insideWalls = (inside: Inside, storey: number) => floors(inside)[storey]!.walls;
export const insideBoxes = (inside: Inside, storey: number) => floors(inside)[storey]!.boxes;

const onStairs = ({ plan, x, z }: Inside, p: Point) => plan.stair !== null && p.x - x > plan.stair[0]! && p.x - x < plan.stair[2]! + 0.1 && p.z - z > plan.stair[1]! && p.z - z < plan.stair[3]!;
/** The floor somebody is on after a step. It changes half way up, where both plans agree. */
export function insideStorey(inside: Inside, p: Point & { storey?: number }): number {
  if (!onStairs(inside, p)) return p.storey ?? 0;
  return p.z - inside.z < (inside.plan.stair![1]! + inside.plan.stair![3]!) / 2 ? 1 : 0;
}
/** Height of the floor there, or null in town. */
export function insideFloor(p: Point & { storey?: number }): number | null {
  const inside = insideOf(p);
  if (!inside) return null;
  const { stair, up } = inside.plan;
  if (onStairs(inside, p)) return CURB_HEIGHT + FLOOR + ((stair![3]! - (p.z - inside.z)) / (stair![3]! - stair![1]!)) * (up - FLOOR);
  return CURB_HEIGHT + (p.storey ? up : FLOOR);
}

/** Just inside the front door, looking into the house. */
export const entrance = ({ x, z, plan }: Inside) => ({ x: x + plan.door[0]!, z: z + plan.door[1]! - 0.8, heading: 0 });
export const atFrontDoor = (inside: Inside, p: Point & { storey: number }) => !p.storey && Math.hypot(p.x - inside.x - inside.plan.door[0]!, p.z - inside.z - inside.plan.door[1]!) < 1.35;
export const atBed = (inside: Inside, p: Point & { storey: number }) => inside.plan.beds.some(([x, z, storey]) => storey === p.storey && Math.hypot(p.x - inside.x - x!, p.z - inside.z - z!) < 1.95);

/** Sofas and chairs. */
export const insideSeats = (): Seat[] =>
  INSIDES.flatMap(({ x, z, plan }) =>
    plan.seats.map(([sx, sz, turn, storey, high]): Seat => ({ x: x + sx!, z: z + sz!, heading: turn! + Math.PI, kind: high ? "chair" : "sofa", high: high || 0.45, storey: storey!, tucked: Boolean(high) })),
  );
