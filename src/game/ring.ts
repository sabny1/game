// Fences and gates around the Tugu: the city council, two schools, a café and the army's hall.
// Read from street photographs sent by the owner of the project, each with its place and
// direction known, so positions are estimates within a metre or two. docs/tugu.md has the sources.
// scripts/ring-plan.mjs hands the same lines to Blender, so what you see is what you bump into.
interface Point {
  x: number;
  z: number;
}

export type FenceStyle = "council" | "pickets" | "panels" | "slats" | "barracks" | "hall" | "hallUp" | "hallDown";
/** Seen from the street, a fence runs from left to right. */
export interface RingFence {
  style: FenceStyle;
  points: Point[];
}
export interface RingGate extends Point {
  style: "council" | "sma1" | "sma4" | "hall";
  /** Looks at the street. */
  facing: number;
  width: number;
}

const CENTRE = { x: -1.4, z: 1.9 };
/** A place by its distance from the monument and its angle, in degrees. */
export const around = (r: number, degrees: number): Point => {
  const a = (degrees * Math.PI) / 180;
  return { x: CENTRE.x + r * Math.sin(a), z: CENTRE.z + r * Math.cos(a) };
};
/** On the round street, where the rain trees are old and wide. The city hall's side has none. */
export const onRing = ({ x, z }: Point): boolean => {
  const [r, a] = [Math.hypot(x - CENTRE.x, z - CENTRE.z), (Math.atan2(x - CENTRE.x, z - CENTRE.z) * 180) / Math.PI];
  return r > 56 && r < 82 && !(a > 30 && a < 112);
};
const arc = (r: number, from: number, to: number): Point[] => {
  const steps = Math.max(1, Math.round((Math.abs(to - from) * r * Math.PI) / 180 / 4.4));
  return Array.from({ length: steps + 1 }, (_, k) => around(r, from + ((to - from) * k) / steps));
};

/** The council building: its front looks at the Tugu. */
export const COUNCIL = { x: 75.09, z: -68.55, facing: -0.8411 };
const council = (x: number, z: number): Point => {
  const [c, s] = [Math.cos(COUNCIL.facing), Math.sin(COUNCIL.facing)];
  return { x: COUNCIL.x + x * c + z * s, z: COUNCIL.z - x * s + z * c };
};
/** The city hall, seen from its middle: x to the right, z towards the Tugu. */
export const HALL = { x: 108.1, z: 26.3, facing: -1.823 };
export const hall = (x: number, z: number): Point => {
  const [c, s] = [Math.cos(HALL.facing), Math.sin(HALL.facing)];
  return { x: HALL.x + x * c + z * s, z: HALL.z - x * s + z * c };
};
const hallLine = (...points: [number, number][]) => points.map(([x, z]) => hall(x, z));
/** A box in front of the hall, turned by an angle. */
const hallBox = (x: number, z: number, turn: number, wide: number, deep: number) =>
  ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([u, v]) => {
    const [a, b] = [(u * wide) / 2, (v * deep) / 2];
    return hall(x + a * Math.cos(turn) + b * Math.sin(turn), z - a * Math.sin(turn) + b * Math.cos(turn));
  });
