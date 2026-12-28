// Where the showroom stands on Jalan Brawijaya, what of it stops people, and where each vehicle is.
// Nothing from the game is imported here, because layout.ts keeps this plot free of houses.
import type { Obstacle } from "../game/ride.ts";
import type { Point } from "../game/roads.ts";

export const SHOWROOM_NAME = "Garasi Satu Motors";
/** Middle of the glass front. Metres below: x to the right as seen from the street, z towards it. */
export const SHOWROOM = { x: 30.94, z: 293.91, facing: -0.307 } as const;
const [cos, sin] = [Math.cos(SHOWROOM.facing), Math.sin(SHOWROOM.facing)];
export const fromShowroom = (x: number, z: number): Point => ({ x: SHOWROOM.x + cos * x + sin * z, z: SHOWROOM.z - sin * x + cos * z });
export const toShowroom = (p: Point): Point => {
  const [dx, dz] = [p.x - SHOWROOM.x, p.z - SHOWROOM.z];
  return { x: cos * dx - sin * dz, z: sin * dx + cos * dz };
};

export const HALL = { side: 12, back: -13.7, ceiling: 4.7, top: 5.25, glass: 4.1, door: 1.7, lintel: 2.95 } as const;
/** The hall and the forecourt before it. Nothing else of the town is built or planted here. */
export const SHOWROOM_PLOT = ([[-13, -14], [13, -14], [13, 4], [-13, 4]] as const).map(([x, z]) => fromShowroom(x, z));
export const inShowroom = (p: Point) => {
  const { x, z } = toShowroom(p);
  return Math.abs(x) < HALL.side && z < 0 && z > HALL.back;
};
/** Whether two places are not kept apart by the glass. */
export const sameSide = (a: Point, b: Point) => a.z < 0 === b.z < 0;
/** Before the door, where the green line ends. */
export const showroomDoor = () => fromShowroom(0, 2.2);

export interface Stand {
  x: number;
  z: number;
  /** Direction of its nose in the hall's own metres: 0 looks away from the street. */
  turn: number;
}
/** Up to eight cars in a row that looks at the door, from left to right, and two more outside. */
export function carStands(count: number): Stand[] {
  const inside = Math.min(count, 8);
  const gap = Math.min(3.3, 22.4 / inside);
  const row = Array.from({ length: inside }, (_, i) => ({ x: (i - (inside - 1) / 2) * gap, z: -10.8, turn: Math.PI + (gap > 3 ? 0.25 : 0.12) }));
  // On both sides of the door, where the whole street sees them.
  return [...row, { x: 7.6, z: 2, turn: Math.PI / 2 }, { x: -7.6, z: 2, turn: -Math.PI / 2 }].slice(0, count);
}
/** Motorbikes look into the hall, the cheapest on the left. */
export const bikeStands = (count: number): Stand[] => Array.from({ length: Math.min(count, 11) }, (_, i) => (i < 6 ? { x: -10.2 + i * 1.5, z: -3, turn: -0.6 } : { x: 2.7 + (i - 6) * 1.5, z: -3, turn: 0.6 }));
/** Half the width and length that people keep clear of. */
export const SIZE = { car: [1, 2.3], bike: [0.36, 1.02] } as const;
export const DESK = { x0: 10.3, z0: -4.4, x1: 11, z1: -1.8, high: 1.05 } as const;
export const POTS = [[-11.35, -7.2], [11.35, -7.2], [-2.35, -0.6], [2.35, -0.6]] as const;

const box = (x0: number, z0: number, x1: number, z1: number): Obstacle => ({
  ...fromShowroom((x0 + x1) / 2, (z0 + z1) / 2),
  heading: SHOWROOM.facing,
  halfWidth: (x1 - x0) / 2,
  halfLength: (z1 - z0) / 2,
});
const onStand = (kind: "car" | "bike") => ({ x, z, turn }: Stand): Obstacle => ({ ...fromShowroom(x, z), heading: SHOWROOM.facing + turn, halfWidth: SIZE[kind][0], halfLength: SIZE[kind][1] });

/** Walls, furniture, and the vehicles on their stands. */
export const showroomObstacles = (shown: readonly { one: { kind: "car" | "bike" }; stand: Stand }[]): Obstacle[] => [
  box(-HALL.side - 0.25, HALL.back - 0.25, -HALL.side, 0.1),
  box(HALL.side, HALL.back - 0.25, HALL.side + 0.25, 0.1),
  box(-HALL.side, HALL.back - 0.3, HALL.side, HALL.back + 0.06),
  box(-HALL.side, -0.1, -HALL.door, 0.1),
  box(HALL.door, -0.1, HALL.side, 0.1),
  box(DESK.x0, DESK.z0, DESK.x1, DESK.z1),
  ...POTS.map(([x, z]) => box(x - 0.26, z - 0.26, x + 0.26, z + 0.26)),
  ...shown.map(({ one, stand }) => onStand(one.kind)(stand)),
];

/** How far a place in the hall is from the edge of what stands there. */
export function gapTo({ x, z, turn }: Stand, kind: "car" | "bike", at: Point): number {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const [dx, dz] = [at.x - x, at.z - z];
  return Math.hypot(Math.max(0, Math.abs(c * dx - s * dz) - SIZE[kind][0]), Math.max(0, Math.abs(s * dx + c * dz) - SIZE[kind][1]));
}
