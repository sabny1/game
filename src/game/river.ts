// Rivers lie in a walled channel below the town, and streets and rails cross them on
// bridges. The map only knows a river's line or outline, so its banks are traced here.
import type { Point } from "./roads.ts";

/** Width where the map only has a line. */
const WIDTH = 7;
/** Bridges are this much wider than the road, on either side. */
const PAVEMENT = 2.9;
const RAILBED = 2.6;
/** Metres between the points where the water is measured. */
const CELL = 1;
/** Puddles smaller than this, in square metres, are not worth a bank. */
const LEAST = 14;

export interface Channel {
  /** The bank, with land outside. */
  bank: Point[];
  /** Houses and other land the water flows around. */
  islands: Point[][];
}

interface Site {
  lines: readonly Point[][];
  outlines: readonly Point[][];
  rails: readonly Point[][];
  extent: { x0: number; z0: number; x1: number; z1: number };
  /** Metres to the nearest road, negative on it. */
  roadDistance(x: number, z: number): number;
  /** Does something stand here already? */
  taken(x: number, z: number): boolean;
}

const toSegment = (x: number, z: number, a: Point, b: Point) => {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(a.x + dx * t - x, a.z + dz * t - z);
};
const area = (loop: readonly Point[]) =>
  loop.reduce((sum, p, i) => {
    const q = loop[(i + 1) % loop.length]!;
    return sum + (p.x * q.z - q.x * p.z) / 2;
  }, 0);
const holds = (loop: readonly Point[], x: number, z: number) => {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [a, b] = [loop[i]!, loop[j]!];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
};

/** Drops points that lie on a straight line between their neighbours. */
function simplify(line: Point[], slack: number): Point[] {
  if (line.length < 3) return line;
  const [a, b] = [line[0]!, line[line.length - 1]!];
  let far = 0;
  let most = slack;
  for (let i = 1; i < line.length - 1; i++) {
    const away = toSegment(line[i]!.x, line[i]!.z, a, b);
    if (away > most) [far, most] = [i, away];
  }
  if (!far) return [a, b];
  return [...simplify(line.slice(0, far + 1), slack).slice(0, -1), ...simplify(line.slice(far), slack)];
}