/** White rooms for the guards behind the fence, one on each side. */
export const HALL_GUARDS = [
  { x: 31.7, z: 28.7, turn: 0.87, wide: 4.6, deep: 3.2 },
  { x: -35.6, z: 30.2, turn: -1.02, wide: 4.6, deep: 3.2 },
];
export const HALL_BILLBOARD = { x: 37.4, z: 24.1, turn: 0.55, wide: 5.4 };
/** The lawn between the two gates, with a kerb of black and white blocks. */
export const HALL_LAWN: [number, number][] = [[-13.2, 38.1], [-9, 37.2], [-4.5, 36.7], [0, 36.5], [4.5, 36.5], [9, 36.8], [13, 37.5], [13.4, 35.6], [11, 33.6], [5.5, 32.3], [0, 32], [-5.5, 32.4], [-11, 34], [-13.6, 36]];
/** Raised planting at the foot of the wings. */
export const HALL_TERRACES: [number, number][][] = [[[11.6, 19.4], [30.2, 26.5]], [[-32.4, 27.2], [-12, 19.4]]];
/** The round island with the leaning tree, where Jalan Majapahit begins. */
export const HALL_ISLAND = { ...hall(30.1, 36.7), radius: 1.35 };
/** Planter walls of the hotel across the street. */
export const HOTEL_PLANTERS: Point[][] = [hallLine([44.8, 41.5], [43.6, 45], [44, 48.4], [46.4, 50.6], [47.8, 49], [46.2, 47], [46, 45], [46.9, 42.4]), hallLine([52.2, 56], [55.8, 60.4], [57.2, 59.2], [53.6, 54.8])];
/** Old trees that arch over Jalan Majapahit. */
export const HALL_TREES = ([[30.1, 36.7, "rain", 0.62], [48.8, 46.6, "rain", 1.2], [45, 17.6, "rain", 0.78], [53.4, 5.8, "rain", 0.72], [55.3, 24, "rain", 0.8], [64, 12.3, "rain", 0.76], [47.3, 35.6, "rain", 0.7], [55.4, 57.6, "rain", 0.7]] as const).map(([x, z, kind, size]) => ({ ...hall(x, z), kind, size }));

const outline = (...corners: [number, number][]): Point[] => corners.map(([x, z]) => ({ x, z }));
/** The houses, after OpenStreetMap. scripts/blender/ring.py draws them. */
export const RING_HOUSES: Point[][] = [
  // The council, its porch cut to the columns.
  outline([58.2, -64.1], [55.1, -68.1], [56.5, -69.5], [43.8, -79.9], [56.2, -94.4], [64.7, -88], [68.3, -92.6], [71.5, -89.9], [73.5, -92.2], [75, -91.1], [80.6, -97.9], [85.3, -94.1], [91.3, -99.3], [106.1, -82], [100.9, -76.7], [103.8, -70.9], [93.4, -65.1], [96.4, -59.7], [91.5, -56.8], [96.6, -47.7], [79.9, -37.9], [71.6, -51.7], [69.8, -50.4], [69, -51.6], [62.7, -46.4], [51.7, -58.7]),
  outline([-44.5, -91], [-34.3, -99], [-29.4, -92.8], [-25.4, -110.9], [-14.8, -108.6], [-20.4, -83.2], [-34.6, -78.5]),
  outline([-61.8, -114.6], [-40.7, -85.1], [-49.2, -78.9], [-58.3, -91.6], [-71.5, -82], [-62.6, -69.7], [-70.9, -63.7], [-79.7, -76], [-91.8, -92.8], [-83.5, -98.8]),
  outline([-95.9, -45.3], [-93.8, -55.8], [-75.6, -52.1], [-77.7, -41.6]),
  outline([-106.2, -58.7], [-94.8, -56.4], [-97.2, -44.8], [-122, -49.9], [-119.7, -61.4], [-117.1, -60.9], [-110.6, -93.2], [-101.1, -92.6], [-100.6, -86.3]),
  outline([-101, -92.6], [-95.6, -97], [-83.6, -80.6], [-91, -75.2], [-100.6, -86.2]),
  outline([-107.9, -0.2], [-105.6, -11.4], [-101.2, -6.4], [-102.6, 1]),
  outline([-118.6, 5.5], [-116.4, -5], [-110.2, -3.6], [-112.4, 6.8]),
  // The army's hall with its low rooms, and the long house behind it.
  outline([-79.7, 59.1], [-92.1, 36.7], [-95.6, 38.6], [-101.5, 27.9], [-108.5, 31.7], [-121.9, 40.1], [-116.4, 50.1], [-122.4, 53.4], [-110, 75.8]),
  outline([-109.3, 19], [-118.6, 17], [-126.9, 55.9], [-117.6, 57.9]),
  ...HALL_GUARDS.map(({ x, z, turn, wide, deep }) => hallBox(x, z, turn, wide, deep)),
];
/** Along Jalan Kertanegara and Jalan Gajahmada, in metres from where each line starts. */
const kertanegara = (t: number) => council(-39.8 + 0.563 * t, 7.45 + 0.828 * t);
const gajahmada = (t: number) => council(24.7 + 0.434 * t, 38.4 - 0.9 * t);
const west = (t: number): Point => ({ x: -5.2 + 0.2335 * t, z: -72.2 - 0.972 * t });
const suropati = (x: number): Point => ({ x, z: -31.6 + (x + 86) * 0.187 });

