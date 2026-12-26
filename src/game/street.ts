// What a road carries besides asphalt: barriers down the middle, signs and
// arrows. The barriers were measured from street photographs of Jalan Semeru
// and Jalan Kahuripan (docs/kayutangan.md); the signs follow the map, which
// knows the one-way streets, the lights and the crossings.
import { createPath, CROSSINGS, forward, mainDistance, type Point, type Road, ROADS, roadDistance, SIGNALS } from "./layout.ts";
import type { Stand } from "./kayutangan.ts";
import { SEMERU, WATER_BARRIERS } from "./barriers.ts";

/** Streets whose two halves run the same way with a barrier between them. */
export const isDivided = (road: Pick<Road, "name" | "width">) => road.name === SEMERU && road.width > 12;

export type SignKind = "one-way" | "no-entry" | "no-parking" | "lights-ahead" | "keep-left";
export interface RoadSign extends Stand {
  kind: SignKind;
  /** Height of the middle of the plate. */
  up: number;
}
/** Streets where the photographs show signs against parking. */
const NO_PARKING = /Basuki Rahmat|Kahuripan|Semeru$|Tugu$|Ijen$/;

const beside = (road: Road, d: number, side: 1 | -1, facing: 1 | -1) => {
  const at = road.path.at(d);
  const left = forward(at.heading + Math.PI / 2);
  const out = (road.width / 2 + 0.55) * side;
  // A sign looks back at the people who drive towards it.
  return { x: at.x + left.x * out, z: at.z + left.z * out, facing: at.heading + (facing > 0 ? 0 : Math.PI) };
};

/** Every sign that has room on the pavement. */
export function planSigns(blocked: (x: number, z: number, room: number) => boolean, taken: readonly Point[]): RoadSign[] {
  const signs: RoadSign[] = [];
  const put = (sign: RoadSign, apart: number) => {
    const onPavement = roadDistance(sign.x, sign.z) > 0.25 && mainDistance(sign.x, sign.z) < 1.2;
    if (!onPavement || blocked(sign.x, sign.z, 0.35)) return;
    if (taken.some((p) => Math.hypot(p.x - sign.x, p.z - sign.z) < 0.9)) return;
    if (signs.some((s) => Math.hypot(s.x - sign.x, s.z - sign.z) < (s.kind === sign.kind ? apart : 2.5))) return;
    signs.push(sign);
  };
  const main = ROADS.filter(({ kind, width }) => kind === 0 && width > 6);
  for (const signal of SIGNALS) {
    const back = forward(signal.heading);
    const near = { x: signal.x - back.x * 38, z: signal.z - back.z * 38 };
    const road = main.find((r) => r.path.length > 12 && r.path.points.some((_, i, all) => i + 1 < all.length && segmentGap(near, all[i]!, all[i + 1]!) < 2.5));
    if (!road) continue;
    const left = forward(signal.heading + Math.PI / 2);
    put({ x: near.x + left.x * (road.width / 2 + 0.55), z: near.z + left.z * (road.width / 2 + 0.55), facing: signal.heading, kind: "lights-ahead", up: 2.3 }, 30);
  }
  for (const road of main) {
    const { length } = road.path;
    if (road.oneWay && length > 34) {
      put({ ...beside(road, 9, 1, 1), kind: "one-way", up: 2.3 }, 60);
      put({ ...beside(road, length - 9, -1, -1), kind: "no-entry", up: 2.3 }, 60);
    }
    if (NO_PARKING.test(road.name)) for (let d = 26; d < length - 12; d += 40) put({ ...beside(road, d, d % 80 < 40 ? 1 : -1, d % 80 < 40 || road.oneWay ? 1 : -1), kind: "no-parking", up: 2.25 }, 55);
  }
  // Boards on the two ends of the barriers send people to the left.
  for (const line of WATER_BARRIERS) {
    const path = createPath([...line], false);
    const [a, b] = [path.at(0), path.at(path.length)];
    signs.push({ x: a.x + Math.sin(a.heading) * 1, z: a.z + Math.cos(a.heading) * 1, facing: a.heading, kind: "keep-left", up: 0.62 });
    if (path.length > 30) signs.push({ x: b.x - Math.sin(b.heading) * 1, z: b.z - Math.cos(b.heading) * 1, facing: b.heading + Math.PI, kind: "no-entry", up: 0.62 });
  }
  return signs;
}

function segmentGap(p: Point, a: Point, b: Point) {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
}

/** Arrows on the asphalt, one per lane, wherever a long one-way street begins. */
export function planArrows(lanesOf: (road: Road) => number): Stand[] {
  return ROADS.filter(({ kind, oneWay, width, path }) => kind === 0 && oneWay && width >= 6.4 && path.length > 38).flatMap((road) => {
    const spots = [22, ...(road.path.length > 170 ? [road.path.length / 2] : [])];
    return spots.flatMap((d) => {
      const at = road.path.at(d);
      if (CROSSINGS.some((c) => Math.hypot(c.x - at.x, c.z - at.z) < 7)) return [];
      const right = forward(at.heading - Math.PI / 2);
      const lanes = lanesOf(road);
      return Array.from({ length: lanes }, (_, lane) => {
        const s = ((lane + 0.5) / lanes - 0.5) * road.width;
        return { x: at.x + right.x * s, z: at.z + right.z * s, facing: at.heading };
      });
    });
  });
}
