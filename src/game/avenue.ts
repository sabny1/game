// Jalan Ijen with its church, Jalan Semeru with the stadium, Jalan Bromo and the start of
// Jalan Slamet Riyadi, after 616 screenshots of street photographs that the owner of the
// project sent on 27 December 2026. Shapes and colours were read from them, nothing was
// copied; docs/photo-notes.md says what each picture shows. Outlines follow OpenStreetMap,
// straightened. Names on signs are invented. scripts/blender/avenue.py builds all of it.
// No imports from layout.ts, which needs these outlines itself.
import { photoPosts, photoWalls, PHOTO_HOUSES } from "./photo-houses.ts";
import type { Point } from "./roads.ts";
import type { TreeKind } from "./trees.ts";

type Corner = readonly [number, number];
/** A front, from left to right as seen from the street, and how deep the house is. */
function front(name: string, a: Corner, b: Corner, depth: number) {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [nx, nz] = [((b[1] - a[1]) / long) * depth, (-(b[0] - a[0]) / long) * depth];
  return { name, points: ([a, b, [b[0] + nx, b[1] + nz], [a[0] + nx, a[1] + nz]] as const).map(([x, z]): Point => ({ x, z })) };
}

/** The oval of the stadium: its middle, half its length and width, and the way it lies. */
export const STADIUM = { x: -232.5, z: 970, long: 86, wide: 53, turn: 0.1445, power: 2.5 };
/** A place on the oval: `far` is 1 on its outer wall. */
export function oval(angle: number, far = 1): Point {
  const { x, z, long, wide, turn, power } = STADIUM;
  const bend = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / power);
  const [u, w] = [bend(Math.cos(angle)) * long * far, bend(Math.sin(angle)) * wide * far];
  return { x: x + u * Math.cos(turn) - w * Math.sin(turn), z: z + u * Math.sin(turn) + w * Math.cos(turn) };
}

export const AVENUE_HOUSES = [
  front("cathedral", [-1006, 1035.6], [-988.4, 1043.2], 42),
  front("leaning-office", [-1063.5, 1036], [-1040, 1042], 23),
  front("library", [-666.8, 1264.9], [-629.4, 1286.4], 24),
  front("glass-cafe", [-551.4, 1153.1], [-536.5, 1127.7], 15),
  front("cream-villa", [-459, 1020], [-434, 997.5], 22),
  front("green-gifts", [-481, 1113.5], [-490.5, 1129.5], 19),
  front("white-school", [-340, 890.5], [-293, 853], 13),
  front("layered-roof", [-140.4, 723.5], [-144.4, 745], 24),
  front("blue-roof-bank", [-205.7, 746.7], [-187.4, 752.4], 18),
  front("garden-hotel", [-213.5, 778], [-238, 780.5], 17),
  front("red-warung", [-256, 724.7], [-238, 730.4], 18),
  front("gable-shop", [-251.5, 766.1], [-272, 759.5], 18),
  front("brick-church", [-343.5, 731], [-366.5, 723], 21),
  front("balcony-hall", [-393, 716], [-409.5, 710], 12),
  front("curved-white", [-442.2, 706.4], [-462.2, 693.7], 22),
  front("yellow-bank", [-494.4, 670.9], [-508.5, 662.1], 22),
  front("old-complex", [-425, 501.8], [-377.1, 462.5], 13),
  front("drum-corner", [-376.7, 461.6], [-371.9, 444.4], 14),
  front("arch-hotel", [-320.6, 477], [-339.8, 489.8], 20),
  front("tower-office", [-349, 409], [-306, 432], 17),
  front("tower-block", [-309.5, 441], [-295.5, 448], 26),
  front("tile-row", [-234.5, 469.7], [-208, 477.5], 8.4),
  front("tile-row-west", [-287, 452.2], [-269, 457.6], 9),
  front("tile-row-end", [-259, 460], [-248.4, 463.2], 7),
  front("corner-bank", [-291.9, 481.9], [-310.4, 475.9], 12),
  front("glass-wedge", [-440, 515], [-428.2, 506.2], 26),
  front("white-mansion", [-458.5, 512.5], [-451.6, 503.8], 22),
  front("green-glass", [-474.5, 541.5], [-464.5, 534.3], 13),
  front("court-house", [-489.5, 538], [-481.2, 532.8], 6),
  front("balcony-house", [-493.5, 551.7], [-485.5, 547.7], 12),
  front("stair-office", [-410.0, 521.0], [-420.1, 529.2], 17),
  front("scallop-house", [-421.9, 528.6], [-431.9, 536.9], 11),
  front("pink-cafe", [-435.5, 542.7], [-443.3, 548.3], 13),
  front("showroom", [-446.4, 543.6], [-455.4, 550.1], 14),
  front("sofa-shop", [-455.8, 550.4], [-464.8, 556.9], 14),
  front("scroll-shop", [-470.3, 561.8], [-482, 567.6], 14),
  front("tiled-shed", [-508.5, 558.9], [-494.5, 553.7], 8),
  front("oil-workshop", [-498.5, 577.5], [-513.5, 578.5], 9),
  front("raw-tower", [-541.5, 582.5], [-552, 582.5], 15),
  front("blue-stall", [-532.5, 594], [-532.5, 583], 8),
  front("play-school", [-509.5, 589.5], [-509.5, 600], 14),
  front("lantern-house", [-508.5, 602.5], [-508.5, 613], 12),
  front("fin-corner", [-505, 657], [-522, 646], 28),
  front("brick-market", [-576.8, 1218], [-568.7, 1202], 23),
  front("timber-house", [-608.2, 1255.9], [-600.5, 1240], 14),
  front("main-stand", [-287.2, 1032.8], [-198.1, 1045.8], 14),
  ...PHOTO_HOUSES.map(({ name, points }) => ({ name, points })),
  // Stays last: scripts/build-map.mjs keeps the ground around it open.
  { name: "stadium", points: Array.from({ length: 48 }, (_, k) => oval(Math.PI / 2 - (k / 48) * Math.PI * 2)) },
];

