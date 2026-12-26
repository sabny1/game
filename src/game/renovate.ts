// The streets follow the map of Malang; what stands along them does not have to.
// Here most of the old blocks on the main streets make way for white modern ones:
// two to four floors, flat-roofed, with balconies. Which ones is decided once, by each
// building's own numbers, so the town looks the same on every visit.
import type { Building } from "./layout.ts";
import { streetOf } from "./streets.ts";
import type { Quarter } from "./streets.ts";

const areaOf = (b: Building) =>
  Math.abs(b.points.reduce((sum, p, i) => sum + p.x * b.points[(i + 1) % b.points.length]!.z - b.points[(i + 1) % b.points.length]!.x * p.z, 0)) / 2;

/** Of a hundred buildings of each kind on a street, how many are rebuilt. */
const SHARE: Record<Quarter, Partial<Record<Building["style"], number>>> = {
  row: { shop: 72, house: 80, hall: 50, villa: 60 },
  trade: { shop: 78, house: 75, hall: 45, villa: 45 },
  garden: { shop: 70, house: 40, villa: 22 },
  kampung: {},
};

/** Kayutangan keeps its old, low skyline, and most of its old fronts. */
const LOW = /Basuki R/;

/**
 * The only tall buildings, on the largest plots along wide roads: four on Jalan Kawi
 * and one on Jalan Jaksa Agung Suprapto. All stand over 400 metres from the shop.
 */
const TOWERS = [
  { x: -142, z: 1409, floors: 12 },
  { x: 253, z: 948, floors: 9 },
  { x: 0, z: 1229, floors: 10 },
  { x: 288, z: 879, floors: 7 },
  { x: -580, z: 238, floors: 9 },
];

/** `street`: the name of the street that the building looks at. */
export function renovate(b: Building, street: string): Building {
  const tower = TOWERS.find(({ x, z }) => Math.hypot(b.x - x, b.z - z) < 3);
  if (tower) return { ...b, style: "tower", roofs: [], floors: tower.floors };
  if (b.floors > 4) return renovate({ ...b, style: "modern", floors: LOW.test(street) ? 3 : 4 }, street);
  const { quarter } = streetOf(street);
  const front = Math.max(0, ...b.walls.filter((wall) => wall.role === 2 && wall.hidden === 0).map((wall) => wall.length));
  const area = areaOf(b);
  const luck = b.colour % 100;
  if (front === 0) {
    // Behind the main streets a third of the houses has a flat roof by now.
    const flat = b.style === "home" && b.roofs.length > 0 && area > 55 && luck < 34;
    return flat ? { ...b, roofs: [], floors: Math.max(2, b.floors) } : b;
  }
  const already = b.style === "modern";
  if (!already && (front < 4 || luck >= (LOW.test(street) ? 40 : (SHARE[quarter][b.style] ?? 0)))) return b;
  // Two to four floors: high streets here should stay open to the sky.
  const roll = b.sign % 100;
  const floors = Math.max(Math.min(b.floors, 4), quarter === "garden" || area < 90 || roll < (LOW.test(street) ? 70 : 45) ? 2 : LOW.test(street) ? 3 : roll < 85 ? 3 : 4);
  return { ...b, style: "modern", roofs: [], floors };
}
