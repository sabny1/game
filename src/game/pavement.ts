// The pavement beside main roads: a band of slabs that follows the kerb. Where land
// runs out, such as on the tip between two streets, the bands from both sides meet in
// the middle instead of lying across each other.
import type { Point } from "./roads.ts";

/** Width of the kerb stones, and how far the slabs reach from the edge of the road. */
export const LIP = 0.22;
export const DEEP = 2.9;
const CELL = 12;

/** Metres to the nearest of all kerbs, up to a cell away. */
export function kerbDistance(kerbs: readonly (readonly Point[])[]) {
  const cells = new Map<string, [Point, Point][]>();
  for (const loop of kerbs) {
    loop.forEach((a, i) => {
      const b = loop[(i + 1) % loop.length]!;
      const [x0, x1] = [Math.min(a.x, b.x) - CELL / 2, Math.max(a.x, b.x) + CELL / 2];
      const [z0, z1] = [Math.min(a.z, b.z) - CELL / 2, Math.max(a.z, b.z) + CELL / 2];
      for (let u = Math.floor(x0 / CELL); u <= Math.floor(x1 / CELL); u++) {
        for (let v = Math.floor(z0 / CELL); v <= Math.floor(z1 / CELL); v++) {
          const key = `${u},${v}`;
          const list = cells.get(key);
          if (list) list.push([a, b]);
          else cells.set(key, [[a, b]]);
        }
      }
    });
  }
  return (x: number, z: number): number => {
    let best = CELL / 2;
    for (const [a, b] of cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) ?? []) {
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.min(best, Math.hypot(a.x + dx * t - x, a.z + dz * t - z));
    }
    return best;
  };
}

/** One edge across the band: where it starts and ends, and metres along and away from the kerb. */
export interface Rib {
  inner: Point;
  outer: Point;
  along: number;
  deep: number;
}

/** Pieces of pavement, each between two ribs. `wanted` says whether a stretch of kerb has one. */
export function planPavement(kerbs: readonly (readonly Point[])[], wanted: (middle: Point) => boolean, reach = DEEP): [Rib, Rib][] {
  const distance = kerbDistance(kerbs);
  const pieces: [Rib, Rib][] = [];
  const rib = (p: Point, nx: number, nz: number, stretch: number, along: number): Rib => {
    let deep = reach;
    // As deep as the nearest kerb is still this one.
    while (deep > LIP && distance(p.x + nx * stretch * deep, p.z + nz * stretch * deep) < deep * 0.97) deep = Math.max(LIP, deep - 0.08);
    const at = (v: number) => ({ x: p.x + nx * stretch * v, z: p.z + nz * stretch * v });
    return { inner: at(LIP), outer: at(deep), along, deep };
  };
  for (const loop of kerbs) {
    const points = loop.filter((p, i) => Math.hypot(p.x - loop[(i + 1) % loop.length]!.x, p.z - loop[(i + 1) % loop.length]!.z) > 1e-3);
    const count = points.length;
    const normal = (i: number) => {
      const [a, b] = [points[(i + count) % count]!, points[(i + 1) % count]!];
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      return [-(b.z - a.z) / length, (b.x - a.x) / length] as const;
    };
    const corner = (i: number, along: number) => {
      const [[px, pz], [qx, qz]] = [normal(i - 1), normal(i)];
      const size = Math.hypot(px + qx, pz + qz) || 1;
      // Around a corner the band must reach further to stay equally wide.
      return rib(points[i % count]!, (px + qx) / size, (pz + qz) / size, Math.min(1.5, 2 / Math.max(size, 0.5)), along);
    };
    let along = 0;
    for (let i = 0; i < count; i++) {
      const [a, b] = [points[i]!, points[(i + 1) % count]!];
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      const from = along;
      along += length;
      if (!wanted({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 })) continue;
      const [nx, nz] = normal(i);
      // Long stretches are cut, for a kerb across may come close halfway.
      const steps = Math.ceil(length / 2);
      let last = corner(i, from);
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        const next = k === steps ? corner(i + 1, along) : rib({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, nx, nz, 1, from + length * t);
        if (last.deep > LIP || next.deep > LIP) pieces.push([last, next]);
        last = next;
      }
    }
  }
  return pieces;
}
