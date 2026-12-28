// Where in town there is something to do: benches to sit on, lawns to exercise on, shop
// windows, front yards to sweep, zebra crossings, and the Sunday market on Jalan Ijen.
// scripts/bake-city.mjs works it out once and saves it with the town.
import { inHall, onPlot } from "./cafe.ts";
import { inTuguPark, onIjen, type Planted } from "./gardens.ts";
import { SHOWROOM_PLOT, showroomDoor } from "../showroom/place.ts";
import { WORKSHOP_PLOT } from "../workshop/place.ts";
import { atGate, HOME_PLOT } from "./home.ts";
import { neighbours } from "./kampung.ts";
import { onKayutangan, type Onlooker, type Stand, type Thing } from "./kayutangan.ts";
import { awayFromRoad, contains, createPath, createRandom, CROSSINGS, LANDMARKS, mainDistance, type Path, planRoutes, type Point, roadDistance, ROADS, SIGNALS, type Town } from "./layout.ts";
import { courtSize, fromPark, PARKS } from "./parks.ts";
import type { Post } from "./walk.ts";

const DOOR = showroomDoor();
export const SPOT_KINDS = ["sit", "train", "wait", "shop", "sweep", "chat", "eat", "sell", "lane"] as const;
export type SpotKind = (typeof SPOT_KINDS)[number];
export const PLACES = ["street", "ijen", "kayutangan", "park"] as const;
export type PlaceKind = (typeof PLACES)[number];

/** One person fits here. They look towards (sin facing, cos facing). */
export interface Spot extends Stand {
  kind: SpotKind;
  place: PlaceKind;
  /** People with the same number belong together. */
  group?: number;
  /** Metres above the pavement. */
  lift?: number;
  /** Only while the Sunday market is on. */
  market?: 1;
}
/** A way over the road: from pavement to pavement, with the zebra in between. */
export interface Zebra extends Point {
  /** Direction from the first end to the second. */
  heading: number;
  width: number;
  ends: [ZebraEnd, ZebraEnd];
}
export interface ZebraEnd extends Point {
  /** The stretch of pavement it joins, and how far along. */
  walk: number;
  distance: number;
}
export interface Market {
  /** `goods` picks what lies on the table, `tint` the colour of the canopy. */
  stalls: (Stand & { goods: number; tint: string })[];
  /** Across each carriageway at both ends. */
  gates: (Point & { heading: number; width: number })[];
  walks: Point[][];
}

/** The closed part of Jalan Ijen: from the crossing with Semeru to the one with Wilis. */
export const inMarket = (p: Point) => p.x > -568 && p.x < -394 && p.z > 1330 && p.z < 1450 && onIjen(p, 3);
const placeOf = (p: Point): PlaceKind => (onKayutangan(p, 7) ? "kayutangan" : inTuguPark(p) ? "park" : onIjen(p, 9) ? "ijen" : "street");
const away = Math.PI;

