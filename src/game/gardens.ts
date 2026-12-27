// The Tugu's round park, the city hall's forecourt and Jalan Ijen, planted after
// photographs from the owner of the project. Paths, pond and outlines follow
// OpenStreetMap; which plant stands where is ours. docs/malang.md has the sources.
import { atGate } from "./home.ts";
import { contains, areaOf, awayFromRoad, createPath, createRandom, CROSSINGS, KERBS, LANDMARKS, mainDistance, type Point, ROADS, roadDistance, SIGNALS } from "./layout.ts";
import type { Stand, Thing } from "./kayutangan.ts";
import { BUSHES, TUBS, URNS } from "./kahuripan.ts";
import planted from "./plants.json" with { type: "json" };
import { HALL, hall, HALL_ISLAND, HALL_LAWN, HOTEL_YARD } from "./ring.ts";
import { PLANTER, ROW } from "./row.ts";
import type { Post } from "./walk.ts";

export interface Planted extends Stand {
  tint?: string;
  size?: number;
  /** Metres above the pavement, for plants in a raised bed. */
  lift?: number;
}
/** A flat piece of path, soil or paint. */
export interface Patch {
  points: Point[];
  colour: string;
}
export interface Garden {
  things: Partial<Record<Thing, Planted[]>>;
  /** Paths, then soil, then paint on the road. */
  paths: Patch[];
  soil: Patch[];
  paint: Patch[];
  palms: (Point & { size: number })[];
  posts: Post[];
}

const LEAF = ["#5d7a2a", "#48661f", "#6d8a2c"];
const YELLOW = ["#9c9a34", "#aea53a", "#84882e"];
const RED = ["#6e1f2a", "#7d2430", "#5b1a26"];
const PINK = ["#a3627a", "#ad7488", "#8a5068"];
const RUST = ["#8a4a2a", "#9b5a2f", "#74402a"];
const SOIL = "#2c2016";
const PATH = "#cdb7a4";
const LAWN = "#4a6b27";

const TUGU = LANDMARKS.tugu;
/** The park reaches this far from the middle; nothing else is planted there. */
export const inTuguPark = ({ x, z }: Point) => Math.hypot(x, z) < 63;
const IJEN = ROADS.filter(({ name, kind }) => kind === 0 && /Besar Ijen/.test(name));
export function onIjen({ x, z }: Point, beside = 7): boolean {
  if (x > -200 || z < 1100) return false;
  return IJEN.some(({ path, width }) =>
    path.points.some((a, i) => {
      const b = path.points[i + 1];
      if (!b) return false;
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(a.x + dx * t - x, a.z + dz * t - z) < width / 2 + beside;
    }),
  );
}
/** Strips of green between Ijen's two carriageways. */
export const MEDIANS = KERBS.filter((kerb) => {
  const area = Math.abs(areaOf(kerb));
  return area > 90 && area < 15000 && kerb.filter((p) => onIjen(p, 3)).length > kerb.length * 0.6;
});

