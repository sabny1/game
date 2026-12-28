// The houses that the property office sells, and what each of them is worth. Which house has
// which number is also written into the contract, so a number never changes: new houses go to
// the end of their list. Nothing in the heritage kampung is for sale: the owner wants it so. Prices follow the ground, the size of the house and the street.
import { fromHome, HOME } from "../game/home.ts";
import { PHOTO_HOUSES } from "../game/photo-houses.ts";
import type { Point } from "../game/roads.ts";

export interface Home {
  id: number;
  title: string;
  area: Area;
  /** Square metres of ground, and of all floors together. */
  land: number;
  built: number;
  floors: number;
  /** Whole coins. The contract has the last word. */
  price: number;
  /** Before the gate, looking at the house. */
  x: number;
  z: number;
  heading: number;
  /** Where the owner's plate hangs, and which way it looks. */
  plate: Point & { facing: number };
  /** The front of the house itself, from corner to corner. */
  front?: readonly [Point, Point];
}

/** What a square metre is worth, compared with the boulevard. */
export const AREAS = {
  boulevard: { name: "Jl. Besar Ijen", worth: 1 },
  ijen: { name: "Jl. Ijen", worth: 0.86 },
  puncak: { name: "Jl. Puncak", worth: 0.7 },
  dempo: { name: "Jl. Dempo", worth: 0.74 },
  semeru: { name: "Jl. Semeru", worth: 0.66 },
  tangkuban: { name: "Jl. Tangkuban Perahu", worth: 0.6 },
  bromo: { name: "Jl. Bromo", worth: 0.56 },
  lawu: { name: "Jl. Lawu", worth: 0.52 },
} as const;
export type Area = keyof typeof AREAS;

/** Name on the photograph list, and floors if there is more than one. Shops, offices and landmarks are not for sale. */
type Listed = readonly [name: string, floors?: number];
const LISTED: readonly (readonly [area: Area, first: number, houses: readonly Listed[]])[] = [
  ["boulevard", 1, [
    ["pyramid-house"], ["wide-cream"], ["thatched-house"], ["grey-hip"], ["tree-wall-house"], ["orange-cottage"], ["screen-house"], ["dark-grille-house"],
    ["scallop-gate-house"], ["old-white-low"], ["brown-long-house"], ["tower-villa", 2], ["concrete-fold", 2], ["little-tower-house", 2], ["grey-fence-hips"],
    ["creeper-house", 2], ["mint-gable"], ["cream-tall", 4], ["slant-pillar-house"], ["steep-gable", 2], ["cream-orange-villa", 2], ["orange-hip"],
    ["balcony-cream", 2], ["maroon-long"], ["stepped-wall-house"], ["blue-fence-house"], ["hedge-bungalow"], ["slot-wall-house"], ["joglo-two", 2], ["red-hips"],
    ["porch-gable"], ["white-box-modern", 2],
  ]],
  ["ijen", 41, [
    ["tudor-bungalow"], ["wood-gate-villa", 2], ["long-bungalow"], ["red-gate-house"], ["twin-gable-white"], ["panel-modern", 2], ["cream-post-house"],
    ["green-fence-house"], ["stone-modern", 2], ["picket-hip"], ["brown-bungalow"], ["terrace-mansion", 3], ["grass-hip"],
  ]],
  ["puncak", 61, [["puncak-corner", 2], ["white-rail-house"]]],
  ["dempo", 66, [["dempo-villa", 2], ["dempo-orange"], ["dempo-bungalow"]]],
  ["semeru", 71, [
    ["court-bungalow"], ["cream-balcony-villa", 2], ["louver-house", 2], ["red-gable-house"], ["wide-eave-house", 2], ["corner-bungalow"], ["brown-gate-house"],
    ["red-band-house"], ["two-tone-garage"], ["brown-iron-house"], ["ochre-villa"], ["green-gate-hip"],
  ]],
  ["tangkuban", 91, [["orange-low"], ["green-post-house"]]],
  ["bromo", 96, [
    ["corner-cottage"], ["carved-gate-house", 2], ["small-red-hip"], ["white-gable-bungalow"], ["green-tall-house", 3], ["beige-gate-house"], ["dark-fence-house"],
    ["brown-pair"], ["orange-gable"], ["blue-fence-villa"],
  ]],
  ["lawu", 111, [["lawu-cream"], ["lawu-green-gable"]]],
];
const long = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z);
/** Coins for a square metre of ground, and of floor. */
const [GROUND, FLOOR] = [0.32, 0.62];
/** On top of every price since players start with 200 coins and not 50: a first house is still earned. */
const MORE = 150;
export const worth = (area: Area, land: number, built: number) => MORE + Math.max(60, Math.round(((land * GROUND + built * FLOOR) * AREAS[area].worth) / 5) * 5);

/** The front runs from left to right as seen from the street. `out` metres before it is the gate, `along` it from 0 to 1. */
function place(points: readonly Point[], out: number, along: number) {
  const [a, b, c] = points as [Point, Point, Point];
  const wide = long(a, b);
  const [ux, uz] = [(b.x - a.x) / wide, (b.z - a.z) / wide];
  // Away from the house, which is where the third corner is not.
  const deep = long(b, c);
  const [ox, oz] = [(b.x - c.x) / deep, (b.z - c.z) / deep];
  const spot = (u: number, far: number) => ({ x: a.x + ux * wide * u + ox * far, z: a.z + uz * wide * u + oz * far });
  // `heading` 0 looks along -z.
  const heading = Math.atan2(ox, oz);
  return { wide, deep, stand: { ...spot(along, out + 1.6), heading }, spot, heading };
}

const photo = new Map(PHOTO_HOUSES.map((house) => [house.name, house]));

function fromPhoto(area: Area, id: number, [name, floors = 1]: Listed, number: number): Home {
  const { points, fence, gate } = photo.get(name)!;
  const along = gate ? (gate[0] + gate[1]) / 2 : 0.5;
  const { wide, deep, stand, spot, heading } = place(points, fence, along);
  const [land, built] = [Math.round(wide * (deep + fence + 2)), Math.round(wide * deep * floors)];
  // Beside the gate, on the pillar that is further from the end of the fence.
  const beside = gate ? (gate[0] > 1 - gate[1] ? gate[0] - 0.9 / wide : gate[1] + 0.9 / wide) : 0.2;
  return { id, title: `${AREAS[area].name} ${number}`, area, land, built, floors, price: worth(area, land, built), ...stand, plate: { ...spot(beside, fence + 0.16), facing: heading }, front: [spot(0, 0), spot(1, 0)] };
}

export const HOMES: readonly Home[] = [
  ...LISTED.flatMap(([area, first, houses]) => houses.map((house, i) => fromPhoto(area, first + i, house, i + 1))),
];
/** The house with the pool, inside and out. Never for sale: its deed was given to the owner of the game. */
export const VILLA = 900;
const villa: Home = {
  id: VILLA, title: "Ijen Villa", area: "ijen", land: HOME.halfWidth * HOME.halfDepth * 4, built: 420, floors: 2, price: 0,
  ...fromHome(8.5, 21), heading: HOME.facing, plate: { ...fromHome(4.6, 17.1), facing: HOME.facing },
};
const byId = new Map([...HOMES, villa].map((home) => [home.id, home]));
/** What the cheapest one costs, sold or not. */
export const CHEAPEST = Math.min(...HOMES.map(({ price }) => price));
export const homeOf = (id: number) => byId.get(id);