export function planSpots(
  { buildings, benches, blocked, solid }: Pick<Town, "buildings" | "benches" | "blocked" | "solid">,
  walks: readonly Point[][],
  onlookers: readonly Onlooker[],
  things: Partial<Record<Thing, Stand[]>>,
  gardens: Partial<Record<Thing, Planted[]>>,
  posts: readonly Post[],
) {
  const random = createRandom(909);
  const spots: Spot[] = [];
  let groups = 0;
  const CELL = 6;
  const cells = new Map<string, Post[]>();
  const keyOf = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  const occupy = (post: Post) => cells.set(keyOf(post.x, post.z), [...(cells.get(keyOf(post.x, post.z)) ?? []), post]);
  posts.forEach(occupy);
  /** Is there room for somebody, and for whatever they do? */
  const free = ({ x, z }: Point, room: number) => {
    if (blocked(x, z, room) || contains(HOME_PLOT, x, z) || contains(WORKSHOP_PLOT, x, z) || contains(SHOWROOM_PLOT, x, z) || Math.hypot(x - DOOR.x, z - DOOR.z) < 5 || atGate({ x, z })) return false;
    for (const dx of [-CELL, 0, CELL]) for (const dz of [-CELL, 0, CELL]) if (cells.get(keyOf(x + dx, z + dz))?.some((post) => Math.hypot(post.x - x, post.z - z) < room + post.radius)) return false;
    return true;
  };
  const put = (spot: Omit<Spot, "place"> & { place?: PlaceKind }, room = 0.35) => {
    spots.push({ place: placeOf(spot), ...spot });
    occupy({ x: spot.x, z: spot.z, radius: room });
  };
  /** Two or three people round a point, each looking at the others. */
  const circle = (middle: Point, count: number, turn: number) => {
    const group = ++groups;
    for (let k = 0; k < count; k++) {
      const a = turn + (k / count) * Math.PI * 2 + (count === 2 ? 0 : 0.2);
      put({ kind: "chat", x: middle.x + Math.sin(a) * 0.52, z: middle.z + Math.cos(a) * 0.52, facing: a + away + (count === 2 ? 0.25 : 0), group });
    }
  };

  // Seats. Two people fit on a bench.
  for (const bench of [...benches, ...(things.bench ?? []), ...(gardens.bench ?? [])]) {
    const group = ++groups;
    for (const s of [-0.34, 0.34]) spots.push({ kind: "sit", place: placeOf(bench) === "street" ? "park" : placeOf(bench), x: bench.x + Math.cos(bench.facing) * s, z: bench.z - Math.sin(bench.facing) * s, facing: bench.facing, group });
  }
  // What stands in Kayutangan was drawn after photographs, so its people are planned there.
  for (const { x, z, facing, lift, kind = "chat", group } of onlookers) put({ kind, x, z, facing, ...(lift && { lift }), ...(group && { group: 100000 + group }) });
  for (const { x, z, facing, lift } of neighbours().map((n) => ({ ...n, lift: -0.15 }))) spots.push({ kind: "lane", place: "kayutangan", x, z, facing, lift });
  // Whoever owns the cart stands behind it.
  for (const thing of ["cart", "stall"] as const) {
    for (const { x, z, facing } of things[thing] ?? []) {
      const at = { x: x - Math.sin(facing) * 0.95, z: z - Math.cos(facing) * 0.95 };
      if (roadDistance(at.x, at.z) > 0.4) put({ kind: "sell", ...at, facing });
    }
  }

  // Shelves against the shop fronts, with room for two.
  for (const { x, z, facing } of things.counter ?? []) {
    const group = ++groups;
    for (const s of [-0.38, 0.38]) put({ kind: "eat", x: x + Math.sin(facing) * 0.5 + Math.cos(facing) * s, z: z + Math.cos(facing) * 0.5 - Math.sin(facing) * s, facing: facing + away, group }, 0.2);
  }

  // Parks: exercise on the grass and beside the court.
  for (const park of PARKS) {
    if (park.kind === "grove") continue;
    const reach = park.kind === "court" ? courtSize(park.radius).w * 0.55 : park.radius * 0.3;
    const count = park.radius > 12 ? 4 : 2;
    for (let k = 0; k < count; k++) {
      const a = ((k + 0.5) / count) * Math.PI * 2;
      const p = fromPark(park, Math.sin(a) * reach, Math.cos(a) * reach);
      if (free(p, 1)) put({ kind: "train", place: "park", ...p, facing: park.facing + (count > 2 ? 0.2 * k : a) }, 1);
    }
  }
  // Round the Tugu, on the ring path outside the pond.
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2 + 0.2;
    const p = { x: LANDMARKS.tugu.x + Math.sin(a) * 33.4, z: LANDMARKS.tugu.z + Math.cos(a) * 33.4 };
    if (free(p, 0.9)) put({ kind: "train", place: "park", ...p, facing: a }, 0.9);
  }

  // Along the pavements.
  walks.forEach((points) => {
    const line = createPath([...points]);
    const from = random() * 14;
    const heritage = placeOf(line.at(line.length / 2)) === "kayutangan";
    // Kayutangan is one long row of shop windows.
    for (let d = 3 + from; d < line.length - 3; d += heritage ? 4 + random() * 3 : 9 + random() * 7) {
      const at = line.at(d);
      const out = awayFromRoad(at.x, at.z);
      const aside = mainDistance(at.x, at.z);
      const spot = (v: number) => ({ x: at.x + out.x * (v - aside), z: at.z + out.z * (v - aside) });
      const place = placeOf(at);
      const roll = heritage ? 0.2 + random() : random();
      const crossing = CROSSINGS.some((c) => Math.hypot(c.x - at.x, c.z - at.z) < c.width / 2 + 5);
      if (roll < 0.26 && !crossing) {
        const p = spot(0.95);
        if (free(p, 0.4)) put({ kind: "wait", ...p, facing: Math.atan2(-out.x, -out.z) });
      } else if (roll < 0.56) {
        // By the kerb or against the garden wall, clear of whoever walks by.
        for (const v of random() < 0.5 ? [aside + 1.7, 1.0] : [1.0, aside + 1.7]) {
          const p = spot(v);
          if (!free(p, 0.95) || roadDistance(p.x, p.z) < 0.85) continue;
          circle(p, random() < 0.6 ? 2 : 3, random() * 6);
          break;
        }
      } else if (roll < 0.64 && place === "ijen") {
        const p = spot(aside + 0.7);
        if (free(p, 0.7)) put({ kind: "sweep", ...p, facing: at.heading + away * Math.round(random()) }, 0.8);
      } else {
        // Look for a wall to look at, if there is a shop in it.
        let v = aside + 0.6;
        while (v < 8 && !solid(spot(v).x, spot(v).z, 0.2)) v += 0.1;
        const p = spot(v - 0.45);
        const wall = spot(v + 0.6);
        const shop = place === "kayutangan" || buildings.some(({ style, points, x, z }) => (style === "shop" || style === "modern" || style === "hall") && Math.abs(x - wall.x) < 40 && Math.abs(z - wall.z) < 40 && contains(points, wall.x, wall.z));
        if (v < 8 && shop && free(p, 0.28) && roadDistance(p.x, p.z) > 1) put({ kind: "shop", ...p, facing: Math.atan2(out.x, out.z) });
      }
    }
  });

  // Front yards.
  for (const { style, walls } of buildings) {
    if (!/home|villa|house|shop/.test(style) || random() > 0.22) continue;
    const front = walls.filter((wall) => wall.role && wall.length > 4).sort((a, b) => b.role - a.role || b.length - a.length)[0];
    if (!front) continue;
    const t = 0.3 + random() * 0.4;
    const n = { x: Math.sin(front.facing), z: Math.cos(front.facing) };
    const p = { x: front.ax + (front.bx - front.ax) * t + n.x * 1.7, z: front.az + (front.bz - front.az) * t + n.z * 1.7 };
    const gap = roadDistance(p.x, p.z);
    if (gap > 0.7 && gap < 16 && free(p, 0.75)) put({ kind: "sweep", ...p, facing: front.facing + (random() - 0.5) * 2.4 }, 0.8);
  }

  const bays = planBays((p, room) => free(p, room));
  const market = planMarket(put);
  return { bays, spots: spots.filter((p) => !inHall(p) && !onPlot(p, 0)), zebras: planZebras(walks), market };
}

