// Jalan Gajah Mada, from the council on Alun-Alun Tugu to Jalan Sultan Agung: its trees,
// fences and houses. After the owner's 23 photographs and Street View (looked at on
// 26 December 2026, nothing saved from it); outlines from OpenStreetMap. What no picture
// shows is marked "a guess". Every name on a sign is invented. docs/gajahmada.md lists it all.
import type { Point } from "./roads.ts";

/** The middle of the street as it runs in the town. */
const LINE: readonly [number, number][] = [[65, -19], [118, -35], [128, -39], [139, -48], [149, -60], [161, -77], [178, -103], [209, -158]];
export const GAJAH_LONG = LINE.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - LINE[i]![0], z - LINE[i]![1]), 0);
/** A place `d` metres from the round street and `aside` metres from the middle: left is the council's side, right the city hall's. */
export function gajah(d: number, aside: number): Point & { facing: number } {
  let left = d;
  for (let i = 1; ; i++) {
    const [ax, az] = LINE[i - 1]!;
    const [bx, bz] = LINE[i]!;
    const long = Math.hypot(bx - ax, bz - az);
    if (left > long && i < LINE.length - 1) {
      left -= long;
      continue;
    }
    const [ux, uz] = [(bx - ax) / long, (bz - az) / long];
    // Facing the street from this side.
    return { x: ax + ux * left - uz * aside, z: az + uz * left + ux * aside, facing: aside < 0 ? Math.atan2(-uz, ux) : Math.atan2(uz, -ux) };
  }
}

type Tree = Point & { kind: "rain" | "street" | "tall" | "slim" | "fig" | "banyan" | "coco" | "young"; size: number };
const GROWN: Partial<Record<Tree["kind"], number>> = { tall: 1.2, slim: 1.1, street: 1.12 };
const along = (rows: readonly (readonly [d: number, aside: number, kind: Tree["kind"], size: number])[]): Tree[] => rows.map(([d, aside, kind, size]) => ({ x: gajah(d, aside).x, z: gajah(d, aside).z, kind, size: size * (GROWN[kind] ?? 1) }));
const at = (rows: readonly (readonly [x: number, z: number, kind: Tree["kind"], size: number])[]): Tree[] => rows.map(([x, z, kind, size]) => ({ x, z, kind, size }));
/** Their crowns meet over the street, so it lies in shade from end to end. */
export const GAJAH_TREES: Tree[] = [
  // The two old rain trees at the mouth.
  ...at([[77.4, -28.4, "rain", 0.95], [88.6, -20.2, "rain", 0.8]]),
  ...along([
    [41, -5.6, "tall", 0.95], [55, -5.8, "tall", 1.05], [63, -5.6, "slim", 0.92], [73, -6, "tall", 0.98], [84, -6, "street", 1.3], [94, -10.6, "banyan", 1], [106, -6, "tall", 0.94],
    [115, -5.8, "slim", 1], [126, -5.4, "tall", 0.96], [139, -5.4, "rain", 0.78], [151, -6.6, "tall", 1.04], [162, -6.4, "slim", 1.05], [173, -6, "tall", 1], [184, -6, "street", 1.35], [193, -7, "tall", 1.08],
    [48.6, -10.6, "slim", 0.9], [66.5, -10.4, "tall", 0.88], [78.6, -10.8, "tall", 0.92], [100.6, -12, "slim", 1], [111.5, -10.4, "tall", 0.92], [124, -12, "tall", 0.96], [133, -9.4, "street", 1.2], [145, -14.6, "tall", 1], [159, -14, "tall", 1], [170, -12.4, "slim", 1], [181, -13, "tall", 1.02],
    [50, 9.6, "slim", 1.02], [80, 10.8, "street", 1.15], [97, 10.6, "slim", 1], [108, 10.4, "tall", 0.84], [161, 11.4, "slim", 0.95], [184, 11.4, "tall", 0.94], [195, 11.6, "street", 1.3],
    [36, 6.6, "slim", 0.95], [44, 6.4, "tall", 0.96], [54, 7.8, "tall", 1.05], [75, 6.2, "tall", 0.95], [85, 6, "slim", 0.9], [92, 6.2, "tall", 1.02], [103, 6, "street", 1.3], [110, 6, "tall", 0.92],
    [131, 5.6, "street", 1.4], [142, 5.6, "tall", 0.98], [155, 6, "tall", 0.9], [167, 6, "street", 1.25], [178, 6, "tall", 1], [189, 6, "slim", 0.95], [199, 6, "tall", 0.94],
    // Palms in the city hall's garden and in the hotel's.
    [38, 12.5, "coco", 1], [42.5, 11, "coco", 0.72], [47, 12.8, "coco", 1.12], [50.5, 11.2, "coco", 0.62],
    [137, -11, "coco", 0.7], [147, -12.5, "coco", 1.05], [156, -11, "coco", 0.66], [165, -13, "coco", 1.15], [176, -11.5, "coco", 0.7],
    [175, 11, "coco", 0.9],
  ]),
  // The garden on the corner of Jalan Sultan Agung, and the old trees across.
  ...at([[184, -140.5, "tall", 1.3], [176.5, -143.5, "fig", 1.15], [168, -140.6, "slim", 1.2], [181, -132, "tall", 1.1], [160, -144.5, "tall", 1], [224, -161, "rain", 0.86], [237, -179, "rain", 0.82], [193, -163.5, "rain", 0.84], [172, -158.5, "rain", 0.7], [152, -157, "tall", 0.92]]),
];

