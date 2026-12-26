// Gives buildings a body instead of a flat face: stair towers, frames that stand out,
// balconies, timber screens, deep eaves and set-back top floors on the newer ones;
// hoods, mouldings and arcades on the old shops. Which ones is read from each
// building's own numbers, so the town looks the same on every visit.
import { BAY, type Building, CURB_HEIGHT, contains, FLOOR_HEIGHT, nearestOn, type Point, type Wall } from "./layout.ts";
import type { Solids } from "./solids.ts";

const BRICK = ["#8a5a48", "#97644f", "#7d5344", "#a0745d"];
const STONE = ["#6d6a65", "#53565a", "#b0a58f", "#7b6a58"];
const TIMBER = ["#8a6a4c", "#6f5540", "#a08059", "#5b4636"];
const DARK = "#2b2e32";
const GLASS = "#3a474f";
const SOFFIT = "#a47a50";

const pick = <T,>(list: readonly T[], n: number): T => list[Math.floor(n) % list.length]!;
const at = (wall: Wall) => ({ x: (wall.ax + wall.bx) / 2, y: CURB_HEIGHT, z: (wall.az + wall.bz) / 2, facing: wall.facing });

/** `bulk` is seen from far away; `detail` only from the same street. */
export interface Sculptors {
  bulk: Solids;
  detail: Solids;
}

/** Upright glass between dark bars, a hand proud of the wall. */
function glassStrip(bulk: Solids, x: number, z: number, wide: number, y0: number, y1: number) {
  bulk.box([wide, y1 - y0, 0.04], [x, (y0 + y1) / 2, z], GLASS, "b");
  for (const side of [-1, 1]) bulk.box([0.06, y1 - y0, 0.1], [x + (side * wide) / 2, (y0 + y1) / 2, z + 0.02], DARK, "b");
  for (let y = y0; y <= y1 + 0.01; y += (y1 - y0) / Math.max(1, Math.round((y1 - y0) / 1.1))) bulk.box([wide, 0.06, 0.1], [x, y, z + 0.02], DARK, "b");
}

/** A slab with something to lean on. `solid` ones have a wall, the others glass or bars. */
function balcony({ bulk, detail }: Sculptors, x: number, y: number, wide: number, deep: number, tint: string, kind: number) {
  bulk.box([wide, 0.2, deep], [x, y, deep / 2], tint, "b").box([wide - 0.1, 0.03, deep - 0.1], [x, y - 0.115, deep / 2], SOFFIT, "bt");
  if (kind === 0) {
    bulk.box([wide, 0.78, 0.12], [x, y + 0.47, deep - 0.06], tint).box([wide + 0.04, 0.06, 0.2], [x, y + 0.88, deep - 0.06], DARK);
    for (const side of [-1, 1]) bulk.box([0.12, 0.78, deep - 0.1], [x + side * (wide / 2 - 0.06), y + 0.47, deep / 2 - 0.05], tint, "b");
    return;
  }
  detail.box([wide, 0.05, 0.06], [x, y + 1.05, deep - 0.05], DARK);
  for (const side of [-1, 1]) detail.box([0.06, 0.05, deep], [x + side * (wide / 2 - 0.03), y + 1.05, deep / 2], DARK).box([0.05, 0.95, 0.05], [x + side * (wide / 2 - 0.03), y + 0.57, deep - 0.05], DARK, "td");
  const bars = Math.round(wide / 0.14);
  for (let k = 1; k < bars; k++) detail.box([0.02, 0.92, 0.02], [x + (k / bars - 0.5) * wide, y + 0.56, deep - 0.05], DARK, "tdb");
}

/** Upright timbers in front of a window. */
function screen({ detail }: Sculptors, x: number, y0: number, y1: number, wide: number, colour: string) {
  const count = Math.round(wide / 0.17);
  for (const y of [y0, (y0 + y1) / 2, y1]) detail.box([wide, 0.07, 0.07], [x, y, 0.2], DARK, "b");
  for (let k = 0; k <= count; k++) detail.box([0.055, y1 - y0 + 0.2, 0.12], [x + (k / count - 0.5) * wide, (y0 + y1) / 2, 0.3], colour, "bd");
}

