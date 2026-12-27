// Lines through town that somebody drives along: the race loop, the way a courier flees.
// Plain data and maths, so tests can drive them with the real car.
import { waterBarriers } from "../game/barriers.ts";
import { createPath, createRoute, forward, keepOnRoad, type Path, type Point } from "../game/layout.ts";

/** Metres between two numbers of a track. */
const STEP = 3;

export interface Track {
  path: Path;
  length: number;
  closed: boolean;
  /** How fast someone at the limit can be here, brakes included, every `STEP` metres. */
  limits: Float32Array;
  /** Which way it bends: 1 over the radius, positive to the left. */
  bends: Float32Array;
}

export interface Driver {
  /** Sideways grip in m/s², brakes in m/s², and the most they dare. */
  grip: number;
  brakes: number;
  top: number;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const WALLS = waterBarriers();
/** Room for a car beside the rows of plastic barriers in the middle of some streets. */
const BESIDE = 2.7;
/** Straight away from the nearest of them, if it is too near. */
function pastBarriers(p: Point): Point {
  for (const { ax, az, bx, bz } of WALLS) {
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz)));
    const [ox, oz] = [p.x - ax - dx * t, p.z - az - dz * t];
    const gap = Math.hypot(ox, oz);
    if (gap < BESIDE && gap > 0.01) p = { x: p.x + (ox / gap) * (BESIDE - gap), z: p.z + (oz / gap) * (BESIDE - gap) };
  }
  return p;
}

/** Pulls a line of street corners tight, but never closer to a kerb than `margin`. */
export function smoothLine(points: readonly Point[], closed: boolean, margin: number, rounds = 90): Point[] {
  const rough = createPath(points.filter((p, i) => i === 0 || Math.hypot(p.x - points[i - 1]!.x, p.z - points[i - 1]!.z) > 0.2), closed);
  const count = Math.max(8, Math.round(rough.length / STEP));
  const line = Array.from({ length: closed ? count : count + 1 }, (_, i) => {
    const p = rough.at((i * rough.length) / count);
    // The routes run down the middle of such a street, right through them. One keeps to the left.
    const left = forward(p.heading + Math.PI / 2);
    const near = pastBarriers(p);
    return near === p ? { x: p.x, z: p.z } : { x: p.x + left.x * 3.3, z: p.z + left.z * 3.3 };
  });
  for (let round = 0; round < rounds; round++) {
    for (let i = 0; i < line.length; i++) {
      if (!closed && (i === 0 || i === line.length - 1)) continue;
      const [a, p, b] = [line[(i - 1 + line.length) % line.length]!, line[i]!, line[(i + 1) % line.length]!];
      const pulled = { x: p.x * 0.4 + (a.x + b.x) * 0.3, z: p.z * 0.4 + (a.z + b.z) * 0.3 };
      const { x, z } = keepOnRoad(pulled, margin);
      line[i] = pastBarriers({ x, z });
    }
  }
  return line;
}

export function createTrack(points: readonly Point[], { grip, brakes, top }: Driver, { closed = false, margin = 2.4, rounds = 90 } = {}): Track {
  const path = createPath(smoothLine(points, closed, margin, rounds), closed);
  const count = Math.ceil(path.length / STEP) + 1;
  const [limits, bends] = [new Float32Array(count), new Float32Array(count)];
  for (let i = 0; i < count; i++) {
    const turn = wrap(path.at(i * STEP + 6).heading - path.at(i * STEP - 6).heading);
    bends[i] = turn / 12;
    limits[i] = Math.min(top, Math.sqrt(grip / Math.max(1e-4, Math.abs(turn / 12))));
  }
  // Nobody can be slow in a bend without having braked for it. Twice round, so that a loop closes.
  for (let i = count * (closed ? 2 : 1) - 2; i >= 0; i--) {
    const next = limits[(i + 1) % count]!;
    limits[i % count] = Math.min(limits[i % count]!, Math.sqrt(next * next + 2 * brakes * STEP));
  }
  return { path, length: path.length, closed, limits, bends };
}

const pick = (track: Track, list: Float32Array, distance: number) => {
  const d = track.closed ? ((distance % track.length) + track.length) % track.length : Math.max(0, Math.min(track.length, distance));
  return list[Math.min(list.length - 1, Math.round(d / STEP))]!;
};
export const limitAt = (track: Track, distance: number) => pick(track, track.limits, distance);
export const bendAt = (track: Track, distance: number) => pick(track, track.bends, distance);

/** How far along somebody is, looking only around where they were: a loop passes the same street twice. */
export function progressOn(track: Track, at: Point, last: number, back = 30, ahead = 60): { distance: number; away: number } {
  let best = { distance: last, away: Infinity };
  const look = (from: number, to: number, step: number) => {
    for (let d = from; d <= to; d += step) {
      const p = track.path.spot(d);
      const away = Math.hypot(p.x - at.x, p.z - at.z);
      if (away < best.away) best = { distance: d, away };
    }
  };
  const [low, high] = track.closed ? [last - back, last + ahead] : [Math.max(0, last - back), Math.min(track.length, last + ahead)];
  look(low, high, 4);
  const near = best.distance;
  look(Math.max(low, near - 4), Math.min(high, near + 4), 0.5);
  return best;
}

/** Streets through a list of places, ending where the last one is. */
export function wayThrough(places: readonly Point[], most: 0 | 1 | 2 = 0): Point[] {
  const way: Point[] = [places[0]!];
  for (const place of places.slice(1)) way.push(...createRoute(place, most)(way[way.length - 1]!));
  return way;
}