type Corner = readonly [number, number];
const line = (...corners: Corner[]): Point[] => corners.map(([x, z]) => ({ x, z }));
/** The first side is the front, from left to right as seen from the street. */
export const GAJAH_HOUSES = [
  // The council's side.
  { name: "gm-villa", points: line([110.6, -49.4], [129.8, -53.8], [128.6, -59.3], [131.8, -60.1], [134.5, -60.7], [131, -76.2], [124.5, -74.7], [123, -81], [105.5, -77], [106.9, -71], [105, -70.5], [106.9, -62.1], [103.7, -61.4], [106.2, -50.3], [110.1, -51.2]) },
  { name: "gm-yellow", points: line([116.6, -82.6], [146.1, -77.8], [147.3, -84.7], [117.7, -89.5]) },
  { name: "gm-pink", points: line([135.8, -92.2], [150.6, -89.3], [152.5, -99.5], [140.8, -101.8], [141.1, -103.2], [132.7, -104.8], [131.3, -97.6], [136.7, -96.6]) },
  { name: "gm-hotel", points: line([163.1, -116.8], [161.5, -131.6], [145.4, -129.8], [146.2, -122.6], [144.5, -122.4], [145.1, -117.3], [146.7, -117.5], [147, -115], [148.8, -115.2], [147.7, -109.4], [137.9, -111.3], [137, -106.3], [149.3, -103.9], [149.4, -104.6], [155.4, -103.4], [157.9, -116.3]) },
  // The city hall's side: low offices under one kind of roof, then food stalls and garden houses.
  { name: "gm-office-a", points: line([142.8, -28.3], [135.8, -15.8], [144.5, -10.9], [146.3, -14.2], [148.9, -12.8], [150.7, -16], [155.5, -13.3], [158.8, -19.3], [153.2, -22.4], [150.2, -24]) },
  { name: "gm-office-b", points: line([149.7, -39], [144, -28.9], [149.3, -25.9], [155, -36]) },
  { name: "gm-office-c", points: line([156, -35.3], [150.3, -25.2], [154.2, -23], [159.8, -33.1]) },
  { name: "gm-office-d", points: line([159.7, -50.7], [152.8, -38.4], [157.2, -35.9], [164.1, -48.2]) },
  { name: "gm-office-e", points: line([164.1, -60.8], [159.2, -52], [164.1, -49.2], [169, -58]) },
  { name: "gm-depot", points: line([180.4, -91.5], [170.9, -75.4], [180, -69.9], [182.4, -73.9], [182.5, -68.5], [215.4, -69.3], [215.4, -70.2], [228.6, -70.4], [228.5, -76.2], [225.3, -76.1], [216.6, -82.3], [215, -80], [189.1, -79.2], [189.4, -83.4], [191.8, -81.9], [197.5, -91.5], [190.2, -95.9], [185.7, -88.4]) },
  { name: "gm-grey", points: line([187, -104.5], [184.4, -100.1], [202.3, -89.3], [204.9, -93.7]) },
  { name: "gm-brown", points: line([199.4, -110.4], [194, -101.4], [205.1, -94.7], [210.5, -103.7]) },
  { name: "gm-sheet", points: line([208.1, -126], [199.1, -110.7], [231.5, -91.3], [233.3, -94.2], [243.3, -88.2], [244.5, -90.3], [255.2, -83.9], [261.6, -94.6], [250.9, -101.1], [253.5, -105.4], [241.5, -112.6], [238.6, -107.7]) },
  { name: "gm-white", points: line([216.1, -140.5], [209.3, -129.1], [212.3, -127.3], [211.6, -126.2], [217.8, -122.4], [218.5, -123.6], [227.4, -118.2], [231.7, -125.5], [226, -128.9], [228.5, -133.1]) },
  { name: "gm-balusters", points: line([224.4, -150.9], [219.6, -142.8], [233.2, -134.6], [238, -142.7]) },
  { name: "gm-red", points: line([230, -162], [223.8, -151.7], [241.1, -141.3], [247.3, -151.6]) },
  // Across Jalan Sultan Agung.
  { name: "gm-timber", points: line([182.7, -173.8], [195.1, -179.1], [178.2, -202.4], [170, -198]) },
  { name: "gm-tiles", points: line([169.2, -169.2], [178.4, -172.1], [176.2, -179.3], [175.2, -179], [173.4, -184.9], [172.4, -184.5], [169.4, -194.2], [162.2, -192]) },
  { name: "gm-long", points: line([157.2, -164.8], [168.4, -166.8], [155.4, -212.5], [154, -211.8], [149.9, -217.2], [147, -215.2], [153.2, -164.3]), guess: true },
  { name: "gm-end", points: line([143.1, -166.4], [152, -167.4], [149.3, -193.5], [140.4, -192.6]), guess: true },
];