/** The street side of a newer building. */
function composeFront(tools: Sculptors, b: Building, wall: Wall, tint: string, h: number, room: number) {
  const { bulk, detail } = tools;
  const { length } = wall;
  const bays = Math.max(1, Math.round(length / BAY));
  const size = length / bays;
  const bay = (k: number) => (k - (bays - 1) / 2) * size;
  const flip = b.colour % 2 === 0 ? 1 : -1;
  const accent = b.sign % 3 === 0 ? pick(STONE, b.colour) : pick(BRICK, b.colour);
  const wood = pick(TIMBER, b.sign);
  const from = FLOOR_HEIGHT;
  bulk.at(at(wall));
  detail.at(at(wall));
  // What reaches out over the pavement stays clear of the road.
  const reach = Math.min(1.25, room - 0.7);
  const kind = b.sign % 6;
  const tower = bays > 2 && (kind === 0 || kind === 3 || kind === 5) ? (flip > 0 ? bays - 1 : 0) : -1;

  if (tower >= 0) {
    // The stairs stand in a tower of their own, higher than the rest.
    const [x, high, proud] = [bay(tower), h + 1.5 + (b.colour % 3) * 0.5, 0.42];
    bulk.box([size + 0.1, high - from + 0.25, proud + 0.5], [x, (high + from - 0.25) / 2, proud / 2 - 0.25], accent, "");
    bulk.box([size + 0.26, 0.14, proud + 0.66], [x, high + 0.05, proud / 2 - 0.25], "#d9d6cd");
    if (b.sign % 2) glassStrip(bulk, x + flip * size * 0.12, proud + 0.02, size * 0.34, from + 0.5, h - 0.3);
    else for (let floor = 1; floor < b.floors; floor++) glassStrip(bulk, x, proud + 0.02, size * 0.5, floor * FLOOR_HEIGHT + 0.95, floor * FLOOR_HEIGHT + 2.25);
  }
  const free = Array.from({ length: bays }, (_, k) => k).filter((k) => k !== tower);

  if (kind === 1 || kind === 3) {
    // A deep frame gathers the upper windows into one picture.
    const count = Math.max(1, Math.ceil(free.length * (kind === 1 ? 0.62 : 1)));
    const list = flip > 0 ? free.slice(0, count) : free.slice(-count);
    const [x0, x1] = [bay(list[0]!) - size / 2 + 0.06, bay(list.at(-1)!) + size / 2 - 0.06];
    const deep = Math.max(0.35, Math.min(0.85, reach));
    const colour = b.colour % 3 === 0 ? DARK : b.colour % 3 === 1 ? "#f4f2ec" : accent;
    const [y0, y1] = [from + 0.02, h + 0.1];
    for (const y of [y0, y1]) bulk.box([x1 - x0, 0.24, deep], [(x0 + x1) / 2, y, deep / 2], colour, "b");
    for (const x of [x0 + 0.1, x1 - 0.1]) bulk.box([0.2, y1 - y0, deep], [x, (y0 + y1) / 2, deep / 2], colour, "btd");
    bulk.box([x1 - x0 - 0.4, 0.03, deep - 0.08], [(x0 + x1) / 2, y1 - 0.13, deep / 2], SOFFIT, "bt");
    if (kind === 1) {
      const rest = free.filter((k) => !list.includes(k));
      for (const k of rest) for (let floor = 1; floor < b.floors; floor++) if (reach > 0.7) balcony(tools, bay(k), floor * FLOOR_HEIGHT, size - 0.3, reach, tint, b.colour % 2);
    }
  }
  if (kind === 2 || kind === 5) {
    // Timber screens over some windows, one floor shifted against the next.
    for (const k of free) for (let floor = 1; floor < b.floors; floor++) if ((k + floor * (kind === 2 ? 1 : 0) + b.colour) % 2 === 0) screen(tools, bay(k), floor * FLOOR_HEIGHT + 0.2, floor * FLOOR_HEIGHT + 2.75, size - 0.16, wood);
  }
  if (kind === 0 && reach > 0.7) {
    // Long balconies from the tower to the corner.
    const [x0, x1] = [bay(free[0]!) - size / 2, bay(free.at(-1)!) + size / 2];
    for (let floor = 1; floor < b.floors; floor++) balcony(tools, (x0 + x1) / 2, floor * FLOOR_HEIGHT, x1 - x0 - 0.1, reach, tint, (b.colour + floor) % 3 === 0 ? 0 : 1);
  }
  if (kind === 4) {
    // Slim ledges throw a shadow on every row of windows; piers divide them.
    for (let floor = 1; floor < b.floors; floor++) {
      const y = floor * FLOOR_HEIGHT;
      bulk.box([length, 0.09, 0.62], [0, y + 2.72, 0.31], tint, "b");
      detail.box([length, 0.07, 0.3], [0, y + 0.72, 0.15], "#cfccc3", "b");
    }
    for (let k = 0; k <= bays; k++) bulk.box([0.26, h - from, 0.36], [(k / bays - 0.5) * (length - 0.26), (h + from) / 2, 0.18], k % 2 ? tint : accent, "b");
  }
  if (kind !== 1 && kind !== 3) {
    // A thin roof that reaches well over the front, boarded below.
    const out = Math.max(0.4, Math.min(1.45, reach + 0.25));
    const span = tower >= 0 ? length - size : length;
    const x = tower >= 0 ? (-flip * size) / 2 : 0;
    bulk.box([span + 0.2, 0.16, out + 0.3], [x, h + 0.32, out / 2 - 0.15], "#f1efe9").box([span, 0.03, out], [x, h + 0.225, out / 2], SOFFIT, "bt");
  }
}

