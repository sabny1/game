// The pavements of Kayutangan as they are today: green and gold lamps in beds of
// plants, benches that look along the street, tiles crossed by dark lines, the gate
// of the kampung and a small locomotive near the church. After photographs from the
// owner of the project; where each piece stands is ours. docs/kayutangan.md has sources.
import { onPlot } from "./cafe.ts";
import { awayFromRoad, createPath, createRandom, CROSSINGS, KERBS, mainDistance, type Point, ROADS, roadDistance, SIGNALS } from "./layout.ts";
import type { Post } from "./walk.ts";

const MAIN = ROADS.filter(({ name, kind, width }) => kind === 0 && width > 10 && /Basuki R/.test(name));

/** Is this on Kayutangan's main street or the pavement beside it? */
export function onKayutangan({ x, z }: Point, beside = 6): boolean {
  return MAIN.some(({ path, width, extent: [x0, z0, x1, z1] }) => {
    const reach = width / 2 + beside;
    if (x < x0 - reach || x > x1 + reach || z < z0 - reach || z > z1 + reach) return false;
    return path.points.some((a, i) => {
      const b = path.points[i + 1];
      if (!b) return false;
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(a.x + dx * t - x, a.z + dz * t - z) < reach;
    });
  });
}

/** Something that stands somewhere. Its front looks towards (sin facing, cos facing). */
export interface Stand extends Point {
  facing: number;
}
export type Thing = "lamp" | "bench" | "plants-a" | "plants-b" | "cart" | "stall" | "table" | "counter" | "cycad" | "chalkboard" | "globe" | "tuft" | "bush" | "croton" | "tub" | "urn" | "shrub" | "hedge" | "agave" | "bowl" | "rail" | "post" | "fence" | "flag" | "globes" | "hut" | "mast" | "ijen-lamp" | "idjen" | "bollard" | "bin" | "clock" | "phone" | "locomotive" | "gate";
export interface Bed {
  from: Point;
  to: Point;
}
export interface Onlooker extends Stand {
  model: string;
  colour: string;
  /** Metres above the pavement. */
  lift?: number;
  /** What they are here for, and with whom. */
  kind?: "chat" | "eat";
  group?: number;
}

/** The mouth of Gang 4, seen from the street, as in the photographs. */
export const GATE: Stand = { x: 170, z: 529.2, facing: Math.PI };
/** On the traffic island near the church. */
export const LOCOMOTIVE: Stand = { x: 334, z: 407, facing: 0.6 };
/** Walkers keep to this distance from the kerb, clear of benches. */
export const WALKWAY = 3.2;

const SIZE: Partial<Record<Thing, number>> = { lamp: 0.24, cart: 0.85, stall: 0.95, table: 0.6, counter: 0.6, chalkboard: 0.3, globe: 0.15, bollard: 0.24, bin: 0.28, clock: 0.34, phone: 0.6 };

