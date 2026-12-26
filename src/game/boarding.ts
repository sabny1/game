// The way into the car, onto the motorbike and onto a chair, and out again. Plain data and maths.
import { CAR } from "./car.ts";
import type { Point } from "./layout.ts";
import type { Seat } from "./seats.ts";
import { besideOf, type Into } from "./stage.ts";
import { TUNE } from "./tuning.ts";

export type Placed = Point & { heading: number };
export interface Board {
  way: "in" | "out";
  into: Into;
  /** From the side that the moves were not made for. */
  flip: boolean;
  /** Onto a chair with something in front of it: from its right, 1, or its left, -1. */
  side: number;
  /** Still walking there: the corners on the way. */
  path: Point[];
  /** Where the vehicle or the chair stands. */
  place: Placed;
  seat: Seat | null;
  /** 0 beside it, 1 sitting. */
  along: number;
}
/** Pace on the way to the door. */
const HURRY = 2.4;

/** From metres to the right of something and behind it, to the town. */
export const fromPlace = ({ x, z, heading }: Placed, right: number, back: number): Point => ({ x: x + Math.cos(heading) * right + Math.sin(heading) * back, z: z - Math.sin(heading) * right + Math.cos(heading) * back });
const toPlace = ({ x, z, heading }: Placed, p: Point): [right: number, back: number] => [(p.x - x) * Math.cos(heading) - (p.z - z) * Math.sin(heading), (p.x - x) * Math.sin(heading) + (p.z - z) * Math.cos(heading)];

/** Where one stands before getting in and after getting out. */
export function standAt(into: Into, place: Placed, flip: boolean, side = 0): Placed {
  const { x, z, yaw } = besideOf(into, flip, side);
  return { ...fromPlace(place, x, z), heading: place.heading + yaw };
}

type Free = (from: Point, to: Point) => boolean;
/** Someone at `from` gets into something. `free` tells whether no wall is in between. */
export function boardFrom(from: Point, into: "car" | "ride", { x, z, heading }: Placed, free: Free = () => true): Board {
  const place = { x, z, heading };
  const board: Board = { way: "in", into, flip: false, side: 0, path: [], place, seat: null, along: 0 };
  const [right, back] = toPlace(place, from);
  if (into === "ride") {
    // The stand is on the left, but whoever comes from the right gets on there.
    const flip = right > 0 && free(from, standAt(into, place, true));
    // In front of it or behind it: round the wheel, not over it.
    const by = flip ? 1 : -1;
    const round = Math.abs(right) < 0.4 && Math.abs(back) > 0.7 ? [fromPlace(place, by * 0.75, Math.sign(back) * 1)] : [];
    return { ...board, flip, path: [...round, standAt(into, place, flip)] };
  }
  // The driver's door is on the right. Whoever stands on the left walks round the shorter end.
  const door = standAt(into, place, false);
  const [out, end] = [CAR.halfWidth + 0.45, CAR.halfLength + 0.4];
  const at = (side: number, along: number) => fromPlace(place, side * out, along * end);
  const ways = [1, -1]
    .map((along) => {
      const corners = right > CAR.halfWidth ? [] : Math.abs(back) > CAR.halfLength ? (Math.sign(back) === along ? [at(1, along)] : [at(-1, -along), at(-1, along), at(1, along)]) : [at(-1, along), at(1, along)];
      const path = [...corners, door];
      const long = path.reduce((sum, p, i) => sum + Math.hypot(p.x - (path[i - 1] ?? from).x, p.z - (path[i - 1] ?? from).z), 0);
      return { path, long, open: path.every((p, i) => free(path[i - 1] ?? from, p)) };
    })
    .filter(({ open }) => open)
    .sort((a, b) => a.long - b.long);
  if (ways[0]) return { ...board, path: ways[0].path };
  // No way round: in on the left, and over to the other seat.
  return { ...board, flip: true, path: [standAt(into, place, true)] };
}
/** Someone who sits in something gets out, on the side given by `flip`. */
export const boardTo = (into: Into, { x, z, heading }: Placed, flip: boolean): Board => ({ way: "out", into, flip, side: 0, path: [], place: { x, z, heading }, seat: null, along: 1 });

/** Someone at `from` sits down. */
export function boardSeat(from: Point, seat: Seat, free: Free = () => true): Board {
  const place = { x: seat.x, z: seat.z, heading: seat.heading };
  const [right] = toPlace(place, from);
  let side = seat.tucked ? Math.sign(right) || 1 : 0;
  if (side && !free(from, standAt("seat", place, false, side)) && free(from, standAt("seat", place, false, -side))) side = -side;
  return { way: "in", into: "seat", flip: false, side, path: [standAt("seat", place, false, side)], place, seat, along: 0 };
}
/** And gets up again, the way they came. */
export const boardUp = (board: Board): Board => ({ ...board, way: "out", path: [], along: 1 });

const lasts = ({ into, way }: Board) => (into === "car" ? TUNE.enterCar : into === "ride" ? TUNE.enterRide : TUNE.sitDown) * (way === "out" ? TUNE.leave : 1);
/** One step. Gives the pace and the way while still walking; null while climbing in or out. */
export function stepBoard(board: Board, me: Point, dt: number): { vx: number; vz: number } | null {
  const next = board.path[0];
  if (next) {
    const [dx, dz] = [next.x - me.x, next.z - me.z];
    const far = Math.hypot(dx, dz);
    if (far > HURRY * dt) return { vx: (dx / far) * HURRY, vz: (dz / far) * HURRY };
    board.path.shift();
    if (board.path.length) return stepBoard(board, me, dt);
  }
  board.along = Math.max(0, Math.min(1, board.along + (board.way === "in" ? dt : -dt) / lasts(board)));
  return null;
}
/** Sitting, or standing beside it again. */
export const isDone = ({ way, along, path }: Board) => !path.length && (way === "in" ? along >= 1 : along <= 0);