export function planGardens(blocked: (x: number, z: number, room: number) => boolean): Garden {
  const random = createRandom(77);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  const garden: Garden = { things: {}, paths: [], soil: [], paint: [], palms: [], posts: [] };
  const put = (thing: Thing, at: Planted) => (garden.things[thing] ??= []).push(at);
  const post = ({ x, z }: Point, radius: number) => garden.posts.push({ x, z, radius });
  tugu();
  cityHall();
  ijen();
  junction();
  kahuripan();
  // Plants on and before the houses, placed by scripts/blender/row.py and ring.py.
  for (const { thing, ...at } of planted) put(thing as Thing, at);
  return garden;

  /** Black tubs and urns along the pavement, on Jalan Kahuripan. */
  function kahuripan() {
    const line = Math.atan2(0.03, 1);
    TUBS.forEach((p, i) => {
      put("tub", { ...p, facing: line });
      put("croton", { ...p, facing: i * 1.7, lift: 0.48, size: 0.9 + (i % 3) * 0.14, tint: ["#a3a65a", "#8f9a4c", "#b0aa62"][i % 3] });
    });
    URNS.forEach((p, i) => {
      put("urn", { ...p, facing: line });
      const flowers = i % 3 === 1;
      put(flowers ? "tuft" : "shrub", { ...p, facing: i, lift: 0.86, size: flowers ? 1.05 : 0.48, tint: flowers ? PINK[i % 3] : LEAF[i % 3] });
    });
    BUSHES.forEach((p, i) => put("bush", { ...p, facing: i * 2.1, size: 0.82 + (i % 3) * 0.1, tint: LEAF[i % 3] }));
  }

  /** Fills a shape with bedding plants. */
  function bed(points: Point[], tones: readonly string[], step = 0.52) {
    garden.soil.push({ points, colour: SOIL });
    const xs = points.map((p) => p.x);
    const zs = points.map((p) => p.z);
    for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) {
      for (let z = Math.min(...zs) + step / 2; z < Math.max(...zs); z += step) {
        const p = { x: x + (random() - 0.5) * 0.2, z: z + (random() - 0.5) * 0.2 };
        if (contains(points, p.x, p.z)) put("tuft", { ...p, facing: random() * 6, tint: pick(tones), size: 0.85 + random() * 0.4 });
      }
    }
  }

  function tugu() {
    // Angles run from the axis to the city hall; r is metres from the monument.
    const [ax, az] = [Math.sin(TUGU.facing), Math.cos(TUGU.facing)];
    const polar = (r: number, a: number): Point => ({
      x: TUGU.x + r * (ax * Math.cos(a) - az * Math.sin(a)),
      z: TUGU.z + r * (az * Math.cos(a) + ax * Math.sin(a)),
    });
    const facingOut = (a: number) => Math.atan2(polar(1, a).x - TUGU.x, polar(1, a).z - TUGU.z);
    post(TUGU, 28.1);
    const rails = 44;
    for (let k = 0; k < rails; k++) {
      const a = (k / rails) * Math.PI * 2;
      put("rail", { ...polar(27.95, a), facing: facingOut(a) });
      const [p, q] = [a, ((k + 1) / rails) * Math.PI * 2];
      garden.paths.push({ points: [polar(27.4, p), polar(31.1, p), polar(31.1, q), polar(27.4, q)], colour: k % 2 ? PATH : "#d6c1ae" });
    }
    const turn = (Math.PI * 2) / 5;
    const strip = (a: number, side: number, width: number, r0: number, r1: number): Point[] => {
      const at = (r: number, v: number) => {
        const [p, q] = [polar(r, a), polar(0, a)];
        const n = polar(1, a + Math.PI / 2);
        return { x: p.x + (n.x - q.x) * v, z: p.z + (n.z - q.z) * v };
      };
      return [at(r0, side - width / 2), at(r1, side - width / 2), at(r1, side + width / 2), at(r0, side + width / 2)];
    };
    const beside = (r: number, a: number, v: number) => strip(a, v, 0, r, r)[0]!;
    for (let k = 0; k < 5; k++) {
      const a = k * turn;
      // Towards the city hall the path is double, with bowls of lotus between.
      if (k === 0) for (const side of [-3.3, 3.3]) garden.paths.push({ points: strip(a, side, 2.7, 30.8, 59.4), colour: "#dccab6" });
      else garden.paths.push({ points: strip(a, 0, 3.2, 30.8, 59.4), colour: "#dccab6" });
    }
    bed(strip(0, 0, 2.6, 33, 58), YELLOW, 0.75);
    for (let k = 0; k < 6; k++) {
      const p = polar(35 + k * 4, 0);
      put("bowl", { ...p, facing: random() * 6 });
      post(p, 1.05);
    }
    for (const v of [-4.4, -3.3, -2.2, 2.2, 3.3, 4.4]) {
      const p = beside(58.6, 0, v);
      put("post", { ...p, facing: 0 });
      post(p, 0.12);
    }
    for (let k = 0; k < 5; k++) {
      const [a0, a1] = [k * turn, (k + 1) * turn];
      const [e0, e1] = [k === 0 ? 5.2 : 2.1, k === 4 ? 5.2 : 2.1];
      // A clipped hedge follows the ring path, with bands of colour behind it.
      for (let r = 31.6, row = 0; row < 4; row++, r += row === 1 ? 0.85 : 0.62) {
        const step = row === 0 ? 0.98 : 0.6;
        for (let a = a0 + e0 / r; a < a1 - e1 / r; a += step / r) {
          if (row === 0) put("hedge", { ...polar(r, a), facing: facingOut(a), tint: pick(["#2f4a1c", "#39561f"]) });
          else put("tuft", { ...polar(r + (random() - 0.5) * 0.15, a), facing: random() * 6, tint: pick(row === 1 ? RED : row === 2 ? YELLOW : k % 2 ? PINK : YELLOW), size: 0.9 + random() * 0.4 });
        }
      }
      // And along the sides of the paths.
      for (let r = 35; r < 56; r += 0.62) {
        for (const [a, v] of [[a0, e0 - 0.1], [a1, 0.1 - e1]] as const) {
          put("tuft", { ...beside(r, a, v), facing: random() * 6, tint: pick(YELLOW), size: 1 + random() * 0.4 });
          if (r > 37 && r < 50) put("tuft", { ...beside(r, a, v + Math.sign(v) * 0.6), facing: random() * 6, tint: pick(PINK), size: 0.9 + random() * 0.4 });
        }
      }
      // The big star: eight leaves around a round bed.
      const mid = (a0 + a1) / 2;
      const heart = polar(44.5, mid);
      const leaf = (angle: number, from: number, long: number, wide: number) =>
        ([[0, 0], [0.35, 1], [0.62, 0.72], [1, 0], [0.62, -0.72], [0.35, -1]] as const).map(([u, v]) => {
          const [d, w] = [from + u * long, (v * wide) / 2];
          return { x: heart.x + Math.sin(angle) * d + Math.cos(angle) * w, z: heart.z + Math.cos(angle) * d - Math.sin(angle) * w };
        });
      for (let n = 0; n < 8; n++) bed(leaf(facingOut(mid) + (n * Math.PI) / 4, 2.4, n % 2 ? 3.6 : 5.2, 2.1), n % 2 ? YELLOW : RED);
      bed(Array.from({ length: 12 }, (_, n) => ({ x: heart.x + Math.sin((n / 6) * Math.PI) * 1.7, z: heart.z + Math.cos((n / 6) * Math.PI) * 1.7 })), PINK);
      put("cycad", { ...heart, facing: 1, size: 1.5 });
      post(heart, 0.4);
      for (const [r, s] of [[39, -0.26], [39, 0.26], [52, -0.36], [52.5, 0.36], [54.5, 0]] as const) {
        const p = polar(r, mid + s);
        const round = r > 50;
        bed(Array.from({ length: 10 }, (_, n) => ({ x: p.x + Math.sin((n / 5) * Math.PI) * 1.5, z: p.z + Math.cos((n / 5) * Math.PI) * 1.5 })), round ? RED : YELLOW);
        put(round ? "shrub" : "agave", { ...p, facing: random() * 6, tint: pick(LEAF), size: round ? 1.1 : 1.4 });
        post(p, 0.5);
      }
      for (const s of [-0.18, 0.2]) garden.palms.push({ ...polar(50, mid + s), size: 0.36 + random() * 0.12 });
      // Lamps in the hedge, beside the paths and out by the road.
      for (let n = 0; n < 4; n++) lamp(polar(32, a0 + ((n + 0.5) / 4) * turn), facingOut(a0 + ((n + 0.5) / 4) * turn));
      for (let n = 0; n < 4; n++) lamp(polar(56.6, a0 + ((n + 0.5) / 4) * turn), facingOut(a0 + ((n + 0.5) / 4) * turn));
      for (const r of k === 0 ? [38, 45, 52] : [44]) for (const v of k === 0 ? [-5.3, 5.3] : [2.3]) lamp(beside(r, a0, v), facingOut(a0) + Math.PI / 2);
      for (const s of [0.3, 0.5, 0.7]) {
        const a = a0 + s * turn;
        const p = polar(30.6, a);
        put("bench", { ...p, facing: facingOut(a) + Math.PI });
        for (const u of [-0.32, 0.32]) post({ x: p.x + Math.cos(facingOut(a)) * u, z: p.z - Math.sin(facingOut(a)) * u }, 0.3);
      }
    }
  }
  function lamp(p: Point, facing: number, thing: Thing = "lamp") {
    put(thing, { ...p, facing });
    post(p, thing === "lamp" ? 0.24 : 0.32);
  }

  /** The round bed where Kayutangan meets Semeru: russet edge, pale green, yellow in the middle. */
  function junction() {
    const ring = (r: number, count: number, tones: readonly string[], size: number) => {
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2 + r;
        put("tuft", { x: PLANTER.x + Math.sin(a) * r, z: PLANTER.z + Math.cos(a) * r, facing: random() * 6, tint: pick(tones), size, lift: 0.42 });
      }
    };
    // Paving from the pavement up to the houses drawn after photographs.
    for (const { points } of ROW) {
      points.forEach((a, i) => {
        const b = points[(i + 1) % points.length]!;
        const long = Math.hypot(b.x - a.x, b.z - a.z);
        const [ux, uz] = [(b.x - a.x) / long, (b.z - a.z) / long];
        const [mx, mz] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
        const gap = roadDistance(mx, mz);
        const reach = Math.abs(mz - 510) < 45 && mx < 420 && mainDistance(mx, mz) > 5 ? 4.9 : 2;
        if (gap > 15 || gap < reach + 0.4 || roadDistance(mx - uz, mz + ux) > gap - 0.6) return;
        const [far, near] = [gap - reach, -0.2];
        const at = (p: Point, along: number, out: number): Point => ({ x: p.x + ux * along - uz * out, z: p.z + uz * along + ux * out });
        garden.paths.push({ points: [at(a, -0.6, near), at(b, 0.6, near), at(b, 0.6, far), at(a, -0.6, far)], colour: "#b7b2a6" });
      });
    }
    ring(1.75, 20, RUST, 1.1);
    ring(1.2, 15, ["#b9c24e", "#d3b63a", "#8fae4c"], 1.6);
    ring(0.55, 9, ["#e2bd2a", "#d8aa1f", "#eccb45"], 2.1);
  }

  /** The lawn and beds before the city hall. Fence, gates and guards' rooms come from ring.py. */
  function cityHall() {
    const { facing } = HALL;
    garden.soil.push({ points: HALL_LAWN.map(([x, z]) => hall(x, z)), colour: LAWN });
    // How far the lawn reaches at x: the front is an even curve, the back swings out in the middle.
    const front = (x: number) => 36.5 + (x * x) / (x < 0 ? 115 : 165);
    const back = (x: number) => 32 + (x * x) / 72;
    const stand = (thing: Thing, x: number, z: number, tones: readonly string[], size: number, room = 0) => {
      const p = hall(x, z);
      put(thing, { ...p, facing: random() * 6, tint: pick(tones), size });
      if (room) post(p, room);
    };
    for (let x = -12.4; x < 12.4; x += 0.5) {
      const edge = front(x) - 0.55;
      // A russet hem along the street, then loose drifts of yellow and green.
      for (const k of [0, 0.42]) stand("tuft", x + random() * 0.2, edge - k, RUST, 0.85 + random() * 0.3);
      if (Math.sin(x * 1.1) > -0.35) for (const k of [1.5, 2, 2.5]) stand("tuft", x + random() * 0.4, edge - k + Math.sin(x * 0.7) * 0.4, Math.sin(x * 0.55) > 0 ? YELLOW : LEAF, 0.9 + random() * 0.5);
      if (Math.abs(x) < 10.6) stand("tuft", x, back(x) + 0.5, Math.sin(x * 0.9) > 0 ? RED : YELLOW, 0.9 + random() * 0.3);
    }
    for (const [thing, x, z, size, tones] of [
      ["agave", 11.6, 35.6, 1.7, YELLOW], ["agave", 9.4, 34.9, 1.45, YELLOW], ["cycad", 7.4, 35.2, 1.25, LEAF], ["agave", 5.2, 34, 1.3, YELLOW], ["shrub", 3.4, 34.8, 0.8, LEAF], ["cycad", 1.6, 33.6, 1.1, LEAF],
      ["shrub", -2, 34.6, 0.75, RUST], ["agave", -4, 33.8, 1.3, YELLOW], ["cycad", -6.4, 35, 1.2, LEAF], ["shrub", -8.2, 35.6, 0.8, LEAF], ["agave", -10, 35.8, 1.6, YELLOW], ["cycad", -12, 36.4, 1.1, LEAF],
    ] as const) stand(thing, x, z, tones, size, 0.45);
    const pole = hall(0, 33.2);
    put("flag", { ...pole, facing: facing + 0.6 });
    post(pole, 0.45);
    for (const x of [-7.6, 9]) {
      const g = hall(x, 33.6);
      put("globes", { ...g, facing });
      post(g, 0.25);
    }
    // Grass on the island where Jalan Majapahit begins, and red leaves among the hotel's pavers.
    const { radius } = HALL_ISLAND;
    garden.soil.push({ points: Array.from({ length: 18 }, (_, k) => ({ x: HALL_ISLAND.x + radius * Math.sin((k * Math.PI) / 9), z: HALL_ISLAND.z + radius * Math.cos((k * Math.PI) / 9) })), colour: LAWN });
    garden.paths.push({ points: HOTEL_YARD, colour: "#8d857a" });
    // The radio mast behind the wing.
    const mast = hall(-22, -14);
    put("mast", { ...mast, facing: 0 });
    post(mast, 1.3);
    // Hatching where Jalan Majapahit opens into the round street.
    const [tip, left, right] = [[40.6, 31], [33.6, 43.4], [36.6, 45.6]] as const;
    const between = (p: readonly [number, number], q: readonly [number, number], t: number): Point => hall(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t);
    const stripe = (a: Point, b: Point, wide: number) => {
      const long = Math.hypot(b.x - a.x, b.z - a.z);
      const [nx, nz] = [((b.z - a.z) / long) * (wide / 2), (-(b.x - a.x) / long) * (wide / 2)];
      garden.paint.push({ points: [{ x: a.x + nx, z: a.z + nz }, { x: b.x + nx, z: b.z + nz }, { x: b.x - nx, z: b.z - nz }, { x: a.x - nx, z: a.z - nz }], colour: "#d9d8d2" });
    };
    stripe(between(tip, left, 0), between(tip, left, 1), 0.16);
    stripe(between(tip, right, 0), between(tip, right, 1), 0.16);
    stripe(between(left, right, 0), between(left, right, 1), 0.16);
    for (let k = 0; k < 7; k++) stripe(between(tip, left, 0.3 + k * 0.1), between(tip, right, 0.18 + k * 0.115), 0.34);
  }

  function ijen() {
    // Down the middle runs a chain of ovals: hedge outside, shrubs and flowers inside.
    for (const kerb of MEDIANS) {
      const line = createPath(kerb, true);
      let [a, b] = [kerb[0]!, kerb[0]!];
      for (const p of kerb) for (const q of kerb) if (Math.hypot(p.x - q.x, p.z - q.z) > Math.hypot(a.x - b.x, a.z - b.z)) [a, b] = [p, q];
      const [ux, uz] = [b.x - a.x, b.z - a.z];
      let along = 0;
      for (let d = 0; d < line.length; d += 0.98) {
        const p = line.at(d);
        const next = line.at(d + 0.5);
        const [hx, hz] = [next.x - p.x, next.z - p.z];
        if (hx * ux + hz * uz <= 0) continue;
        const n = awayFromRoad(p.x, p.z);
        let width = 1;
        while (width < 30 && contains(kerb, p.x + n.x * width, p.z + n.z * width)) width += 0.25;
        along += 0.98;
        if (width < 5) continue;
        const wave = Math.abs(Math.sin((along / 19) * Math.PI));
        const half = Math.min(4.2, width * 0.36) * (0.22 + 0.78 * wave);
        const at = (v: number) => ({ x: p.x + n.x * (width / 2 + v), z: p.z + n.z * (width / 2 + v) });
        const facing = Math.atan2(n.x, n.z);
        for (const side of [-1, 1]) {
          put("hedge", { ...at(side * half), facing: facing + (random() - 0.5) * 0.3, tint: pick(["#35521f", "#456424", "#6f7d28"]) });
          if (wave > 0.35) for (const u of [0.2, 0.7]) put("tuft", { x: at(side * (half - 0.6)).x + hx * u, z: at(side * (half - 0.6)).z + hz * u, facing: random() * 6, tint: pick(Math.floor(along / 19) % 2 ? YELLOW : RED), size: 1 + random() * 0.4 });
        }
        if (random() < 0.62) {
          const tones = pick([LEAF, LEAF, RUST, PINK]);
          const q = at((random() - 0.5) * 2 * Math.max(0, half - 1.1));
          put(random() < 0.14 ? "agave" : random() < 0.14 ? "cycad" : "shrub", { ...q, facing: random() * 6, tint: pick(tones), size: 0.7 + random() * 0.6 });
          if (wave > 0.5 && roadDistance(q.x, q.z) > 0.5) post(q, 0.5);
        }
      }
    }
    // The name of the avenue, at the end of the longest strip nearest the town.
    const main = [...MEDIANS].sort((p, q) => Math.abs(areaOf(q)) - Math.abs(areaOf(p)))[1] ?? MEDIANS[0]!;
    const tip = main.reduce((p, q) => (q.x > p.x ? q : p));
    const middle = { x: main.reduce((sum, p) => sum + p.x, 0) / main.length, z: main.reduce((sum, p) => sum + p.z, 0) / main.length };
    const reach = Math.hypot(middle.x - tip.x, middle.z - tip.z);
    const [ix, iz] = [(middle.x - tip.x) / reach, (middle.z - tip.z) / reach];
    /** Metres of green to one side of the line through the strip. */
    const across = (d: number, side: 1 | -1) => {
      let w = 0;
      while (w < 14 && contains(main, tip.x + (ix * d - iz * w * side), tip.z + (iz * d + ix * w * side))) w += 0.25;
      return w;
    };
    // The first place wide enough for the letters, or else the widest.
    let [inset, best, aside] = [3, 0, 0];
    for (let d = 3; d < 60 && best < 9.4; d += 0.5) {
      const [right, left] = [across(d, 1), across(d, -1)];
      if (right > 0 && left > 0 && right + left > best) [inset, best, aside] = [d, right + left, (right - left) / 2];
    }
    const sign = { x: tip.x + ix * inset - iz * aside, z: tip.z + iz * inset + ix * aside, facing: Math.atan2(-ix, -iz) };
    for (const thing of ["hedge", "tuft", "shrub", "agave", "cycad"] as const) {
      garden.things[thing] = garden.things[thing]?.filter((q) => Math.hypot(q.x - sign.x, q.z - sign.z) > 5 && !((q.x - sign.x) * ix + (q.z - sign.z) * iz < 1 && Math.hypot(q.x - sign.x, q.z - sign.z) < inset + 3));
    }
    // Letters as large as the strip allows.
    const size = Math.min(1, (best - 0.9) / 8);
    put("idjen", { ...sign, size });
    for (let u = -3.6; u <= 3.6; u += 0.6) post({ x: sign.x + Math.cos(sign.facing) * u * size, z: sign.z - Math.sin(sign.facing) * u * size }, 0.4);

    // Both outer sides: two rows of royal palms with a pale footpath between them.
    let turn = 0;
    for (const kerb of KERBS) {
      if (MEDIANS.includes(kerb)) continue;
      const line = createPath(kerb, true);
      for (let d = 0; d < line.length; d += 1.75) {
        const p = line.at(d);
        if (!onIjen(p, 1)) continue;
        const n = awayFromRoad(p.x, p.z);
        const at = (v: number) => ({ x: p.x + n.x * v, z: p.z + n.z * v });
        const clear = (v: number, room: number) => {
          const q = at(v);
          return !atGate(q) && Math.abs(roadDistance(q.x, q.z) - v) < 0.3 && !blocked(q.x, q.z, room) && ![...CROSSINGS, ...SIGNALS].some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 3.4);
        };
        turn++;
        const facing = Math.atan2(-n.x, -n.z);
        if (turn % 4 === 0) {
          if (clear(1.25, 0.5)) garden.palms.push({ ...at(1.25), size: 0.95 + random() * 0.25 });
          if (clear(5.6, 0.7)) garden.palms.push({ ...at(5.6), size: 0.85 + random() * 0.3 });
        } else if (turn % 12 === 2) {
          if (clear(0.95, 0.4)) lamp(at(0.95), facing, "ijen-lamp");
        } else if (clear(1.2, 0.5) && random() < 0.75) {
          const plant = pick(["shrub", "agave", "tuft", "cycad", "tuft"] as const);
          put(plant, { ...at(0.9 + random() * 0.6), facing: random() * 6, tint: pick(random() < 0.6 ? LEAF : YELLOW), size: plant === "shrub" ? 0.55 : 0.85 });
        }
        if (turn % 3 !== 1 && clear(5.2, 0.5) && random() < 0.6) put("shrub", { ...at(5 + random()), facing: random() * 6, tint: pick(LEAF), size: 0.6 + random() * 0.4 });
        // The old green cycle lane shows in worn stretches.
        if (turn % 14 < 5) {
          const q = line.at(d + 1.75);
          const m = awayFromRoad(q.x, q.z);
          if (mainDistance(p.x - n.x * 2, p.z - n.z * 2) < -1.5) garden.paint.push({ points: [{ x: p.x - n.x * 0.5, z: p.z - n.z * 0.5 }, { x: p.x - n.x * 1.7, z: p.z - n.z * 1.7 }, { x: q.x - m.x * 1.7, z: q.z - m.z * 1.7 }, { x: q.x - m.x * 0.5, z: q.z - m.z * 0.5 }], colour: "#4f9a86" });
        }
      }
    }
  }
}
