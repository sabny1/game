// Jalan Kahuripan, from Kayutangan down to the bridge over the Brantas and up to the
// Tugu, after 28 street photographs from the owner of the project (docs/kayutangan.md).
// Houses keep their OpenStreetMap outline; walls, fences, towers and the minaret were
// measured from the photographs. scripts/blender/kahuripan.py builds all of it.
// No imports from layout.ts, which needs these outlines itself.
import type { Point } from "./roads.ts";

type Corner = readonly [number, number];
const line = (...corners: Corner[]): Point[] => corners.map(([x, z]) => ({ x, z }));

/** The first side is the front, from left to right as seen from the street. */
export const KAHURIPAN_HOUSES = [
  { name: "mosque", points: line([-117.3, 308.8], [-101, 285.2], [-96.9, 277.8], [-103.7, 273.7], [-118.1, 267.5], [-125, 263.6], [-141.6, 293.9]) },
  { name: "mosque-porch", points: line([-94.6, 272.4], [-118, 262.6], [-119.8, 267], [-104.2, 274], [-103.7, 273.7], [-96.9, 277.8]) },
  { name: "mosque-school", points: line([-100.4, 315.8], [-107.5, 303.6], [-117.4, 309.4], [-110.3, 321.7]) },
  { name: "school-white", points: line([-97.3, 341.1], [-91.3, 329.7], [-99, 325.2], [-107.3, 340]) },
  { name: "school-green", points: line([-110.4, 338.4], [-105.9, 328.3], [-120.4, 321.8], [-124.9, 331.8]) },
  { name: "kodim", points: line([-50.5, 241.5], [-55.5, 261.5], [-43.9, 264.4], [-38.9, 244.4]) },
];
/** Houses on the map where the photographs show the army's gate, and part of the mosque's porch. */
export const KAHURIPAN_GONE = [{ x: -53.3, z: 219.2, radius: 4 }, { x: -127.5, z: 268.7, radius: 4 }];

export const MINARET = { x: -91.7, z: 279.3, radius: 2.3 };

/** Middle of the road from where its halves meet, and how far the kerbs are from it since the street was widened for the race nights. */
const MIDDLE: Corner[] = [[-94.6, 412.8], [-86.6, 383.8], [-82.7, 329.5], [-81, 311.5], [-76.2, 271.1], [-74.7, 261.1], [-50.1, 174.1]];
const half = (z: number) => (z > 383.8 ? 4.5 : z > 332 ? 5.3 : z > 311.5 ? 5.85 : 6);
/** A spot so many metres from the kerb: `side` 1 is north, on the left on the way to the Tugu. */
function beside(z: number, side: 1 | -1, out: number): Point {
  const k = Math.max(0, MIDDLE.findIndex((p, i) => i + 1 < MIDDLE.length && z <= p[1] && z >= MIDDLE[i + 1]![1]));
  const [a, b] = [MIDDLE[k]!, MIDDLE[k + 1]!];
  const t = (a[1] - z) / (a[1] - b[1]);
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [nx, nz] = [((b[1] - a[1]) / long) * side, (-(b[0] - a[0]) / long) * side];
  const far = half(z) + out;
  return { x: a[0] + (b[0] - a[0]) * t + nx * far, z: z + nz * far };
}
const run = (from: number, to: number, side: 1 | -1, out: number, step = 12) => {
  const n = Math.max(1, Math.round(Math.abs(to - from) / step));
  return Array.from({ length: n + 1 }, (_, i) => beside(from + ((to - from) * i) / n, side, out));
};