const SCHOOL = 79.5;
export const RING_FENCES: RingFence[] = [
  { style: "council", points: [kertanegara(-14), kertanegara(-6), kertanegara(2), kertanegara(10.6)] },
  { style: "council", points: [kertanegara(17.4), kertanegara(23.4), ...arc(75, 146.5, 114), gajahmada(9), gajahmada(18.1)] },
  { style: "council", points: [gajahmada(24.9), gajahmada(30.6), gajahmada(36.2)] },
  { style: "slats", points: [suropati(-126), suropati(-106), suropati(-86), { x: -79.5, z: -30.8 }, around(SCHOOL, 246.6)] },
  { style: "panels", points: arc(SCHOOL, 236.2, 234.6) },
  { style: "panels", points: arc(SCHOOL, 229.4, 211) },
  { style: "pickets", points: arc(SCHOOL, 211, 202) },
  { style: "pickets", points: [...arc(SCHOOL, 197.2, 191.6)] },
  { style: "pickets", points: [around(SCHOOL, 184.8), west(9), west(20), west(31), west(42), west(52)] },
  { style: "barracks", points: arc(75.5, 302, 287.6) },
  { style: "barracks", points: arc(75.5, 282.4, 278) },
  // The city hall: tall panels that sweep up to the gates, a low balustrade beside the streets.
  { style: "hallUp", points: hallLine([13.2, 37.5], [17.4, 38]) },
  { style: "hallDown", points: hallLine([26, 38], [28.4, 35.9]) },
  { style: "hall", points: hallLine([28.4, 35.9], [31.2, 32.9], [36, 27.2], [42, 18.7], [48, 10.2], [54.4, 1.4]) },
  { style: "hall", points: hallLine([-54.6, 1.6], [-48.6, 12.4], [-42.6, 23.2], [-36.8, 33.6], [-33.6, 38.6], [-30, 40.6]) },
  { style: "hallUp", points: hallLine([-30, 40.6], [-26.2, 40.6]) },
  { style: "hallDown", points: hallLine([-17.6, 39.2], [-13.4, 38.2]) },
];
const toCentre = (degrees: number) => (degrees * Math.PI) / 180 + Math.PI;
/** Name walls stand in the line of the fence. */
export const RING_BOARDS = {
  sma4: { ...around(SCHOOL, 241.4), facing: toCentre(241.4), width: 13.6 },
  sma1: { ...around(SCHOOL, 188.2), facing: toCentre(188.2), width: 8.6 },
};
const side = (line: (t: number) => Point, t: number) => {
  const [a, b] = [line(t - 1), line(t + 1)];
  return { ...line(t), facing: Math.atan2(-(b.z - a.z), b.x - a.x) };
};
export const RING_GATES: RingGate[] = [
  { style: "council", ...side(kertanegara, 14), width: 6.8 },
  { style: "council", ...side(gajahmada, 21.5), width: 6.8 },
  { style: "council", ...side(gajahmada, 39.6), width: 6.8 },
  { style: "sma1", ...around(SCHOOL, 199.6), facing: toCentre(199.6), width: 6.4 },
  { style: "sma4", ...around(SCHOOL, 232), facing: toCentre(232), width: 6.9 },
  { style: "hall", ...hall(21.7, 38), facing: HALL.facing, width: 8.6 },
  { style: "hall", ...hall(-21.9, 39.9), facing: HALL.facing - Math.atan2(1.4, 8.6), width: 8.7 },
];
/** Open ground that is paved, not planted. */
export const RING_YARDS: Point[][] = [
  [kertanegara(-14), kertanegara(10.6), kertanegara(23.4), ...arc(75, 146.5, 114), gajahmada(9), gajahmada(24.9), gajahmada(50), council(29.9, -2.1), council(26.9, 16.4), council(-29.3, 15.8), council(-31.6, -3.2)],
  [around(SCHOOL, 246), ...arc(SCHOOL, 236, 204), around(92, 200), around(108, 210), around(100, 224), around(92, 246)],
  [...arc(75.2, 302, 278), { x: -84, z: -5 }, { x: -108, z: -9.5 }, { x: -110, z: 12 }, { x: -96, z: 40 }, { x: -79, z: 59 }],
  // The city hall's forecourt, open to the street at both gates.
  hallLine([54.4, 1.4], [48, 10.2], [42, 18.7], [36, 27.2], [31.2, 32.9], [28.4, 35.9], [26, 38], [26.4, 41.5], [17.6, 41.4], [17.4, 38], [13.4, 37.5], [13.4, 35.6], [11, 33.6], [5.5, 32.3], [0, 32], [-5.5, 32.4], [-11, 34], [-13.4, 36], [-13.4, 38.2], [-17.6, 39.2], [-17.2, 42.5], [-26, 45.1], [-26.2, 40.6], [-30, 40.6], [-33.6, 38.6], [-36.8, 33.6], [-42.6, 23.2], [-48.6, 12.4], [-54.6, 1.6], [-46, -2], [-33, 23], [-9, 15], [9, 15], [30, 22.5], [49, -3]),
];
/** Pavers before the hotel, across Jalan Majapahit. */
export const HOTEL_YARD = hallLine([46.5, 41], [44.2, 45], [44.6, 48.6], [51.5, 55], [56.5, 61], [70, 61], [73, 50], [73, 42.5], [60, 39]);
/** Garden tables with umbrellas outside the café. */
export const RING_TABLES: Point[] = [[-94, -5.6], [-90, -1.2], [-95.4, 0.6], [-91.2, 5], [-96.6, 7.2]].map(([x, z]) => ({ x: x!, z: z! }));

