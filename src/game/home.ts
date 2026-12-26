// The player's own house on Jalan Besar Ijen: where it stands, its rooms as walls and
// boxes to walk around on both floors, and the drive that leads from garage to street.
// home-plan.json is written by scripts/blender/home.py together with the model.
import plan from "./home-plan.json" with { type: "json" };
import type { Point } from "./roads.ts";

/** Middle of the plot. At `facing` 0 the front would look towards +z. */
export const HOME = { x: -733.3, z: 1227.3, facing: -0.58, halfWidth: 13, halfDepth: 17 };

export interface Box extends Point {
  heading: number;
  halfWidth: number;
  halfLength: number;
}
/** Somebody on foot is either downstairs, 0, or upstairs, 1. */
export type Level = Point & { storey?: number };
type Line = [x0: number, z0: number, x1: number, z1: number];

const [cos, sin] = [Math.cos(HOME.facing), Math.sin(HOME.facing)];
export const fromHome = (x: number, z: number): Point => ({ x: HOME.x + cos * x + sin * z, z: HOME.z - sin * x + cos * z });
export const toHome = (p: Point): Point => {
  const [dx, dz] = [p.x - HOME.x, p.z - HOME.z];
  return { x: cos * dx - sin * dz, z: sin * dx + cos * dz };
};
const outline = (corners: [number, number][]) => corners.map(([x, z]) => fromHome(x, z));
/** House, garden and pool together. */
export const HOME_PLOT = outline([[-HOME.halfWidth, -HOME.halfDepth], [HOME.halfWidth, -HOME.halfDepth], [HOME.halfWidth, HOME.halfDepth], [-HOME.halfWidth, HOME.halfDepth]]);
/** The pool in the house's own directions, and as a hole in the ground. */
export const POOL = { x0: -10.3, z0: -15.1, x1: 4.3, z1: -9.7 };
export const HOME_POOL = outline([[POOL.x0, POOL.z0], [POOL.x1, POOL.z0], [POOL.x1, POOL.z1], [POOL.x0, POOL.z1]]);
/** Where trees stand on the front lawn. */
export const HOME_TREES = outline([[-10.2, 12.4], [-5.2, 14.2], [-1.4, 11.2]]);
/** Nothing is planted where cars and people come in. */
export const atGate = (p: Point) => {
  const { x, z } = toHome(p);
  return x > 0.4 && x < 13 && z > 16 && z < 25;
};

const wallsOf = (lines: Line[]) =>
  lines.map(([x0, z0, x1, z1]) => {
    const [a, b] = [fromHome(x0, z0), fromHome(x1, z1)];
    return { ax: a.x, az: a.z, bx: b.x, bz: b.z };
  });
const boxesOf = (list: Line[]): Box[] =>
  list.map(([x0, z0, x1, z1]) => ({
    ...fromHome((x0 + x1) / 2, (z0 + z1) / 2),
    heading: HOME.facing,
    halfWidth: (x1 - x0) / 2,
    halfLength: (z1 - z0) / 2,
  }));
export const homeWalls = () => wallsOf(plan.walls as Line[]);
export const homeBoxes = () => boxesOf(plan.boxes as Line[]);
export const upstairsWalls = () => wallsOf(plan.upWalls as Line[]);
export const upstairsBoxes = () => boxesOf(plan.upBoxes as Line[]);

/** The strip that wheels may use besides the road: garage, drive, and a little of the street. */
const DRIVE = { x0: 5.55, x1: 11.45, z0: 1.4, z1: 22.4 };
/** How far a circle at `p` sticks out of the drive, and the nearest place inside it. */
export function keepOnDrive(p: Point, radius: number) {
  const at = toHome(p);
  const x = Math.max(DRIVE.x0 + radius, Math.min(DRIVE.x1 - radius, at.x));
  const z = Math.max(DRIVE.z0 + radius, Math.min(DRIVE.z1 - radius, at.z));
  return { over: Math.hypot(x - at.x, z - at.z), spot: fromHome(x, z) };
}
export const onDrive = (p: Level) => !p.storey && keepOnDrive(p, 0).over === 0;

const underRoof = ({ x, z }: Point) => Math.abs(x) < 12 && z > -6 && z < (x < 5 ? 5.5 : 7.5);
export const indoors = (p: Point) => underRoof(toHome(p));

const [STAIR_X0, STAIR_TOP, STAIR_X1, STAIR_FOOT] = plan.stair as Line;
const DOWN = 0.12;
const onStairs = ({ x, z }: Point) => x > STAIR_X0 && x < STAIR_X1 + 0.1 && z > STAIR_TOP && z < STAIR_FOOT;
/** The floor somebody is on after a step. The change happens half way up the stairs, where both plans agree. */
export function storeyAt(p: Level): number {
  const at = toHome(p);
  if (onStairs(at)) return at.z < (STAIR_TOP + STAIR_FOOT) / 2 ? 1 : 0;
  return p.storey && at.x > -12.2 && at.x < 12.2 && at.z > -8.6 && at.z < 7.7 ? 1 : 0;
}
/** Height of the floor above the ground around the house. */
export function homeFloor(p: Level): number {
  const at = toHome(p);
  const { x, z } = at;
  if (Math.abs(x) > HOME.halfWidth || z < -HOME.halfDepth || z > HOME.halfDepth) return 0;
  if (onStairs(at)) return DOWN + ((STAIR_FOOT - z) / (STAIR_FOOT - STAIR_TOP)) * (plan.up - DOWN);
  if (p.storey) return plan.up;
  if (x > 5 && z > 0.5) return 0.03;
  if (underRoof(at)) return DOWN;
  if (z < 0) return Math.abs(x) < 12 || z < -6 ? 0.1 : 0.03;
  return x > 0.62 && x < 3.2 ? (z < 7 ? 0.09 : 0.07) : 0.02;
}

/** Where motorbike and car wait, noses to the street, and where the player wakes up: in the living room, with a view of the pool. */
export const garageSpot = () => ({ ...fromHome(6.5, 4.5), heading: HOME.facing + Math.PI });
export const garageBay = () => ({ ...fromHome(9.6, 4.3), heading: HOME.facing + Math.PI });
export const startSpot = () => ({ ...fromHome(-4.6, 3.6), heading: HOME.facing + 0.3 });