export function planKayutangan(blocked: (x: number, z: number, room: number) => boolean) {
  const random = createRandom(404);
  const things = {} as Record<Thing, Stand[]>;
  const put = (thing: Thing, at: Stand) => (things[thing] ??= []).push(at);
  const beds: Bed[] = [];
  const trees: Point[] = [];
  const people: Onlooker[] = [];
  const near = (p: Point, list: readonly Point[], room: number) => list.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < room);
  const crossing = (p: Point) => CROSSINGS.some((c) => Math.hypot(p.x - c.x, p.z - c.z) < c.width / 2 + 2.4) || near(p, SIGNALS, 2.5);
  const watch = (x: number, z: number, facing: number, group: number, kind: "chat" | "eat" = "chat") => people.push({ x, z, facing, kind, group, model: "", colour: "" });

  let extra = 0;
  for (const kerb of KERBS) {
    const line = createPath(kerb, true);
    const spot = (d: number, v: number) => {
      const at = line.at(d);
      const out = awayFromRoad(at.x, at.z);
      return { x: at.x + out.x * v, z: at.z + out.z * v, heading: at.heading, out };
    };
    // Lane mouths, corners and narrow bits interrupt the row.
    const open = (d: number) => {
      const p = spot(d, 1.4);
      return onKayutangan(p, 2.6) && Math.abs(mainDistance(p.x, p.z) - 1.4) < 0.2 && Math.abs(roadDistance(p.x, p.z) - 1.4) < 0.2 && !blocked(p.x, p.z, 0.8) && !onPlot(p, 1) && !crossing(p);
    };
    let start = -1;
    for (let d = 0; d <= line.length + 1; d += 1) {
      if (d <= line.length && open(d)) {
        if (start < 0) start = d;
        continue;
      }
      if (start < 0) continue;
      const [from, to] = [start, d - 1];
      start = -1;
      if (to - from < 5) continue;
      // Stone balls keep cars off at both ends.
      if (to - from > 12) for (const end of [from + 0.3, to - 0.3]) put("bollard", { ...spot(end, 0.5), facing: 0 });
      const lamps = Math.max(1, Math.round((to - from) / 10));
      for (let k = 0; k < lamps; k++) {
        const d0 = from + ((k + 0.5) / lamps) * (to - from);
        const at = spot(d0, 0.65);
        const facing = Math.atan2(at.out.x, at.out.z);
        put("lamp", { x: at.x, z: at.z, facing });
        // A bed around the foot of the lamp, planted densely.
        const [a, b] = [Math.max(from + 0.8, d0 - 2.6), Math.min(to - 0.8, d0 + 3.4)];
        for (let s = a; s < b - 0.4; s += 1.5) beds.push({ from: spot(s, 0.65), to: spot(Math.min(b, s + 1.5), 0.65) });
        for (let s = a + 0.35; s < b - 0.2; s += 0.62) {
          if (Math.abs(s - d0) < 0.3) continue;
          const p = spot(s, 0.65 + (random() - 0.5) * 0.12);
          put(random() < 0.6 ? "plants-a" : "plants-b", { x: p.x, z: p.z, facing: p.heading + Math.PI / 2 + (random() < 0.5 ? Math.PI : 0) });
        }
        extra++;
        const seat = (s: number, turn: number, v = 1.78) => {
          const p = spot(s, v);
          if (s > from + 0.5 && s < to - 0.5 && !blocked(p.x, p.z, 0.75)) put("bench", { x: p.x, z: p.z, facing: p.heading + turn });
        };
        // Benches look along the street, two and two.
        if (extra % 3 === 0) {
          seat(d0 - 1.5, 0);
          seat(d0 + 0.9, Math.PI);
        } else if (extra % 3 === 1) {
          seat(d0 + 0.2, 0);
          seat(d0 + 1.9, 0);
        } else seat(d0 + 1, Math.PI);
        const gap = spot(d0 + 4.4, 0.75);
        if (d0 + 5.4 < to) {
          if (extra % 5 === 0) put("bin", { x: gap.x, z: gap.z, facing });
          else if (extra % 5 !== 3) trees.push(gap);
        }
        // One big leafy plant in every other bed.
        if (extra % 2 === 0) put("cycad", { ...spot(d0 + 1.9, 0.65), facing: random() * 6 });
        // Tall stools at a shelf against the shop fronts.
        if (extra % 4 === 1) {
          const s = d0 - 3;
          let v = 4;
          while (v < 7 && !blocked(spot(s, v).x, spot(s, v).z, 0.2)) v += 0.05;
          const p = spot(s, v - 0.17);
          if (v < 7 && s > from) put("counter", { x: p.x, z: p.z, facing: Math.atan2(-p.out.x, -p.out.z) });
        }
        // A menu board and a round lamp before a shop that is open, and people about.
        if (extra % 4 === 3) {
          const p = spot(d0 - 2.4, 3.75);
          if (!blocked(p.x, p.z, 0.35) && roadDistance(p.x, p.z) > 0.3) put("chalkboard", { x: p.x, z: p.z, facing: p.heading + (random() < 0.5 ? 0.2 : Math.PI - 0.2) });
          const q = spot(d0 + 3.2, 3.9);
          if (!blocked(q.x, q.z, 0.3) && roadDistance(q.x, q.z) > 0.3) put("globe", { x: q.x, z: q.z, facing });
        }
        if (extra % 3 === 0) {
          const p = spot(d0 + 3.8, 2.1);
          if (!blocked(p.x, p.z, 0.8)) {
            watch(p.x, p.z, p.heading + 0.4, extra);
            watch(p.x + at.out.z * 0.75, p.z - at.out.x * 0.75, p.heading + Math.PI - 0.3, extra);
            if (extra % 2) watch(p.x + at.out.x * 0.7 + at.out.z * 0.3, p.z + at.out.z * 0.7 - at.out.x * 0.3, facing + Math.PI, extra);
          }
        }
        // Somebody sells something where the pavement is wide.
        const wide = spot(d0 + 4.6, 2);
        if (extra % 7 === 2 && d0 + 6.6 < to && !blocked(wide.x, wide.z, 2.4)) {
          put(extra % 2 ? "cart" : "table", { x: wide.x, z: wide.z, facing });
          if (extra % 2) for (const s of [-0.45, 0.4]) watch(wide.x + at.out.x * 1.1 + at.out.z * s, wide.z + at.out.z * 1.1 - at.out.x * s, facing + Math.PI, extra, "eat");
        }
      }
    }
  }

  // The gate, and what gathers around it.
  put("gate", GATE);
  const [gx, gz] = [GATE.x, GATE.z];
  for (const [thing, x, z, facing] of [["cart", 4.7, -1.4, Math.PI], ["stall", -5.2, -0.9, Math.PI + 0.1]] as const) if (!blocked(gx + x, gz + z, 0.4)) put(thing, { x: gx + x, z: gz + z, facing });
  for (const [x, z, facing] of [[-3.6, -3.4, 0.9], [-3.0, -3.1, -1.2], [4.4, -2.7, 0.1], [5.1, -2.8, -0.2], [3.3, -3.6, 2.6], [-5.2, -2.4, 0.2]] as const) if (roadDistance(gx + x, gz + z) > 0.35) watch(gx + x, gz + z, facing, x < -4 ? 9001 : x < 0 ? 9002 : 9003);
  put("locomotive", LOCOMOTIVE);
  put("clock", { x: LOCOMOTIVE.x - 6, z: LOCOMOTIVE.z - 6, facing: 0.6 });

  const posts: Post[] = [];
  for (const [thing, radius] of Object.entries(SIZE) as [Thing, number][]) for (const { x, z } of things[thing] ?? []) posts.push({ x, z, radius });
  for (const { x, z, facing } of things.bench ?? []) for (const s of [-0.32, 0.32]) posts.push({ x: x + Math.cos(facing) * s, z: z - Math.sin(facing) * s, radius: 0.3 });
  for (const s of [-1.78, 1.78]) posts.push({ x: gx + s * Math.cos(GATE.facing), z: gz - s * Math.sin(GATE.facing), radius: 0.36 });
  for (const s of [-1.7, 0, 1.6]) posts.push({ x: LOCOMOTIVE.x + Math.sin(LOCOMOTIVE.facing) * s, z: LOCOMOTIVE.z + Math.cos(LOCOMOTIVE.facing) * s, radius: 1.35 });
  for (const { x, z } of trees) posts.push({ x, z, radius: 0.22 });
  const clear = (p: Point, radius: number) => posts.every((post) => Math.hypot(p.x - post.x, p.z - post.z) > radius + post.radius);
  // A phone box past the coffee shop, at the first spot where nothing else stands.
  for (let step = 0; step < 60; step++) {
    const box = { x: 58 - step * 0.5, z: 510.4 };
    if (blocked(box.x, box.z, 0.7) || mainDistance(box.x, box.z) < 1.9 || !clear(box, SIZE.phone! + 0.35)) continue;
    put("phone", { ...box, facing: 0 });
    posts.push({ ...box, radius: SIZE.phone! });
    break;
  }
  // Nobody stands inside a cart, or in somebody else.
  const taken: Post[] = [];
  const standing = people.filter(({ x, z }) => {
    const free = clear({ x, z }, 0.26) && taken.every((post) => Math.hypot(x - post.x, z - post.z) > 0.54);
    if (free) taken.push({ x, z, radius: 0.28 });
    return free;
  });
  return { things, beds, trees, people: standing, posts };
}
export type Kayutangan = ReturnType<typeof planKayutangan>;