/** What stops people and cars, besides the houses. */
export function ringBarriers() {
  const lines = RING_FENCES.flatMap(({ points }) => points.slice(1).map((b, i) => ({ ax: points[i]!.x, az: points[i]!.z, bx: b.x, bz: b.z })));
  const boards = Object.values(RING_BOARDS).map(({ x, z, facing, width }) => {
    const [c, s] = [(Math.cos(facing) * width) / 2, (Math.sin(facing) * width) / 2];
    return { ax: x - c, az: z + s, bx: x + c, bz: z - s };
  });
  const low = [...HALL_TERRACES.map((line) => hallLine(...line)), ...HOTEL_PLANTERS.map((points) => [...points, points[0]!])].flatMap((points) => points.slice(1).map((b, i) => ({ ax: points[i]!.x, az: points[i]!.z, bx: b.x, bz: b.z })));
  return [...lines, ...boards, ...low];
}
/** Gate posts stand at both ends of each gate. */
export const ringPosts = () => [
  ...RING_GATES.flatMap(({ x, z, facing, width }) => [-1, 1].map((k) => ({ x: x + (Math.cos(facing) * width * k) / 2, z: z - (Math.sin(facing) * width * k) / 2, radius: 0.55 }))),
  ...RING_TABLES.map((p) => ({ ...p, radius: 0.55 })),
  HALL_ISLAND,
  ...[-1, 1].map((k) => ({ ...hall(HALL_BILLBOARD.x + k * 1.9 * Math.cos(HALL_BILLBOARD.turn), HALL_BILLBOARD.z - k * 1.9 * Math.sin(HALL_BILLBOARD.turn)), radius: 0.45 })),
  ...HALL_TREES.map(({ x, z, size }) => ({ x, z, radius: 0.75 * size })),
];
