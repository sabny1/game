// What became of the empty land between the houses: small parks, ball courts,
// playgrounds and groves. park-sites.json is written by scripts/find-parks.mjs.
import { STATION_PLOTS } from "./stations.ts";
import sites from "./park-sites.json" with { type: "json" };
import type { Point } from "./roads.ts";
import { RING_YARDS } from "./ring.ts";
import { ROW } from "./row.ts";

export type ParkKind = "garden" | "court" | "playground" | "grove";
export interface Park extends Point {
  radius: number;
  /** The entrance lies this way, as local +z. */
  facing: number;
  /** Metres from the middle to where its path meets the street. */
  path: number;
  kind: ParkKind;
}
const KINDS: ParkKind[] = ["garden", "court", "playground", "grove"];
const all: Park[] = (sites as number[][]).map(([x, z, radius, facing, path, kind]) => ({
  x: x!,
  z: z!,
  radius: radius!,
  facing: facing!,
  path: path!,
  kind: KINDS[kind!]!,
}));
const TAKEN = [...ROW.map(({ points }) => points), ...RING_YARDS, ...STATION_PLOTS].map((points) => {
  const [xs, zs] = [points.map(({ x }) => x), points.map(({ z }) => z)];
  return { points, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
});
/** The houses drawn after photographs, and their yards, came later than the parks, and go first. */
export const PARKS = all.filter((park) =>
  !TAKEN.some(({ points, x0, x1, z0, z1 }) =>
    // Most stand far apart, which is quickly seen.
    park.x + park.radius + park.path + 2 > x0 && park.x - park.radius - park.path - 2 < x1 && park.z + park.radius + park.path + 2 > z0 && park.z - park.radius - park.path - 2 < z1 &&
    points.some((a, i) => {
      const b = points[(i + 1) % points.length]!;
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z));
      return Array.from({ length: steps }, (_, k) => [a.x + ((b.x - a.x) * k) / steps, a.z + ((b.z - a.z) * k) / steps] as const).some(([x, z]) => {
        const [dx, dz] = [x - park.x, z - park.z];
        const along = Math.max(0, Math.min(park.path, dx * Math.sin(park.facing) + dz * Math.cos(park.facing)));
        return Math.hypot(dx, dz) < park.radius || Math.hypot(dx - Math.sin(park.facing) * along, dz - Math.cos(park.facing) * along) < 1.5;
      });
    }),
  ),
);

/** From a park's own metres to the town's. */
export function fromPark({ x, z, facing }: Park, right: number, out: number): Point {
  const [cos, sin] = [Math.cos(facing), Math.sin(facing)];
  return { x: x + cos * right + sin * out, z: z - sin * right + cos * out };
}

/** Is this spot in a park, or on the path that leads there? */
export const inPark = (x: number, z: number, room = 0) =>
  PARKS.some((park) => {
    const [dx, dz] = [x - park.x, z - park.z];
    if (Math.abs(dx) > park.path + 4 || Math.abs(dz) > park.path + 4) return false;
    if (Math.hypot(dx, dz) < park.radius + room) return true;
    const out = dx * Math.sin(park.facing) + dz * Math.cos(park.facing);
    const across = dx * Math.cos(park.facing) - dz * Math.sin(park.facing);
    return park.kind !== "grove" && out > 0 && out < park.path + 1 && Math.abs(across) < 1.2 + room;
  });

/** Half the size of the painted court in a park of this radius. */
export const courtSize = (radius: number) => ({ w: Math.min(8, radius * 0.46), l: Math.min(15, radius * 0.78) });

interface Bench extends Point {
  /** It looks this way, as local +z. */
  facing: number;
}
export interface Planting {
  trees: Point[];
  shrubs: Point[];
  lamps: (Point & { heading: number })[];
  benches: Bench[];
}

/** Everything that stands in the parks and is used elsewhere in town too. */
export function plantParks(random: () => number): Planting {
  const [trees, shrubs, lamps, benches]: [Point[], Point[], Planting["lamps"], Bench[]] = [[], [], [], []];
  for (const park of PARKS) {
    const { radius, kind, facing } = park;
    /** Round the middle, starting at the entrance. */
    const at = (angle: number, away: number) => fromPark(park, Math.sin(angle) * away, Math.cos(angle) * away);
    if (kind === "grove") {
      const count = Math.round((radius * radius) / 34);
      for (let k = 0; k < count; k++) {
        const p = at(k * 2.4 + random() * 0.6, Math.sqrt((k + 0.5) / count) * (radius - 1.5));
        (random() < 0.42 ? trees : shrubs).push(p);
      }
      continue;
    }
    const court = kind === "court" && courtSize(radius);
    // Trees stand along the edge, away from the entrance.
    const count = Math.round(radius * 0.55);
    for (let k = 1; k < count; k++) {
      const angle = ((k + (random() - 0.5) * 0.4) / count) * Math.PI * 2;
      // The goals need room.
      if (court && Math.abs(Math.cos(angle)) * (radius - 1.4) > court.l && Math.abs(Math.sin(angle)) < 0.35) continue;
      trees.push(at(angle, radius - 1.4));
    }
    for (let k = 0; k < count; k++) {
      const angle = ((k + 0.5) / count) * Math.PI * 2;
      if (random() < 0.75) shrubs.push(at(angle, radius - 0.7));
    }
    const seats = court
      ? [-1, 1].flatMap((side) => [-0.4, 0.4].map((t) => ({ right: side * (court.w + 1.2), out: court.l * t, turn: side > 0 ? -Math.PI / 2 : Math.PI / 2 })))
      : [0.25, 0.75, 1.25, 1.75].map((t) => {
          const away = radius * RING + 1.5;
          return { right: Math.sin(t * Math.PI) * away, out: Math.cos(t * Math.PI) * away, turn: t * Math.PI + Math.PI };
        });
    for (const { right, out, turn } of seats) benches.push({ ...fromPark(park, right, out), facing: facing + turn });
    const lights = court ? [[court.w + 0.9, court.l * 0.8], [-court.w - 0.9, -court.l * 0.8]] : [[1.5, radius * RING + 1.6], [-1.5, -radius * RING - 1.6]];
    for (const [right, out] of lights) lamps.push({ ...fromPark(park, right!, out!), heading: facing });
  }
  return { trees, shrubs, lamps, benches };
}

/** The round path lies at this share of the radius. */
export const RING = 0.55;
