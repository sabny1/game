// Distances to a street network of thousands of pieces, answered in microseconds.
//
// The map builder and the game share this file, so kerbs drawn ahead of time and
// the edge a rider bumps into are the same line. Pure maths, no data of its own.

export interface Point {
  x: number;
  z: number;
}
/** 0: main road. 1: ordinary street. 2: alley or driveway. */
export type RoadKind = 0 | 1 | 2;

export interface RoadShape {
  points: Point[];
  width: number;
  kind: RoadKind;
}

/** Nothing further from a road than this needs an exact answer. */
export const FAR = 16;
const CELL = 16;

interface Segment {
  road: number;
  ax: number;
  az: number;
  dx: number;
  dz: number;
  inverse: number;
  size: number;
}

export interface RoadMap {
  /** Metres to the nearest kerb: negative on the road, at most FAR off it. */
  distance(x: number, z: number): number;
  /** The direction that leads away from the road fastest. Zero when far away. */
  away(x: number, z: number): Point;
}

const smooth = (from: number, to: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

export function createRoadMap(roads: readonly RoadShape[]): RoadMap {
  const cells = new Map<number, Segment[]>();
  const key = (i: number, j: number) => (i + 4096) * 8192 + j + 4096;
  roads.forEach(({ points, width }, road) => {
    const reach = width / 2 + FAR;
    for (let k = 0; k + 1 < points.length; k++) {
      const a = points[k]!;
      const b = points[k + 1]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const size = Math.hypot(dx, dz);
      if (size < 1e-6) continue;
      const segment: Segment = { road, ax: a.x, az: a.z, dx, dz, inverse: 1 / (size * size), size };
      for (let i = Math.floor((Math.min(a.x, b.x) - reach) / CELL); i <= Math.floor((Math.max(a.x, b.x) + reach) / CELL); i++) {
        for (let j = Math.floor((Math.min(a.z, b.z) - reach) / CELL); j <= Math.floor((Math.max(a.z, b.z) + reach) / CELL); j++) {
          // Leave out squares the slanted segment never comes near.
          const cx = (i + 0.5) * CELL - a.x;
          const cz = (j + 0.5) * CELL - a.z;
          const t = Math.max(0, Math.min(1, (cx * dx + cz * dz) * segment.inverse));
          if (Math.hypot(cx - dx * t, cz - dz * t) > reach + CELL * 0.71) continue;
          const list = cells.get(key(i, j));
          if (list) list.push(segment);
          else cells.set(key(i, j), [segment]);
        }
      }
    }
  });

  // One slot per road close to the question, reused between calls.
  const ids: number[] = [];
  const gaps: number[] = [];
  const dirX: number[] = [];
  const dirZ: number[] = [];

  function distance(x: number, z: number): number {
    const list = cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (!list) return FAR;
    let count = 0;
    let first = 0;
    for (const s of list) {
      const px = x - s.ax;
      const pz = z - s.az;
      const t = Math.max(0, Math.min(1, (px * s.dx + pz * s.dz) * s.inverse));
      const ex = px - s.dx * t;
      const ez = pz - s.dz * t;
      const gap = Math.sqrt(ex * ex + ez * ez) - roads[s.road]!.width / 2;
      let slot = 0;
      while (slot < count && ids[slot] !== s.road) slot++;
      if (slot === count) {
        count++;
        ids[slot] = s.road;
        gaps[slot] = Infinity;
      }
      if (gap < gaps[slot]!) {
        gaps[slot] = gap;
        dirX[slot] = s.dx / s.size;
        dirZ[slot] = s.dz / s.size;
      }
    }
    for (let k = 1; k < count; k++) if (gaps[k]! < gaps[first]!) first = k;
    const nearest = gaps[first]!;
    let result = nearest;
    // Where two streets cross at an angle, their kerbs melt into a round corner.
    for (let k = 0; k < count; k++) {
      if (k === first) continue;
      const angle = Math.abs(dirX[k]! * dirZ[first]! - dirZ[k]! * dirX[first]!);
      const round = Math.min(7, 0.8 * Math.min(roads[ids[k]!]!.width, roads[ids[first]!]!.width)) * smooth(0.2, 0.6, angle);
      const blend = round - (gaps[k]! - nearest);
      if (blend > 0) result = Math.min(result, nearest - (blend * blend) / round / 4);
    }
    return Math.min(FAR, result);
  }

  return {
    distance,
    away(x, z) {
      const e = 0.05;
      const gx = distance(x + e, z) - distance(x - e, z);
      const gz = distance(x, z + e) - distance(x, z - e);
      const size = Math.hypot(gx, gz) || 1;
      return { x: gx / size, z: gz / size };
    },
  };
}