/** A line beside the street, bending with it. */
function follow(from: number, to: number, aside: number): Point[] {
  let past = 0;
  const bends: number[] = [];
  for (let i = 1; i < LINE.length - 1; i++) {
    past += Math.hypot(LINE[i]![0] - LINE[i - 1]![0], LINE[i]![1] - LINE[i - 1]![1]);
    if (past > from + 0.6 && past < to - 0.6) bends.push(past);
  }
  const middle = (d: number) => {
    const [a, b] = [gajah(d - 0.01, aside), gajah(d + 0.01, aside)];
    return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  };
  return [gajah(from, aside), ...bends.map(middle), gajah(to, aside)].map(({ x, z }) => ({ x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100 }));
}
/** Fences and garden walls. On the city hall's side they run back towards the Tugu, so left stays left as seen from the street. */
export const GAJAH_RUNS = {
  stall: follow(43, 52.6, -8.4),
  villa: follow(55, 69.6, -8.4),
  mesh: follow(69.6, 87.4, -8.4),
  picket: follow(87.4, 99.6, -7.8),
  banners: follow(104.6, 118, -8.2),
  garden: follow(121, 149, -8.4),
  planter: follow(152, 186, -8.2),
  corner: [gajah(188, -8.2), ...line([186.6, -145.8], [182, -147], [172, -145.6], [150, -143.4], [132, -142.2])].map(({ x, z }) => ({ x, z })),
  offices: follow(70.4, 83.4, 7.9).reverse(),
  offices2: follow(88, 111.4, 7.9).reverse(),
  stone: follow(147, 152, 7.9).reverse(),
  stone2: follow(156, 163.4, 7.9).reverse(),
  food: follow(164.6, 170.6, 8).reverse(),
  food2: follow(176, 183.6, 8).reverse(),
  green: [...line([240, -186.6], [227.5, -169.2], [217.6, -155.2]), gajah(188, 8.6)].map(({ x, z }) => ({ x, z })),
  // Along Jalan Sultan Agung.
  brick: line([128, -159.4], [152, -160.2], [165, -161.6], [173, -163]),
};
/** The brown-roofed room at the corner of the city hall's garden. */
export const GAJAH_GUARD = { x: 123.3, z: -25.6, facing: -2.85, half: 1.75 };
/** Tents of the food yard, and bundles of cable poles at the kerb. */
export const GAJAH_TENTS: Point[] = [gajah(168, 11.4), gajah(179.6, 11.6)].map(({ x, z }) => ({ x, z }));
export const GAJAH_POLES: Point[] = [gajah(31, -5.6), gajah(61, -5.4), gajah(145.6, -5.4), gajah(57.4, 5.4), gajah(118.6, -5.2)].map(({ x, z }) => ({ x, z }));

const pairs = (points: readonly Point[]) => points.slice(1).map((b, i) => ({ ax: points[i]!.x, az: points[i]!.z, bx: b.x, bz: b.z }));
export const gajahBarriers = () => {
  const { x, z, facing, half } = GAJAH_GUARD;
  const [c, n] = [Math.cos(facing) * half, Math.sin(facing) * half];
  const room = [[1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]].map(([a, b]) => ({ x: x + a! * c + b! * n, z: z - a! * n + b! * c }));
  return [...Object.values(GAJAH_RUNS), room].flatMap(pairs);
};
export const gajahPosts = () => [...GAJAH_POLES.map((p) => ({ ...p, radius: 0.45 })), ...GAJAH_TENTS.flatMap((p) => [[-1.7, -1.7], [1.7, -1.7], [1.7, 1.7], [-1.7, 1.7]].map(([a, b]) => ({ x: p.x + a!, z: p.z + b!, radius: 0.1 })))];
/** On this street, or between its houses? Nothing grows or stands here by chance. */
export function nearGajah({ x, z }: Point, room = 24) {
  if (x < 72 || x > 250 || z < -190 || z > -8) return false;
  if (x < 215 && z < -128 && x > 140) return true;
  return LINE.slice(1).some(([bx, bz], i) => {
    const [ax, az] = LINE[i]!;
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    return Math.hypot(x - ax - dx * t, z - az - dz * t) < room;
  });
}