export function traceChannels({ lines, outlines, rails, extent, roadDistance, taken }: Site): Channel[] {
  // How deep in the water each grid point lies, in metres from the bank.
  const columns = Math.ceil((extent.x1 - extent.x0) / CELL);
  const depth = new Map<number, number>();
  const cover = (x0: number, z0: number, x1: number, z1: number, measure: (x: number, z: number) => number) => {
    const [i0, i1] = [Math.max(1, Math.floor((x0 - extent.x0) / CELL)), Math.min(columns - 1, Math.ceil((x1 - extent.x0) / CELL))];
    const [j0, j1] = [Math.max(1, Math.floor((z0 - extent.z0) / CELL)), Math.min(Math.floor((extent.z1 - extent.z0) / CELL) - 1, Math.ceil((z1 - extent.z0) / CELL))];
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const key = j * columns + i;
        const deep = measure(extent.x0 + i * CELL, extent.z0 + j * CELL);
        if (deep > -2 && deep > (depth.get(key) ?? -2)) depth.set(key, deep);
      }
    }
  };
  for (const line of lines) {
    for (let k = 1; k < line.length; k++) {
      const [a, b] = [line[k - 1]!, line[k]!];
      const reach = WIDTH / 2 + 2;
      cover(Math.min(a.x, b.x) - reach, Math.min(a.z, b.z) - reach, Math.max(a.x, b.x) + reach, Math.max(a.z, b.z) + reach, (x, z) => WIDTH / 2 - toSegment(x, z, a, b));
    }
  }
  for (const loop of outlines) {
    const [xs, zs] = [loop.map((p) => p.x), loop.map((p) => p.z)];
    cover(Math.min(...xs) - 2, Math.min(...zs) - 2, Math.max(...xs) + 2, Math.max(...zs) + 2, (x, z) => {
      const away = loop.reduce((least, a, i) => Math.min(least, toSegment(x, z, a, loop[(i + 1) % loop.length]!)), Infinity);
      return holds(loop, x, z) ? away : -away;
    });
  }
  for (const [key, deep] of depth) {
    const x = extent.x0 + (key % columns) * CELL;
    const z = extent.z0 + Math.floor(key / columns) * CELL;
    let least = Math.min(deep, roadDistance(x, z) - PAVEMENT);
    for (const line of rails) for (let k = 1; k < line.length && least > -1; k++) least = Math.min(least, toSegment(x, z, line[k - 1]!, line[k]!) - RAILBED);
    if (least > 0 && taken(x, z)) least = -0.6;
    // Exactly zero would let two banks touch in one point.
    depth.set(key, least === 0 ? -0.001 : least);
  }

  // Marching squares: the bank crosses the grid lines between wet and dry points.
  const at = (key: number) => depth.get(key) ?? -1;
  const next = new Map<string, { to: string; point: Point }>();
  const crossing = (a: number, b: number): [string, Point] => {
    const [p, q] = a < b ? [a, b] : [b, a];
    const t = at(p) / (at(p) - at(q));
    const spot = (key: number) => ({ x: extent.x0 + (key % columns) * CELL, z: extent.z0 + Math.floor(key / columns) * CELL });
    const [u, v] = [spot(p), spot(q)];
    return [`${p}-${q}`, { x: u.x + (v.x - u.x) * t, z: u.z + (v.z - u.z) * t }];
  };
  const seen = new Set<number>();
  for (const wet of depth.keys()) {
    for (const key of [wet, wet - 1, wet - columns, wet - columns - 1]) {
      if (seen.has(key)) continue;
      seen.add(key);
      const corners = [key, key + 1, key + columns + 1, key + columns];
      // Walk round the square; the water stays on the same hand in every square.
      const cuts = corners.flatMap((a, i) => {
        const b = corners[(i + 1) % 4]!;
        return at(a) > 0 !== at(b) > 0 ? [{ leaving: at(a) > 0, cut: crossing(a, b) }] : [];
      });
      for (let i = 0; i < cuts.length; i++) {
        if (!cuts[i]!.leaving) continue;
        // From where the round leaves the water back to where it last came in.
        const [[from, point], [to]] = [cuts[i]!.cut, cuts[(i + cuts.length - 1) % cuts.length]!.cut];
        next.set(from, { to, point });
      }
    }
  }
  const loops: Point[][] = [];
  while (next.size > 0) {
    const loop: Point[] = [];
    let key = next.keys().next().value!;
    for (let step = next.get(key); step; step = next.get(key)) {
      next.delete(key);
      loop.push(step.point);
      key = step.to;
    }
    if (loop.length < 4) continue;
    // Straighten in two halves, because a loop has no ends.
    const half = loop.length >> 1;
    const tidy = [...simplify(loop.slice(0, half + 1), 0.16).slice(0, -1), ...simplify([...loop.slice(half), loop[0]!], 0.16).slice(0, -1)];
    if (tidy.length > 2) loops.push(tidy);
  }
  const outer = Math.sign(loops.reduce((most, loop) => (Math.abs(area(loop)) > Math.abs(most) ? area(loop) : most), 0));
  const channels = loops.filter((loop) => area(loop) * outer > LEAST).map((bank): Channel => ({ bank: outer > 0 ? bank : bank.reverse(), islands: [] }));
  for (const loop of loops) {
    if (area(loop) * -outer <= 0.5) continue;
    channels.find(({ bank }) => holds(bank, loop[0]!.x, loop[0]!.z))?.islands.push(outer > 0 ? loop.reverse() : loop);
  }
  return channels;
}

export const inChannel = ({ bank, islands }: Channel, x: number, z: number) => holds(bank, x, z) && !islands.some((loop) => holds(loop, x, z));