/** Houses on the map that the photographs do not show, or show as something of ours that stands a little further on. */
export const AVENUE_GONE = [{ x: -432, z: 531, radius: 7 }, /* behind the workshop */ { x: 166.2, z: 922, radius: 6 }];

/** Moves a line sideways, to its right when positive. */
const beside = (line: readonly Corner[], by: number): Point[] =>
  line.map((p, i) => {
    const [a, b] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { x: p[0] - ((b[1] - a[1]) / long) * by, z: p[1] + ((b[0] - a[0]) / long) * by };
  });
/** A spot every so many metres along a line. */
function spaced(line: readonly Point[], step: number): (Point & { facing: number })[] {
  const out: (Point & { facing: number })[] = [];
  let left = step / 2;
  line.slice(1).forEach((b, i) => {
    const a = line[i]!;
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    for (; left < long; left += step) out.push({ x: a.x + ((b.x - a.x) * left) / long, z: a.z + ((b.z - a.z) * left) / long, facing: Math.atan2(-(b.z - a.z), b.x - a.x) });
    left -= long;
  });
  return out;
}

/** Between the halves of Semeru: concrete a foot high, painted black and white. Open at the side streets. */
export const DIVIDERS: Point[][] = ([
  [[-301, 893], [-336, 921.6], [-369, 952], [-402, 988]],
  [[-416, 1003.5], [-443, 1033.6]],
  [[-452, 1044.6], [-466.6, 1064]],
  [[-489, 1094], [-507, 1125]],
  [[-522, 1150], [-549, 1196]],
] as const).map((line) => line.map(([x, z]) => ({ x, z })));

/** The low blue wall with paintings along the sports fields, beside Semeru's southern half. */
const SOUTH: readonly Corner[] = [[-444, 1038], [-405, 996], [-367, 955], [-338, 926.5]];
export const BLUE_WALL = beside(SOUTH, 9.4);

/** Dark stone balls on short feet along the wide pavements of northern Ijen. */
const NORTHERN: readonly Corner[] = [[-1300, 953], [-1213, 993], [-1120, 1036.5], [-1062, 1063.5]];
export const BALLS = [-10.2, 10.2].flatMap((by) => spaced(beside(NORTHERN, by), 9.5)).filter(({ x, z }) => !(x > -1078 && z < 1062) && !(x > -1218 && x < -1200 && z < 989));

/** The square monument with the copper lotus, in the round garden where Ijen meets Semeru. */
export const LOTUS = { x: -627, z: 1333.5, facing: 1.98 };
/** Gate towers of the college on northern Ijen, pale green, with a name wall between them. */
export const COLLEGE_GATE = { x: -1262, z: 983.6, facing: Math.atan2(-0.42, 0.907) + Math.PI, width: 21 };