/** Crossings with a pavement at either end. Those at traffic lights are left to the lights. */
function planZebras(walks: readonly Point[][]): Zebra[] {
  const lines = walks.map((points) => createPath([...points]));
  const join = (p: Point): ZebraEnd | null => {
    let best: ZebraEnd | null = null;
    let near = 4.5;
    lines.forEach((line: Path, walk) => {
      const first = line.points[0]!;
      if (Math.hypot(first.x - p.x, first.z - p.z) > line.length + 6) return;
      for (let d = 0; d <= line.length; d += 0.5) {
        const at = line.at(d);
        const gap = Math.hypot(at.x - p.x, at.z - p.z);
        if (gap < near) [near, best] = [gap, { ...p, walk, distance: d }];
      }
    });
    return best;
  };
  return CROSSINGS.flatMap(({ x, z, heading, width }) => {
    if (SIGNALS.some((s) => Math.hypot(s.x - x, s.z - z) < 16)) return [];
    const across = { x: Math.cos(heading), z: -Math.sin(heading) };
    const ends = [1, -1].map((side) => {
      // The map's width is rough: go on until there is pavement.
      let v = 1.5;
      const at = () => ({ x: x + across.x * side * v, z: z + across.z * side * v });
      while (v < width / 2 + 6 && roadDistance(at().x, at().z) < 0.75) v += 0.1;
      return { end: join(at()), v };
    });
    const [a, b] = [ends[0]!.end, ends[1]!.end];
    if (!a || !b) return [];
    return [{ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, heading: Math.atan2(-(b.x - a.x), -(b.z - a.z)), width: Math.hypot(a.x - b.x, a.z - b.z) - 1.4, ends: [a, b] }];
  });
}

