// Every place to sit in town: benches and stools of the street, the café, the house, the
// workshop. Heights and places are those of the models. Plain data and maths.
import { fromSite, SITE } from "../workshop/place.ts";
import { fromCafe } from "./cafe.ts";
import { fromHome, HOME } from "./home.ts";
import { insideSeats } from "./interiors.ts";
import type { Stand, Thing } from "./kayutangan.ts";
import type { Point } from "./layout.ts";
import type { Spot } from "./spots.ts";
import type { SeatKind } from "./stage.ts";

export interface Seat extends Point {
  /** Whoever sits here looks that way, as a heading. */
  heading: number;
  kind: SeatKind;
  /** Metres from the floor to the top of the seat. */
  high: number;
  storey: number;
  /** Something stands close in front, so one gets in from the side. */
  tucked: boolean;
}
type Row = readonly [x: number, z: number, turn: number, kind: SeatKind, high: number, tucked?: boolean];
const { PI } = Math;

/** Rows are in the own directions of a room. At turn 0 one looks towards +z there. */
const inRoom = (rows: readonly Row[], to: (x: number, z: number) => Point, facing: number, storey = 0): Seat[] =>
  rows.map(([x, z, turn, kind, high, tucked = false]) => ({ ...to(x, z), heading: turn + facing + PI, kind, high, storey, tucked }));

const WALL = -11.5;
const CAFE: Row[] = [
  // Along the terrace.
  [-10.82, 1.45, PI / 2 - 0.1, "chair", 0.49, true], [-9.58, 1.4, -PI / 2 + 0.2, "chair", 0.49, true],
  [-8.22, 1.45, PI / 2 - 0.1, "chair", 0.49, true], [-6.98, 1.4, -PI / 2 + 0.2, "chair", 0.49, true],
  [-1.22, 1.5, PI / 2 + 0.15, "chair", 0.49, true], [0.02, 1.45, -PI / 2, "chair", 0.49, true],
  [1.28, 1.5, PI / 2 + 0.15, "chair", 0.49, true], [2.52, 1.45, -PI / 2, "chair", 0.49, true],
  // The long bench under the brick wall, between its tables as well, and the chairs across.
  ...[-2.2, -3.2, -4.2, -5.2, -6.2, -7.2, -8.2].map((z): Row => [WALL + 0.44, z, PI / 2, "bench", 0.46, true]),
  ...[-2.2, -4.2, -6.2, -8.2].map((z, k): Row => [WALL + 1.78, z + 0.05, -PI / 2 + (k % 2) * 0.2, "chair", 0.49, true]),
  // The big table.
  ...[-5.9, -5, -4.1].flatMap((z): Row[] => [[-8.35, z, PI / 2, "chair", 0.49, true], [-6.75, z + 0.1, -PI / 2, "chair", 0.49, true]]),
  [0.85, -2.7, 0.9, "sofa", 0.43], [2.7, -1.75, -1.9, "sofa", 0.43],
  [-0.4, -7, PI / 2, "chair", 0.49, true], [0.8, -7.05, -PI / 2 + 0.2, "chair", 0.49, true],
];
/** Every cushion of a sofa, as home.py lays them out. */
const sofa = (x: number, z: number, turn: number, cushions: number): Row[] =>
  Array.from({ length: cushions }, (_, k): Row => {
    const u = (k - (cushions - 1) / 2) * 0.86;
    return [x + Math.cos(turn) * u + Math.sin(turn) * 0.1, z - Math.sin(turn) * u + Math.cos(turn) * 0.1, turn, "sofa", 0.45];
  });