/** Gates over two alleys of Jalan Bromo: one with a carved bird, one with a high grey roof. */
export const LANE_GATES = [
  { kind: "bird", x: -378.9, z: 700, facing: Math.atan2(-0.517, 0.856), width: 5.2 },
  { kind: "roof", x: -424.7, z: 705, facing: Math.atan2(0.533, -0.846), width: 4.8 },
];

/** Bronze figures on a stone table, on the grass where Semeru meets Tangkuban Perahu. */
export const MONUMENT = { x: -246.5, z: 866, facing: 2.6 };
/** Billboards on the pavement in front of the stadium, facing the road. */
export const BOARDS = spaced(beside([[-333, 922.5], [-316, 908.5], [-298, 895]], 9.6), 7.5).map((b) => ({ ...b, facing: b.facing + Math.PI }));

/** The first stretch of Slamet Riyadi: green iron sheets before an unfinished building, a wall that
 * dips in arcs, pink pickets, a dark gate before an empty lot, and the gate of a yard. */
const line = (...points: Corner[]): Point[] => points.map(([x, z]) => ({ x, z }));
export const RIYADI = {
  hoarding: line([-369.4, 482.3], [-412.7, 516.2]),
  scallop: line([-426.6, 527.6], [-435.5, 534.9]),
  pickets: line([-436.8, 535.8], [-445.5, 542.4]),
  lot: line([-463.3, 533.2], [-453.3, 526.1]),
  yard: line([-428.2, 506.2], [-425, 501.8]),
  alley: { x: -450.5, z: 524.1, facing: 0.835, width: 4.6 },
  greenwall: line([-532.6, 616], [-532.6, 604.5]),
  plastic: [line([-523, 588], [-522.7, 597]), line([-522.8, 605], [-523.3, 616], [-525, 626])],
  totem: { x: -313.9, z: 473, facing: 2.6 },
  clock: { x: -343, z: 467.7, facing: 0 },
  kiosks: [[-364.6, 489.2], [-360.2, 485.9], [-355.1, 492.2]].map(([x, z]) => ({ x: x!, z: z!, facing: Math.atan2(-0.617, -0.787) })),
};
/** The big old trees that grow along and through that fence. */
export const RIYADI_TREES: { x: number; z: number; kind: TreeKind; size: number }[] = ([
  [-374.3, 483.6, "round", 0.95], [-381.7, 489.8, "rain", 0.66], [-389.2, 495.4, "mahogany", 0.72], [-396.7, 501.4, "rain", 0.6], [-404.7, 507.6, "mahogany", 0.78], [-411.2, 512.6, "round", 0.9],
  [-386.7, 502.6, "bare", 0.8], [-396.7, 513.6, "street", 0.95], [-372.7, 498.6, "bare", 0.75], [-424.3, 523.2, "mahogany", 0.98], [-534.6, 618, "rain", 1.05], [-430.7, 528.6, "young", 0.9], [-447.5, 541.6, "rain", 0.5], [-464.7, 553.8, "mahogany", 0.82], [-481.7, 563.8, "round", 0.8],
] as const).map(([x, z, kind, size]) => ({ x, z, kind, size }));

const pairs = (points: readonly Point[]) => points.slice(1).map((b, i) => ({ ax: points[i]!.x, az: points[i]!.z, bx: b.x, bz: b.z }));
export const avenueBarriers = () => [...DIVIDERS, BLUE_WALL, RIYADI.hoarding, RIYADI.scallop, RIYADI.pickets, RIYADI.lot, RIYADI.yard, RIYADI.greenwall, line([-532.7, 599], [-532.7, 594.3]), ...RIYADI.plastic, ...photoWalls()].flatMap(pairs);
export const avenuePosts = () => [...photoPosts(), ...BALLS.map(({ x, z }) => ({ x, z, radius: 0.35 })), { x: LOTUS.x, z: LOTUS.z, radius: 3.4 }, { x: MONUMENT.x, z: MONUMENT.z, radius: 5.2 }, ...BOARDS.map(({ x, z }) => ({ x, z, radius: 0.5 })), { ...RIYADI.clock, radius: 3 }, { ...RIYADI.totem, radius: 0.5 }, ...RIYADI.kiosks.map(({ x, z }) => ({ x, z, radius: 1.9 })), ...[...LANE_GATES, RIYADI.alley, COLLEGE_GATE].flatMap(({ x, z, facing, width }) => [-0.5, 0.5].map((k) => ({ x: x + Math.cos(facing) * width * k, z: z - Math.sin(facing) * width * k, radius: width > 9 ? 1.2 : 0.35 })))];
