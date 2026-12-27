// The clothes shop: its room as walls and boxes to move around, and the places where
// something can be done. distro-plan.json is written by scripts/blender/distro.py
// together with the model, so what you see is what you bump into.
import plan from "./distro-plan.json" with { type: "json" };
import type { Point } from "./roads.ts";

/** The ground floor of the house named dark-front in row.ts: both ends of its front, as seen from the street. */
const [LEFT, RIGHT] = [{ x: 133.5, z: 506.5 }, { x: 142.6, z: 506.1 }];
/** Middle of the front, and the turn about y that makes z point at the street. */
export const DISTRO = {
  x: (LEFT.x + RIGHT.x) / 2,
  z: (LEFT.z + RIGHT.z) / 2,
  facing: Math.atan2(LEFT.z - RIGHT.z, RIGHT.x - LEFT.x),
};
const [COS, SIN] = [Math.cos(DISTRO.facing), Math.sin(DISTRO.facing)];
type Rect = readonly [x0: number, z0: number, x1: number, z1: number];

/** Everything below is in metres from DISTRO: x to the right as seen from the street, z towards it. */
export const ROOM = { side: 4.35, back: -12.6, front: -0.2, top: 3.42 };
export const FLOOR = 0.12;
/** Clothes hang along z on both sides: which side, and from where to where. */
export const RACKS = [
  { side: -1, z0: -4.85, z1: -2.05 },
  { side: -1, z0: -8.2, z1: -5.4 },
  { side: 1, z0: -4.85, z1: -2.05 },
  { side: 1, z0: -8.2, z1: -5.4 },
] as const;
/** Height of the rails above the pavement, where the hangers hook on. */
export const HOOK = 1.815;
/** In the middle hangs what has a print, one behind the other with its front to the door: where each arm is, and its first and last hanger. */
export const STAND = { arms: [-0.88, 0, 0.88], front: -6.93, back: -7.38 } as const;
const STAND_BOX = [-1.3, -7.5, 1.3, -6.86] as const;
export const PLACES = RACKS.length + STAND.arms.length;
/** Where hanger `k` of `count` of a product is, and how it is turned. The products hang in their order, first on the walls. */
export function hangerAt(product: number, k: number, count: number): { x: number; z: number; turn: number } | null {
  const rack = RACKS[product];
  if (rack) {
    const gap = Math.min(0.13, (rack.z1 - rack.z0) / Math.max(1, count));
    // Nobody hangs things back quite straight.
    return { x: rack.side * (ROOM.side - 0.5), z: (rack.z0 + rack.z1) / 2 + (k - (count - 1) / 2) * gap, turn: (((k * 7) % 5) - 2) * 0.05 + (rack.side > 0 ? 0 : Math.PI) };
  }
  const x = STAND.arms[product - RACKS.length];
  return x === undefined ? null : { x, z: STAND.front + ((STAND.back - STAND.front) * k) / Math.max(1, count - 1), turn: Math.PI + (((k * 7) % 5) - 2) * 0.025 };
}
/** Where one stands to take that hanger off, and which way one looks then, in the room's own directions. */
export function reachFor(product: number, at: { x: number; z: number }): { x: number; z: number; turn: number } {
  const rack = RACKS[product];
  return rack ? { x: rack.side * 3.18, z: at.z, turn: (-rack.side * Math.PI) / 2 } : { x: at.x, z: STAND.front + 0.6, turn: 0 };
}

/** Dress forms in the window. */
export const FORMS = [[-3.5, -0.95], [-2.35, -1.05], [3.5, -0.95]] as const;
export const MIRROR = { x: -ROOM.side + 0.11, z: -9.95, width: 2, height: 2.3 };
/** What the mirror shows: the room and the player, not the whole town. */
export const MIRRORED = 5;
/** The rug in front of the mirror. */
export const RUG = { x: -2.05, z: -9.95 };

export const fromDistro = (x: number, z: number): Point => ({ x: DISTRO.x + x * COS + z * SIN, z: DISTRO.z - x * SIN + z * COS });
export const toDistro = (p: Point): Point => {
  const [dx, dz] = [p.x - DISTRO.x, p.z - DISTRO.z];
  return { x: dx * COS - dz * SIN, z: dx * SIN + dz * COS };
};
const within = ({ x, z }: Point, [x0, z0, x1, z1]: Rect) => x > x0 && x < x1 && z > z0 && z < z1;

export const distroWalls = () =>
  (plan.walls as unknown as Rect[]).map(([x0, z0, x1, z1]) => {
    const [a, b] = [fromDistro(x0, z0), fromDistro(x1, z1)];
    return { ax: a.x, az: a.z, bx: b.x, bz: b.z };
  });
export const DISTRO_BOXES = [...(plan.boxes as unknown as Rect[]), STAND_BOX].map(([x0, z0, x1, z1]) => ({
  ...fromDistro((x0 + x1) / 2, (z0 + z1) / 2),
  heading: DISTRO.facing,
  halfWidth: (x1 - x0) / 2,
  halfLength: (z1 - z0) / 2,
}));

export const inDistro = (p: Point) => within(toDistro(p), [-ROOM.side, ROOM.back, ROOM.side, ROOM.front]);
/** Height of the floor above the pavement, with a step at the door. */
export function distroFloor(p: Point): number {
  const at = toDistro(p);
  if (within(at, [-ROOM.side, ROOM.back, ROOM.side, 0])) return FLOOR;
  return within(at, [-1.15, 0, 1.15, 0.42]) ? FLOOR / 2 : 0;
}

/** Where someone stands to look at themselves, with their back to the mirror, and to pay. */
export const rugSpot = () => ({ ...fromDistro(RUG.x, RUG.z), heading: DISTRO.facing - Math.PI / 2 });
export const tillSpot = () => ({ ...fromDistro(2.5, -9.3), heading: DISTRO.facing });
export const doorSpot = () => fromDistro(0, 0.9);

export type Offer = { at: "rack"; rack: number } | { at: "mirror" } | { at: "till" };
/** What someone standing here can turn to. */
export function offerAt(p: Point): Offer | null {
  if (!inDistro(p)) return null;
  const { x, z } = toDistro(p);
  const rack = RACKS.findIndex(({ side, z0, z1 }) => x * side > 2 && z > z0 - 0.3 && z < z1 + 0.3);
  if (rack >= 0) return { at: "rack", rack };
  if (z > STAND_BOX[3] && z < STAND_BOX[3] + 0.95 && Math.abs(x) < 1.35) return { at: "rack", rack: RACKS.length + (x < -0.44 ? 0 : x > 0.44 ? 2 : 1) };
  if (Math.hypot(x - RUG.x, z - RUG.z) < 1.45) return { at: "mirror" };
  return x > 0.9 && z < -8.5 && z > -10.1 ? { at: "till" } : null;
}