/** Behind the kerb at the left of traffic: room to back a car in without blocking the pavement. */
export interface Bay extends Point {
  /** The nose points at the street. */
  heading: number;
  route: number;
  /** Where along the route the bay is, and metres from the lane to its middle. */
  distance: number;
  deep: number;
}
/** How a car backs in: round a quarter of a circle, then straight. */
export const BACKING = 5;
function planBays(free: (p: Point, room: number) => boolean): Bay[] {
  const bays: Bay[] = [];
  planRoutes().forEach(({ path }, route) => {
    for (let d = 0; d < path.length; d += 2) {
      const lane = path.at(d);
      if (bays.some((bay) => Math.hypot(bay.x - lane.x, bay.z - lane.z) < 26)) continue;
      const ahead = { x: -Math.sin(lane.heading), z: -Math.cos(lane.heading) };
      const left = { x: ahead.z, z: -ahead.x };
      const spot = (along: number, v: number) => ({ x: lane.x + ahead.x * along + left.x * v, z: lane.z + ahead.z * along + left.z * v });
      let kerb = 0;
      while (kerb < 6 && roadDistance(spot(0, kerb).x, spot(0, kerb).z) < 0) kerb += 0.2;
      if (kerb >= 6) continue;
      const deep = kerb + 3.5 + 2.3;
      if (deep < BACKING + 1) continue;
      const land = [];
      for (let v = kerb + 0.4; v <= deep + 2.4; v += 0.8) for (const along of [-1.1, 0, 1.1, ...(v < BACKING + 1 ? [2.2] : [])]) land.push(spot(along, v));
      if (!land.every((p) => roadDistance(p.x, p.z) > 0.2 && free(p, 0.35)) || inMarket(spot(0, 0))) continue;
      // The way on must be straight here.
      if (Math.abs(Math.sin(path.at(d + 9).heading - lane.heading)) > 0.12) continue;
      bays.push({ ...spot(0, deep), heading: lane.heading - Math.PI / 2, route, distance: d, deep });
    }
  });
  return bays;
}

const CANOPIES = ["#b8322a", "#2c5f9e", "#d9a02b", "#e6e1d4", "#2f7d4f", "#c8642c"];
export const GOODS = 4;
/** Stalls along the outer edges of both carriageways, and people strolling between them. */
function planMarket(put: (spot: Omit<Spot, "place">, room?: number) => void): Market {
  const market: Market = { stalls: [], gates: [], walks: [] };
  const lanes = ROADS.filter(({ name, kind }) => kind === 0 && /Besar Ijen/.test(name));
  let k = 0;
  let group = 200000;
  for (const { path, width } of lanes) {
    if (path.length < 60) continue;
    const inside: number[] = [];
    for (let d = 0; d <= path.length; d += 1) if (inMarket(path.at(d))) inside.push(d);
    if (inside.length < 40) continue;
    const [from, to] = [inside[0]!, inside[inside.length - 1]!];
    const spot = (d: number, v: number) => {
      const at = path.at(d);
      return { x: at.x + Math.cos(at.heading) * v, z: at.z - Math.sin(at.heading) * v, heading: at.heading };
    };
    // The side with the houses is the one where another road is far away.
    const middle = (from + to) / 2;
    const other = (v: number) => Math.min(...lanes.filter((r) => r.path !== path).flatMap((r) => r.path.points.map((p) => Math.hypot(p.x - spot(middle, v).x, p.z - spot(middle, v).z))));
    const side = other(6) > other(-6) ? 1 : -1;
    for (const d of [from, to]) market.gates.push({ ...spot(d, 0), width });
    market.walks.push(...[-2.6, -0.9, 0.8].map((v) => Array.from({ length: Math.floor((to - from - 6) / 3) }, (_, i) => spot(from + 3 + i * 3, v * side)).map(({ x, z }) => ({ x, z }))));
    for (let d = from + 5; d < to - 4; d += 3.4) {
      k++;
      if (k % 7 === 0) continue;
      const at = spot(d, (width / 2 - 1.25) * side);
      const beyond = spot(d, (width / 2 + 0.7) * side);
      // Not across the mouth of a side street.
      if (roadDistance(beyond.x, beyond.z) <= 0.2) continue;
      const facing = Math.atan2(-Math.cos(at.heading) * side, Math.sin(at.heading) * side);
      const n = { x: Math.sin(facing), z: Math.cos(facing) };
      const right = { x: n.z, z: -n.x };
      market.stalls.push({ x: at.x, z: at.z, facing, goods: (k * 5 + Math.floor(k / 3)) % GOODS, tint: CANOPIES[(k * 7) % CANOPIES.length]! });
      const by = (out: number, along: number) => ({ x: at.x + n.x * out + right.x * along, z: at.z + n.z * out + right.z * along });
      group++;
      put({ kind: "sell", ...by(-0.72, 0.1), facing, market: 1, group }, 0.1);
      put({ kind: "shop", ...by(1.3, -0.35), facing: facing + away + 0.1, market: 1 }, 0.1);
      if (k % 2) put({ kind: k % 4 === 1 ? "eat" : "shop", ...by(1.42, 0.5), facing: facing + away - 0.2, market: 1 }, 0.1);
    }
  }
  return market;
}