/** Party walls show how they were built: columns, beams, and old plaster between. */
function composeSide({ bulk }: Sculptors, b: Building, wall: Wall, tint: string, h: number) {
  const { length, hidden } = wall;
  const low = hidden * FLOOR_HEIGHT;
  if (h - low < 2.5 || length < 5) return;
  const bays = Math.max(1, Math.round(length / 4.2));
  bulk.at(at(wall));
  for (let k = 0; k <= bays; k++) bulk.box([0.34, h - low, 0.07], [(k / bays - 0.5) * (length - 0.34), (h + low) / 2, 0.035], tint, "btd");
  for (let floor = hidden + 1; floor <= b.floors; floor++) bulk.box([length, 0.32, 0.09], [0, floor * FLOOR_HEIGHT - 0.12, 0.045], tint, "b");
}

/** A top floor that steps back from the street, with a terrace in front of it. */
function penthouse({ bulk, detail }: Sculptors, b: Building, tint: string, h: number, front: Wall): boolean {
  const { facing } = front;
  const [ux, uz, nx, nz] = [Math.cos(facing), -Math.sin(facing), Math.sin(facing), Math.cos(facing)];
  const spots = b.points.map((p) => ({ u: (p.x - b.x) * ux + (p.z - b.z) * uz, v: (p.x - b.x) * nx + (p.z - b.z) * nz }));
  const [u0, u1] = [Math.min(...spots.map((s) => s.u)) + 0.9, Math.max(...spots.map((s) => s.u)) - 0.9];
  const [v0, v1] = [Math.min(...spots.map((s) => s.v)) + 0.9, Math.max(...spots.map((s) => s.v)) - 3.1];
  // Take the whole width or the half towards one corner, whichever stays on the roof.
  const middle = (u0 + u1) / 2;
  for (const [a, c] of [[u0, u1], [u0, middle], [middle, u1]] as const) {
    if (c - a < 4 || v1 - v0 < 3.2) continue;
    const fits = [0, 0.25, 0.5, 0.75, 1].every((s) => [0, 0.25, 0.5, 0.75, 1].every((t) => {
      const [u, v] = [a + (c - a) * s, v0 + (v1 - v0) * t];
      const [x, z] = [b.x + ux * u + nx * v, b.z + uz * u + nz * v];
      return contains(b.points, x, z) && b.walls.every((wall) => { const p = nearestOn(wall, x, z); return Math.hypot(p.x - x, p.z - z) > 0.7; });
    }));
    if (!fits) continue;
    const [w, d, u, v] = [c - a, v1 - v0, (a + c) / 2, (v0 + v1) / 2];
    const frame = { x: b.x + ux * u + nx * v, y: CURB_HEIGHT + h, z: b.z + uz * u + nz * v, facing };
    bulk.at(frame).box([w, 2.8, d], [0, 1.4, 0], b.sign % 2 ? tint : pick(STONE, b.colour), "d");
    bulk.box([w + 1.2, 0.16, d + 2], [0, 2.88, 0.45], "#f1efe9").box([w + 1.1, 0.03, 1.4], [0, 2.785, d / 2 + 0.7], SOFFIT, "bt");
    glassStrip(bulk, 0, d / 2 + 0.03, w - 0.9, 0.35, 2.5);
    for (let k = 1; k < Math.round(w / 1.3); k++) bulk.box([0.06, 2.15, 0.1], [(k / Math.round(w / 1.3) - 0.5) * (w - 0.9), 1.42, d / 2 + 0.05], DARK, "b");
    detail.at(frame);
    for (const side of [-1, 1]) detail.box([0.09, 2.7, 0.09], [side * (w / 2 + 0.4), 1.35, d / 2 + 1.25], DARK, "td");
    // A rail along the edge of the terrace.
    detail.box([w, 0.05, 0.05], [0, 1.1, d / 2 + 2.7], DARK);
    for (let k = 0; k <= Math.round(w / 0.9); k++) detail.box([0.04, 1.1, 0.04], [(k / Math.round(w / 0.9) - 0.5) * w, 0.55, d / 2 + 2.7], DARK, "td");
    return true;
  }
  return false;
}