/** Stone parapets of the bridge, and the lamp towers at its ends. */
export const PARAPETS: Point[][] = [run(377, 337.6, 1, 1.15, 40), run(338.2, 377, -1, 1.15, 40)];
export const TOWERS: Point[] = [beside(363.4, 1, 1.2), beside(337.6, 1, 1.2), beside(363.4, -1, 1.2), beside(337.6, -1, 1.2)];
/** Walls of the mosque: along the street, then round the corner with its name on top. */
export const MOSQUE_WALLS = {
  school: line([-90, 335], [-89.1, 318], [-88, 309.4]),
  yard: line([-86.9, 298.4], [-85.3, 285.6]),
  corner: line([-85.3, 285.6], [-85, 281.6], [-85.7, 277.4], [-87.4, 273.8], [-90.2, 271.4]),
};
/** The gate of the forecourt stands half open between these two. */
export const MOSQUE_GATE = { from: { x: -88, z: 309.4 }, to: { x: -86.9, z: 298.4 } };
/** The district command: its gate, fence and name on a white wall. */
export const KODIM = {
  side: line([-53.6, 212.6], [-55.2, 218.4]),
  gate: { from: { x: -55.4, z: 219.2 }, to: { x: -57.4, z: 225 } },
  left: line([-57.6, 225.8], [-61.4, 238]),
  name: line([-61.4, 238], [-62.9, 243.6]),
  right: line([-62.9, 243.6], [-65.6, 253.6], [-66, 258.6], [-64, 262.6], [-55.5, 267]),
};
/** Green railings on a black foot, on the north side. */
export const RAILINGS: Point[][] = [line([-93, 257.2], [-84, 257.8], [-80.9, 252.8], [-73.8, 227.8]), line([-70.3, 215.4], [-62.3, 187.8])];
/** Pale green concrete balusters along the trees, south of the road. They pass behind the old fig. */
export const BALUSTERS: Point[] = [{ x: -76.6, z: 336.9 }, { x: -73.9, z: 336.3 }, { x: -73.1, z: 333 }, { x: -73.9, z: 329.4 }, ...run(327, 312, -1, 1.15, 16), { x: -71.6, z: 291 }, { x: -68.8, z: 283.4 }];
/** The bank's planted terrace, and the painted garden wall across from it. */
export const TERRACE: Point[] = line([-125.5, 493.4], [-120.6, 488.8], [-112.3, 452]);
export const MURAL_WALL: Point[] = line([-94.4, 454.4], [-89, 428], [-87.9, 414]);

/** On the bridge stand square tubs. Further on, round urns take turns with clipped bushes. */
const edge = [...[331, 328, 325, 322, 319, 316, 313, 296, 293.4, 290.8, 288.2, 285.6].map((z) => beside(z, 1, 0.45)), ...[254.6, 252.2, 249.8, 247.4, 245, 242.6, 240.2].map((z) => beside(z, -1, 0.5))];
export const TUBS: Point[] = [1, -1].flatMap((side) => [373, 367.6, 358, 352.6, 347.2, 341.8].map((z) => beside(z, side as 1 | -1, 0.45)));
export const URNS = edge.filter((_, i) => i % 2 === 0);
export const BUSHES = edge.filter((_, i) => i % 2 === 1);

/** The old fig whose roots run over the pavement, and the green bank of the river behind it. */
export const KAHURIPAN_TREES = [
  { x: -75.7, z: 333.4, kind: "fig", size: 1 },
  { x: -68.5, z: 324, kind: "rain", size: 0.72 },
  { x: -66.5, z: 309, kind: "street", size: 1.15 },
  { x: -65.8, z: 299, kind: "rain", size: 0.7 },
] as const;

/** Lights over the crossing at the army's gate: in the photographs they only blink amber. */
export const PELICAN = [{ ...beside(220.6, 1, 0.5), facing: -0.275 }, { ...beside(217.2, -1, 0.5), facing: Math.PI - 0.275 }];
export const KAHURIPAN_BOARDS = [
  { x: -74.2, z: 322, facing: 0.1, width: 3.2, height: 4.2, foot: 3, art: "ad-konser" },
  { x: -62.2, z: 261.6, facing: -0.9, width: 2.8, height: 4, foot: 1.6, art: "ad-bazar" },
];

const pairs = (points: readonly Point[]) => points.slice(1).map((b, i) => ({ ax: points[i]!.x, az: points[i]!.z, bx: b.x, bz: b.z }));
export const kahuripanBarriers = () =>
  [...PARAPETS, ...Object.values(MOSQUE_WALLS), KODIM.side, KODIM.left, KODIM.name, KODIM.right, ...RAILINGS, BALUSTERS, TERRACE, MURAL_WALL].flatMap(pairs);
export const kahuripanPosts = () => [
  ...TOWERS.map((p) => ({ ...p, radius: 0.7 })),
  ...[...TUBS, ...URNS].map((p) => ({ ...p, radius: 0.36 })),
  ...BUSHES.map((p) => ({ ...p, radius: 0.3 })),
  ...PELICAN.map(({ x, z }) => ({ x, z, radius: 0.2 })),
  ...[KODIM.gate.from, KODIM.gate.to, MOSQUE_GATE.from, MOSQUE_GATE.to].map((p) => ({ ...p, radius: 0.7 })),
  MINARET,
];
/** No trees here: the photographs show the mosque's name and porch in full view. */
export const KAHURIPAN_OPEN = [{ x: -84.5, z: 278, radius: 9 }, { x: -99, z: 266, radius: 8 }, { x: -112, z: 260, radius: 8 }, { x: -60, z: 241, radius: 5 }];
/** On or beside this street? */
export const nearKahuripan = ({ x, z }: Point) => x > -130 && x < -14 && z > 62 && z < 492;