/** On the edge of a bed, on either side. */
const bed = (x: number, z: number, wide: number): Row[] => [[x - wide / 2 + 0.12, z, -PI / 2, "bed", 0.55], [x + wide / 2 - 0.12, z, PI / 2, "bed", 0.55]];
const DOWNSTAIRS: Row[] = [
  ...sofa(-7.3, 1.35, PI, 4),
  [-9.6, -2.3, 0.6, "sofa", 0.48], [-5, -2.5, -0.5, "sofa", 0.48],
  ...[0.35, 1.2, 2.05].flatMap((x): Row[] => [[x, -2.62, PI, "chair", 0.47, true], [x, -4.18, 0, "chair", 0.47, true]]),
  ...[7.6, 8.4, 9.2].map((x): Row => [x, -1.75, PI, "stool", 0.68, true]),
  ...[-8.8, -7.4, -4.4, -3].map((x): Row => [x, -8.05, PI, "lounger", 0.38]),
];
const UPSTAIRS: Row[] = [
  [-10.5, -7.3, 0.35 + PI, "sofa", 0.48], [-8.7, -7.3, -0.35 + PI, "sofa", 0.48],
  ...sofa(-3.3, -4.9, -PI / 2, 1), ...sofa(0.8, 0.75, 0, 2), ...sofa(9.2, -2.65, PI, 2),
  [-0.9, 3.1, PI / 2 + 0.3, "sofa", 0.48], [6.2, 6.3, 2.4, "sofa", 0.48],
  [8.5, -4.55, PI, "chair", 0.51, true],
  ...bed(-7.2, -1.55, 1.9), ...bed(8.8, 2.9, 1.6),
];
const WORKSHOP: Row[] = [[3.3, -1.45, 0.3, "stool", 0.467], [-0.1, -7.5, 0.8, "stool", 0.467], [-3.1, -7.45, 0.2, "stool", 0.467]];

/** What stands in the street with seats of its own, at facing 0. */
const AROUND: Partial<Record<Thing, Row[]>> = {
  stall: [[-0.62, 0.62, PI, "stool", 0.455, true], [0, 0.66, PI, "stool", 0.455, true], [0.6, 0.6, PI, "stool", 0.455, true]],
  table: [0.4, 2.3, 4.4].map((a): Row => [0.72 * Math.cos(a), -0.72 * Math.sin(a), Math.atan2(-Math.cos(a), Math.sin(a)), "stool", 0.41, true]),
  counter: [-0.55, 0, 0.55].map((x): Row => [x, 0.28, PI, "stool", 0.775, true]),
};

/** All of them. `spots` has the benches, because people sit there as well. */
export function planSeats(spots: readonly Pick<Spot, "kind" | "x" | "z" | "facing" | "lift">[], things: Partial<Record<Thing, Stand[]>>): Seat[] {
  const benches = spots.filter(({ kind, lift }) => kind === "sit" && !lift).map(({ x, z, facing }): Seat => ({ x, z, heading: facing + PI, kind: "bench", high: 0.455, storey: 0, tucked: false }));
  const street = Object.entries(AROUND).flatMap(([thing, rows]) =>
    (things[thing as Thing] ?? []).flatMap(({ x, z, facing }) => {
      const [c, s] = [Math.cos(facing), Math.sin(facing)];
      return inRoom(rows, (a, b) => ({ x: x + c * a + s * b, z: z - s * a + c * b }), facing);
    }),
  );
  return [...benches, ...street, ...inRoom(CAFE, fromCafe, 0), ...inRoom(DOWNSTAIRS, fromHome, HOME.facing), ...inRoom(UPSTAIRS, fromHome, HOME.facing, 1), ...inRoom(WORKSHOP, fromSite, SITE.facing), ...insideSeats()];
}

/** Metres from the middle of a seat within which one can sit down. */
const REACH = 1.25;
/** The seat that somebody at `from` means: close by, preferably where they look, and not taken. */
export function seatNear(seats: readonly Seat[], from: Point & { heading: number; storey: number }, taken: (p: Point) => boolean, open: (p: Point) => boolean): Seat | null {
  // A bench is solid itself, so the way to the spot right before it counts as well.
  const long = ({ kind }: Seat) => kind === "lounger" || kind === "bed";
  const front = (seat: Seat) => {
    const out = long(seat) ? 1.35 : 0.55;
    return { x: seat.x - Math.sin(seat.heading) * out, z: seat.z - Math.cos(seat.heading) * out };
  };
  let [best, least]: [Seat | null, number] = [null, Infinity];
  for (const seat of seats) {
    const [dx, dz] = [seat.x - from.x, seat.z - from.z];
    const reach = REACH + (long(seat) ? 0.55 : 0);
    if (Math.abs(dx) > reach || Math.abs(dz) > reach || seat.storey !== from.storey) continue;
    const far = Math.hypot(dx, dz);
    const cost = far - (0.45 * (-dx * Math.sin(from.heading) - dz * Math.cos(from.heading))) / (far || 1);
    if (far > reach || cost >= least || taken(seat) || !(open(seat) || open(front(seat)))) continue;
    [best, least] = [seat, cost];
  }
  return best;
}