/** Shapes a newer building. True when its roof carries another floor. */
export function sculptModern(tools: Sculptors, b: Building, tint: string, front: Wall, roomOf: (p: Point) => number): boolean {
  const h = b.floors * FLOOR_HEIGHT;
  for (const wall of b.walls) {
    if (wall.hidden >= b.floors || wall.length < 2.4) continue;
    if (wall.role === 2 && wall.hidden === 0 && b.style === "modern") composeFront(tools, b, wall, tint, h, roomOf({ x: (wall.ax + wall.bx) / 2, z: (wall.az + wall.bz) / 2 }));
    else if (wall.role === 0) composeSide(tools, b, wall, tint, h);
  }
  return b.style === "modern" && b.floors < 4 && b.colour % 5 < 3 && penthouse(tools, b, tint, h, front);
}

/** Old shops with their tiles showing instead of a parapet. */
export const tiledShop = (b: Building) => b.style === "shop" && b.roofs.length > 0 && b.sign % 5 < 2;

/** One old shop front: `x` and `w` along its wall, already in the wall's frame. */
export function sculptShop({ bulk, detail }: Sculptors, frame: ReturnType<typeof at>, b: Building, unit: { at: number; width: number; bays: number; wall: string; canopy: number; first: number; sign: number }, room: number) {
  const { at: x, width: w, bays, wall: tint } = unit;
  detail.at(frame);
  bulk.at(frame);
  const band = b.colour % 2 ? "#f3f0e8" : tint;
  for (let floor = 1; floor < b.floors; floor++) {
    const y = floor * FLOOR_HEIGHT;
    // Concrete hoods against rain and sun, and sills below.
    for (let k = 0; k < bays; k++) {
      const u = x + ((k + 0.5) / bays - 0.5) * w;
      const wide = (w / bays) * 0.86;
      detail.box([wide, 0.09, 0.55], [u, y + 2.62, 0.27], band, "b").box([wide * 0.96, 0.07, 0.2], [u, y + 0.76, 0.1], band, "b");
      for (const side of [-0.44, 0.44]) detail.box([0.07, 0.22, 0.4], [u + side * wide, y + 2.48, 0.2], band, "bt");
    }
    // Stacked mouldings, the fashion of the thirties.
    for (let k = 0; k < 1 + (b.sign % 3); k++) detail.box([w - 0.3, 0.06, 0.1], [x, y + 2.86 + k * 0.12, 0.05], band, "b");
  }
  // An arcade, where the pavement is wide enough.
  const reach = Math.min(unit.canopy, room - 0.5);
  if (b.floors > 1 && reach > 0.8 && room > 2.7 && b.colour % 3 !== 0) {
    for (const side of [-1, 1]) {
      const u = x + side * (w / 2 - 0.16);
      detail.box([0.28, 2.75, 0.28], [u, 1.37, reach - 0.18], tint, "td").box([0.38, 0.5, 0.38], [u, 0.25, reach - 0.18], "#6f6b63", "d").box([0.4, 0.14, 0.4], [u, 2.68, reach - 0.18], band, "t");
    }
  }
}
