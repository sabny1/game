// The houses of Kayutangan that can be seen in 33 street photographs from the owner of
// the project. Each photograph's place and direction are known, so every front could be
// matched to an outline on OpenStreetMap, or to a gap where the map has none yet.
// docs/kayutangan.md lists which photograph shows what. scripts/blender/row.py builds
// them; the game uses the same outlines for walls you cannot walk through.
import { AVENUE_HOUSES, avenueBarriers, avenuePosts } from "./avenue.ts";
import { GAJAH_HOUSES, gajahBarriers, gajahPosts } from "./gajahmada.ts";
import { KAHURIPAN_BOARDS, KAHURIPAN_HOUSES, kahuripanBarriers, kahuripanPosts } from "./kahuripan.ts";
import type { Point } from "./roads.ts";

type Corner = readonly [number, number];
const rise = (from: number, to: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** Opposite the coffee shop the map leaves hardly two metres of pavement, while the
 * photographs show a wide one with benches. There the row stands back, each house as a whole. */
const rear = (x: number) => 5 * rise(-2, 38, x) * (1 - rise(138, 172, x));
/** The owner wants the street itself wider than it is, too: fronts make room for that, and houses get shallower. */
const back = (x: number) => Math.round((rear(x) + 3 * rise(-72, -22, x) * (1 - rise(305, 345, x))) * 10) / 10;
/** Moves something on the western side along with the houses around it. */
const west = <T extends Point>(p: T): T => ({ ...p, z: p.z + back(p.x) });
const standBack = (house: RowHouse): RowHouse => {
  const x = house.points.reduce((sum, p) => sum + p.x, 0) / house.points.length;
  const [front, far] = [Math.min(...house.points.map((p) => p.z)), Math.max(...house.points.map((p) => p.z))];
  // Only the western side: it lies behind the line of the kerb there.
  const line = 526 - Math.max(0, x - 178) * 0.42;
  if (far < line || front < line - 14 || back(x) === 0) return house;
  // Very shallow ones cannot give anything away.
  const gives = far - front > 7 ? back(x) - rear(x) : 0;
  return { ...house, points: house.points.map((p) => ({ x: p.x, z: Math.round((p.z + back(x) - (gives * (p.z - front)) / (far - front)) * 100) / 100 })) };
};
export interface RowHouse {
  name: string;
  /** Goes round the house. The first side is the front, from left to right as seen from the street. */
  points: Point[];
  /** No photograph shows this one: only its place is certain. */
  guess?: boolean;
}

/** A front and how deep the house is. */
function front(name: string, a: Corner, b: Corner, depth: number, guess = false): RowHouse {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [nx, nz] = [((b[1] - a[1]) / long) * depth, (-(b[0] - a[0]) / long) * depth];
  return { name, guess, points: [a, b, [b[0] + nx, b[1] + nz] as const, [a[0] + nx, a[1] + nz] as const].map(([x, z]) => ({ x, z })) };
}
const shape = (name: string, ...corners: Corner[]): RowHouse => ({ name, points: corners.map(([x, z]) => ({ x, z })) });

const HOUSES: RowHouse[] = [
  // The western side, from the church towards Semeru.
  shape("patisserie", [387.5, 438], [365, 430.2], [359.6, 431.4], [355.6, 443.5], [356.5, 455.8], [378.4, 463.8]),
  shape("garden-hall", [350.9, 448.6], [340.6, 441.9], [333.6, 448], [340.8, 452.5], [350.7, 458.6], [355.6, 460]),
  shape("lattice", [315.9, 458.5], [297.8, 477.1], [321.1, 499.9], [330.6, 503.1], [338.6, 494.8], [339.1, 481.3]),
  shape("white-corner", [283, 472.9], [272.8, 482.1], [277, 486.3], [294.6, 495.8], [299.6, 489.1]),
  front("green-mart", [272.6, 482.3], [259.4, 490.3], 11),
  shape("batik", [259.2, 490.4], [248.5, 499], [264.4, 506.8], [269.2, 498.1]),
  front("cladding", [248.4, 499], [241.6, 504.3], 13),
  front("photo-shop", [241.6, 504.3], [235.4, 509.2], 13),
  shape("garden-cafe", [237.6, 513], [229, 517.6], [233, 523.6], [246, 527], [250, 515.5]),
  front("minimart", [226.4, 514.2], [217.4, 518.8], 9),
  front("terracotta", [217.3, 518.8], [209.6, 521.4], 11),
  front("little-yellow", [209.5, 521.4], [202.6, 523.8], 10),
  front("old-white", [202.4, 523.9], [193.7, 526.2], 12),
  front("cream-deco", [193.6, 526.3], [186, 527.3], 8.5),
  shape("breakfast", [185.8, 526.2], [179.8, 526.5], [180, 533], [186, 532.8]),
  shape("hall-office", [179.7, 526.5], [175.9, 526.6], [176, 530.2], [179.8, 530.2]),
  front("old-shop", [175.5, 530.5], [172.5, 530.6], 6.2),
  shape("weathered", [167.5, 528.4], [156.9, 528.5], [155.6, 548.5], [163.4, 549.5]),
  shape("cat", [156.8, 528.5], [150.4, 528.7], [149.8, 544.6], [155.6, 548.4]),
  front("dusk-coffee", [150.3, 528.7], [145.9, 528.6], 15),
  front("cream-flats", [145.7, 528.7], [137.3, 529.3], 13),
  front("brown-shop", [137.2, 529.4], [132.9, 529], 15),
  front("black-shop", [132.8, 529], [128.3, 528.9], 14.5),
  front("gang-tower", [128.2, 528.9], [125.5, 528.8], 14.5),
  front("stone-stall", [126.9, 528.2], [125, 528.2], 9),
  front("plain-deco", [120, 529], [111.9, 529], 12),
  front("maroon-canopy", [111.8, 529], [101, 529], 12),
  front("panel-store", [100.8, 529], [90.3, 529], 14),
  front("lean-to", [90.2, 529], [87.9, 529], 5),
  front("old-coffee", [87.8, 529], [81.8, 529], 11),
  front("palace", [79.8, 532.4], [72.7, 532.4], 13),
  front("castle", [71.8, 529], [63.6, 529], 15),
  front("dark-castle", [63.4, 529], [45.7, 529], 14),
  front("guess-c", [45.4, 529.2], [36.6, 529.2], 12, true),
  front("guess-d", [36.4, 529.2], [27.6, 529.2], 12, true),
  front("grey-stairs", [20, 530.6], [12.6, 530.4], 14),
  front("mural", [8.8, 530.2], [-7.8, 529.9], 11),
  shape("electronics", [-8, 530.1], [-17.5, 529.2], [-19.8, 538.8], [-25.6, 564.1], [-30.3, 579.2], [-17, 581.8]),
  shape("motor-hall", [-20, 538.8], [-46.3, 533.3], [-52.8, 575.9], [-30.3, 579.2], [-25.6, 564.1]),
  shape("grey-bank", [-46.4, 532.9], [-67.8, 528.7], [-73.2, 573.3], [-52.8, 575.9]),
  // Both corners of Semeru, and the hotel behind.
  shape("bank-cafe", [-76.8, 524.6], [-84.6, 521.2], [-88.4, 547], [-80, 547.4]),
  shape("narrow-store", [-84.7, 521.1], [-88.5, 519.9], [-92.2, 547.4], [-88.5, 547]),
  shape("old-corner", [-88.7, 519.9], [-96.4, 519.2], [-99.8, 542.9], [-105.7, 542.2], [-106.4, 548.1], [-92.5, 549.8]),
  // Along Semeru: the southern side, then the northern one.
  front("semeru-worn", [-106.2, 550.3], [-105.5, 564.9], 13),
  shape("semeru-red", [-105.3, 565.1], [-108.1, 581.5], [-94.9, 584], [-87.2, 585.2], [-85.5, 575.1], [-96.5, 573.3], [-95.8, 566.7]),
  shape("semeru-white", [-108.2, 581.7], [-110.2, 594.8], [-97.6, 597.6], [-95, 584.2]),
  shape("semeru-brick", [-106.7, 627.8], [-106.5, 638.2], [-79.7, 638.3], [-80.7, 624.2]),
  front("semeru-green", [-105.4, 638.5], [-104.2, 648.3], 10),
  front("semeru-louvres", [-103.6, 648.6], [-102.6, 658], 14),
  front("semeru-slats", [-102.4, 658.2], [-100.8, 669.5], 10),
  front("semeru-rattan", [-125.7, 573], [-125.5, 568], 12),
  front("semeru-blue", [-126.6, 586], [-125.8, 573.2], 12),
  shape("terrace-corner", [-133, 515.9], [-139.8, 515.1], [-142, 525.3], [-149.1, 561.9], [-125.9, 562.6], [-124.9, 541.6], [-133.1, 541.2]),
  // The hotel stands apart from the café, back from the street behind a forecourt.
  shape("hotel-front", [-145, 525], [-158.2, 522.6], [-159.6, 529.8], [-146.4, 532.2]),
  shape("hotel", [-146.4, 532.2], [-159.6, 529.8], [-161.1, 536.6], [-182.3, 533.3], [-184.8, 547.7], [-169.6, 553.8], [-161, 558.8], [-152, 561.4]),
  shape("tile-house", [-163.6, 519.6], [-181, 516.9], [-183, 530.1], [-165.8, 533.4]),
  // The eastern side, from Kahuripan towards the church.
  shape("mirror-bank", [-175.6, 474.3], [-129.8, 479.9], [-125.9, 451.6], [-171.3, 444.5]),
  shape("kiosk", [-96.6, 496.6], [-92.7, 496.9], [-90.5, 477.3], [-84.9, 477.7], [-80.2, 456.5], [-94.6, 454.7], [-101, 489.7]),
  shape("red-shop", [-92.7, 496.9], [-87.3, 497.6], [-84.9, 477.7], [-90.5, 477.3]),
  shape("black-mesh", [-87.3, 497.6], [-78.4, 498.4], [-77.1, 490.2], [-73.7, 479.1], [-70.5, 451.6], [-78.5, 449.9], [-84.9, 477.7]),
  front("hoarding", [-78.3, 498.4], [-70, 498.9], 13),
  shape("blue-glass", [-68.9, 485.9], [-56.6, 488.2], [-54, 454.9], [-69.4, 453.9], [-71.1, 476.1], [-68.2, 476.4]),
  shape("balconies", [-51.8, 487.2], [-34.6, 488.9], [-32.7, 452.5], [-49.1, 451.7]),
  shape("low-white", [-29.5, 498.4], [-16.2, 499.8], [-15.3, 475.7], [-28.4, 475.5]),
  shape("red-stripe", [97.5, 505.6], [105.6, 505.3], [105, 476.2], [105.9, 464.2], [97.6, 461.2], [96.4, 479.8]),
  front("grey-deco", [113.1, 507.5], [118.9, 507.2], 13),
  front("breeze-cafe", [119, 507.2], [125, 506.9], 13),
  front("steel-shutter", [125.1, 506.9], [133.4, 506.5], 13),
  front("dark-front", [133.5, 506.5], [142.6, 506.1], 13, true),
  front("red-front", [142.7, 506.1], [152.2, 505.6], 13),
  shape("stone-front", [155.4, 504.4], [161.4, 504.3], [161.2, 476.8], [154.5, 476.9]),
  shape("yellow-kiosk", [161.5, 504.3], [167.7, 504], [167.1, 482.1], [161.3, 482.2]),
  front("orange-mural", [167.8, 503.9], [174.3, 502.9], 14),
  shape("grey-cube", [174.4, 502.8], [180.2, 501.6], [178, 479.3], [173.6, 479.4]),
  shape("steel-mesh", [180.2, 501.6], [186.3, 500.4], [183.5, 473.9], [177.7, 474.4]),
  shape("teal", [186.3, 500.4], [198.7, 497.3], [191.1, 476.8], [184, 478.5]),
  front("balcony-shop", [198.7, 497.3], [204.6, 495], 16),
  front("purple-shop", [204.7, 495], [210.5, 492.4], 16),
  front("noodles", [210.6, 491.8], [218.2, 487.8], 16),
  front("black-bank", [218.3, 487.8], [229.4, 480.9], 17),
  front("arcade", [229.6, 480.8], [246.8, 468.1], 15),
  front("concrete", [246.9, 468], [256.2, 460.4], 14),
  shape("parking-shed", [278.5, 435.4], [284.7, 418.2], [265.4, 411.3], [263, 417.5], [252.8, 413.9], [249.3, 424.8]),
  shape("white-shutters", [289, 419.7], [290.6, 415.1], [270.1, 407.9], [268.5, 412.3]),
  shape("blue-front", [290.6, 415.1], [292.1, 410.5], [271.7, 403.3], [270.1, 407.9]),
  shape("sea-glass", [292.1, 410.5], [293.7, 405.9], [273.3, 398.9], [271.7, 403.3]),
  shape("arcade-hall", [293.7, 405.9], [298.9, 390.4], [278.9, 383.3], [273.3, 398.9]),
  shape("row-end", [298.9, 390.4], [304, 376.1], [284.1, 369.1], [278.9, 383.3]),
  ...KAHURIPAN_HOUSES,
  ...GAJAH_HOUSES,
  ...AVENUE_HOUSES,
];
export const ROW: RowHouse[] = HOUSES.map(standBack);

/** The footbridge over the street: its two stairs stand on the pavements. */
export const BRIDGE = { from: { x: 277.4, z: 441.6 }, to: { x: 298.6, z: 460.6 } };
/** A garden wall painted with black panels, beside the empty plot. */
export const PANEL_WALL: Point[] = [{ x: 256.4, z: 460.2 }, { x: 263, z: 453.4 }, { x: 268.6, z: 446.6 }];
/** Painted boards that close an empty plot beside the old coffee house. */
export const HOARDING: Point[] = [{ x: 81.7, z: 529.2 }, { x: 78.8, z: 529.2 }, { x: 72.5, z: 529 }].map(west);
/** The white wall of the garden restaurant. */
export const WHITE_WALL: Point[] = [{ x: 359.4, z: 431.8 }, { x: 351.6, z: 436.6 }];
/** The low white wall between the café on the corner and the hotel. */
export const HOTEL_GAP: Point[] = [{ x: -142.9, z: 530.6 }, { x: -146.2, z: 531.2 }];
/** The grey wall between the hotel's drive and the house with the tiled roof. */
export const DRIVE_WALL: Point[] = [{ x: -160.4, z: 522.4 }, { x: -161.8, z: 514.4 }, { x: -181.6, z: 511.4 }];
/** The hedge in front of the hotel. */
const HEDGE = [{ x: -145.2, z: 515.6, radius: 0.8 }, { x: -146.7, z: 515.3, radius: 0.8 }, { x: -148.2, z: 515, radius: 0.8 }];
/** Signs on tall posts, looking along the street. `art` names a picture. */
export const BOARDS = [
  { x: 231.6, z: 511.4, facing: 2.09, width: 4.6, height: 8, foot: 8.4, art: "ad-kopi" },
  { x: 202, z: 522.6, facing: 1.94, width: 3.6, height: 8, foot: 5, art: "ad-film" },
  { x: 175, z: 525.8, facing: 1.79, width: 4, height: 8, foot: 6.6, art: "ad-mi" },
  { x: 151, z: 528, facing: 1.69, width: 5.4, height: 4, foot: 9.4, art: "ad-sabun" },
  { x: 141.6, z: 527.4, facing: 1.69, width: 3.6, height: 6.4, foot: 6, art: "ad-ruang" },
  { x: -8.4, z: 528.6, facing: 1.64, width: 4.6, height: 8, foot: 8.6, art: "ad-pasar" },
  { x: -90.6, z: 518.4, facing: 1.86, width: 4.2, height: 8, foot: 9.6, art: "ad-malam" },
  { x: -156, z: 510, facing: 1.82, width: 8.6, height: 7, foot: 9, art: "ad-sewa" },
  { x: 307.6, z: 396.6, facing: 0.88, width: 6.2, height: 3.4, foot: 5.2, art: "ad-selamat" },
].map(west).concat(KAHURIPAN_BOARDS);

/** The other two ways into the kampung, with a name over each: beside the gate of Gang 4, and at Gang 6. */
export const WAYS = [
  { from: { x: 178.6, z: 531.6 }, to: { x: 175.7, z: 531.6 }, art: "gate-gg4", arched: true },
  { from: { x: 124.7, z: 529.2 }, to: { x: 120.9, z: 530.2 }, art: "gate-gg6", arched: false },
].map((way) => ({ ...way, from: west(way.from), to: west(way.to) }));

/** A round bed of flowers in the middle of the junction with Semeru. */
export const PLANTER = { x: -111.4, z: 506.4, radius: 2.3 };

const inwards = (points: readonly Point[]) => points.slice(1).map((b, i) => ({ ax: points[i]!.x, az: points[i]!.z, bx: b.x, bz: b.z }));
/** What stops people and cars, besides the houses. */
export const rowBarriers = () => [...[PANEL_WALL, HOARDING, WHITE_WALL, HOTEL_GAP, DRIVE_WALL].flatMap(inwards), ...kahuripanBarriers(), ...gajahBarriers(), ...avenueBarriers()];
export const rowPosts = () => [...BOARDS.map(({ x, z }) => ({ x, z, radius: 0.45 })), { ...BRIDGE.from, radius: 0.7 }, { ...BRIDGE.to, radius: 0.7 }, PLANTER, ...HEDGE, ...kahuripanPosts(), ...gajahPosts(), ...avenuePosts()];
