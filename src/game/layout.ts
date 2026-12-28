// The town: central Malang at full scale, taken from OpenStreetMap by
// scripts/build-map.mjs. Pure data and maths, no rendering, so it can be tested.
//
// Axes: +x and +z in metres. The town is turned so that Jalan Basuki Rahmat runs
// along x at the coffee shop; NORTH says where true north went.
import { inKampung, LOT_WALLS, LOTS } from "./kampung.ts";
import { AVENUE_GONE } from "./avenue.ts";
import { PHOTO_HOUSES, PHOTO_YARDS } from "./photo-houses.ts";
import { cafeWalls, KEDAI, onPlot } from "./cafe.ts";
import { distroWalls } from "./distro.ts";
import { SHOWROOM_PLOT, showroomDoor } from "../showroom/place.ts";
import { WORKSHOP_PLOT, YARD_LAMP } from "../workshop/place.ts";
import { atEntrance, STATION_PLOTS, stationWalls } from "./stations.ts";
import { atGate, HOME_PLOT, HOME_TREES, homeWalls } from "./home.ts";
import map from "./malang-map.json" with { type: "json" };
import { renovate } from "./renovate.ts";
import { inPark, type Planting, plantParks } from "./parks.ts";
import { type Channel, inChannel, traceChannels } from "./river.ts";
import { createRoadMap, type Point, type RoadKind } from "./roads.ts";
import { SEMERU, waterBarriers } from "./barriers.ts";
import { KAHURIPAN_GONE, KAHURIPAN_OPEN } from "./kahuripan.ts";
import { RING_GATES, RING_HOUSES, RING_YARDS, ringBarriers, ringPosts } from "./ring.ts";
import { ROW, rowBarriers, rowPosts } from "./row.ts";

export type { Point };
export { KEDAI };
export const CURB_HEIGHT = 0.15;
/** Facades are assembled from pieces one bay wide and one floor high. */
export const BAY = 3;
export const FLOOR_HEIGHT = 3;
export const BOUNDS = map.bounds;
export const NORTH = map.north;
export const MAP_SOURCE = map.source;

const [SHOP_X, SHOP_CURB, SHOP_NODE] = map.shop as [number, number, number];
/** On the road in front of the shop, where the route ends. */
export const PARKING: Point = { x: SHOP_X, z: SHOP_CURB + 1.6 };
export const PARKING_RADIUS = 8.5;

/** Unit vector for a heading: 0 points at -z, positive turns left. */
export const forward = (heading: number): Point => ({ x: -Math.sin(heading), z: -Math.cos(heading) });
const headingOf = (dx: number, dz: number) => Math.atan2(-dx, -dz);

/** A small, fast, repeatable random number generator. */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Lines are stored as whole-number steps from point to point. */
function unpack(steps: readonly number[], unit: number): Point[] {
  const points: Point[] = [];
  let x = 0;
  let z = 0;
  for (let i = 0; i < steps.length; i += 2) {
    x += steps[i]!;
    z += steps[i + 1]!;
    points.push({ x: x * unit, z: z * unit });
  }
  return points;
}

// ---- Lines ----

export interface Path {
  points: Point[];
  length: number;
  closed: boolean;
  /** Position and heading after `distance` metres. Closed paths go round. */
  at(distance: number): Point & { heading: number };
  /** Only the position, which is cheaper. */
  spot(distance: number): Point;
}

export function createPath(points: Point[], closed = false): Path {
  const line = closed ? [...points, points[0]!] : points;
  const marks = [0];
  for (let i = 1; i < line.length; i++) {
    marks.push(marks[i - 1]! + Math.hypot(line[i]!.x - line[i - 1]!.x, line[i]!.z - line[i - 1]!.z));
  }
  const length = marks[marks.length - 1]!;
  const spot = (distance: number) => {
    const d = closed ? ((distance % length) + length) % length : Math.max(0, Math.min(length, distance));
    let low = 0;
    let high = marks.length - 2;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (marks[middle]! <= d) low = middle;
      else high = middle - 1;
    }
    const a = line[low]!;
    const b = line[low + 1]!;
    const t = (d - marks[low]!) / (marks[low + 1]! - marks[low]! || 1);
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  };
  return {
    points,
    length,
    closed,
    spot,
    at(distance) {
      const here = spot(distance);
      const back = spot(distance - 0.8);
      const front = spot(distance + 0.8);
      return { ...here, heading: headingOf(front.x - back.x, front.z - back.z) };
    },
  };
}

/** Cuts corners off a closed line until it reads as a curve. */
function soften(points: Point[], rounds: number): Point[] {
  let line = points;
  for (let round = 0; round < rounds; round++) {
    line = line.flatMap((a, i) => {
      const b = line[(i + 1) % line.length]!;
      return [
        { x: a.x * 0.75 + b.x * 0.25, z: a.z * 0.75 + b.z * 0.25 },
        { x: a.x * 0.25 + b.x * 0.75, z: a.z * 0.25 + b.z * 0.75 },
      ];
    });
  }
  return line;
}

// ---- Streets ----

export interface Road {
  name: string;
  kind: RoadKind;
  /** Kerb to kerb. */
  width: number;
  oneWay: boolean;
  from: number;
  to: number;
  path: Path;
  /** x0, z0, x1, z1 around its centre line. */
  extent: readonly [number, number, number, number];
}

const SHORT: [RegExp, string][] = [
  [/^Jalan /, "Jl. "],
  [/Jenderal|Jendral/, "Jend."],
  [/Brigadir/, "Brig."],
  [/Kyai Haji/, "KH"],
  [/Panglima Besar/, "Pangsar"],
  [/Haji Oemar Said/, "HOS"],
  [/Muhammad Husni/, "MH"],
  [/Insinyur Haji/, "Ir. H."],
  // Kayutangan's main street is known by this spelling on its own signs.
  [/Rachmat/, "Rahmat"],
];
const shorten = (name: string) => SHORT.reduce((text, [from, to]) => text.replace(from, to), name);

export const ROADS: Road[] = (map.roads as [number, RoadKind, number, number, number, number, number[]][]).map(
  ([name, kind, width, oneWay, from, to, line]) => {
    const points = unpack(line, 0.1);
    const xs = points.map((p) => p.x);
    const zs = points.map((p) => p.z);
    return {
      name: shorten(map.names[name]!),
      kind,
      width: width / 10,
      oneWay: oneWay === 1,
      from,
      to,
      path: createPath(points),
      extent: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] as const,
    };
  },
);

const shapeOf = ({ path, width, kind }: Road) => ({ points: path.points, width, kind });
const ALL = createRoadMap(ROADS.map(shapeOf));
const MAIN = createRoadMap(ROADS.filter(({ kind }) => kind === 0).map(shapeOf));

/** Metres to the nearest kerb: negative on the road, positive off it, at most 16. */
export const roadDistance = ALL.distance;
/** The same, counting main roads only. */
export const mainDistance = MAIN.distance;
/** The direction that leads away from the road fastest. */
export const awayFromRoad = ALL.away;

/** Moves a circle back onto the road when it touches a kerb. */
export function keepOnRoad(p: Point, radius: number): Point & { hit: boolean } {
  let { x, z } = p;
  let hit = false;
  for (let i = 0; i < 8; i++) {
    const over = roadDistance(x, z) + radius;
    if (over <= 0.002) break;
    hit = true;
    const out = awayFromRoad(x, z);
    x -= out.x * (over + 0.001);
    z -= out.z * (over + 0.001);
  }
  return { x, z, hit };
}

/** Kerb lines: land lies inside loops with a positive area. */
export const KERBS: Point[][] = map.kerbs.map((line) => unpack(line, 0.01));
export const areaOf = (points: readonly Point[]) =>
  points.reduce((sum, p, i) => {
    const q = points[(i + 1) % points.length]!;
    return sum + (p.x * q.z - q.x * p.z) / 2;
  }, 0);

// ---- Finding the way ----

export interface Place {
  road: Road;
  /** Metres from the start of the street. */
  along: number;
  /** Metres from its centre line. */
  away: number;
}

export function nearestRoad({ x, z }: Point, most: RoadKind = 2): Place {
  let best: Place | null = null;
  for (const road of ROADS) {
    if (road.kind > most) continue;
    const [x0, z0, x1, z1] = road.extent;
    if (best && Math.max(x0 - x, x - x1, z0 - z, z - z1) > best.away) continue;
    let walked = 0;
    const { points } = road.path;
    for (let i = 0; i + 1 < points.length; i++) {
      const a = points[i]!;
      const dx = points[i + 1]!.x - a.x;
      const dz = points[i + 1]!.z - a.z;
      const square = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / square));
      const away = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
      const length = Math.sqrt(square);
      if (!best || away < best.away) best = { road, along: walked + length * t, away };
      walked += length;
    }
  }
  return best!;
}

interface Leg {
  road: Road;
  forwards: boolean;
  to: number;
}
const LEGS = new Map<number, Leg[]>();
const addLeg = (from: number, leg: Leg) => LEGS.set(from, [...(LEGS.get(from) ?? []), leg]);
for (const road of ROADS) {
  addLeg(road.from, { road, forwards: true, to: road.to });
  addLeg(road.to, { road, forwards: false, to: road.from });
}

/** Riding against the traffic counts as a long detour, and alleys as a small one. */
const effort = (road: Road, forwards: boolean) =>
  (road.oneWay && !forwards ? 6 : 1) * (road.kind === 0 ? 1 : road.kind === 1 ? 1.25 : 1.7);

/** For every junction: the leg that starts the best way to `goal`. */
type Ways = Map<number, { cost: number; leg: Leg | null }>;
function waysTo(goals: readonly [node: number, cost: number][], cost: (road: Road, forwards: boolean) => number): Ways {
  const best: Ways = new Map();
  const queue: [number, number][] = [];
  const push = (item: [number, number]) => {
    let i = queue.push(item) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (queue[up]![0] <= item[0]) break;
      queue[i] = queue[up]!;
      i = up;
    }
    queue[i] = item;
  };
  const pop = () => {
    const top = queue[0]!;
    const last = queue.pop()!;
    if (queue.length > 0) {
      let i = 0;
      for (;;) {
        let child = i * 2 + 1;
        if (child >= queue.length) break;
        if (child + 1 < queue.length && queue[child + 1]![0] < queue[child]![0]) child++;
        if (queue[child]![0] >= last[0]) break;
        queue[i] = queue[child]!;
        i = child;
      }
      queue[i] = last;
    }
    return top;
  };
  for (const [node, start] of goals) {
    if (start >= (best.get(node)?.cost ?? Infinity)) continue;
    best.set(node, { cost: start, leg: null });
    push([start, node]);
  }
  while (queue.length > 0) {
    const [reached, node] = pop();
    if (reached > best.get(node)!.cost) continue;
    for (const { road, forwards, to } of LEGS.get(node)!) {
      // We search backwards from the goal, so this leg is driven the other way.
      const total = reached + road.path.length * cost(road, !forwards);
      if (total >= (best.get(to)?.cost ?? Infinity)) continue;
      best.set(to, { cost: total, leg: { road, forwards: !forwards, to: node } });
      push([total, to]);
    }
  }
  return best;
}
const RIDE = waysTo([[SHOP_NODE, 0]], effort);
const WALK = waysTo([[SHOP_NODE, 0]], () => 1);

const walkLeg = ({ road, forwards }: Leg) => (forwards ? road.path.points : [...road.path.points].reverse());

/** The corners of one street between two places on it, in the order they are passed. */
function between({ path: { points } }: Road, start: number, end: number): Point[] {
  const passed: Point[] = [];
  let walked = 0;
  points.forEach((p, i) => {
    if (i > 0) walked += Math.hypot(p.x - points[i - 1]!.x, p.z - points[i - 1]!.z);
    if (end > start ? walked > start + 0.5 && walked <= end + 0.01 : walked < start - 0.5 && walked >= end - 0.01) passed.push(p);
  });
  return end > start ? passed : passed.reverse();
}

/** The rest of this street, then whole streets up to where `ways` leads. Also gives the last junction. */
function wayAlong({ road, along }: Place, ways: Ways, onFoot: boolean) {
  const { path } = road;
  const rate = (forwards: boolean) => (onFoot ? 1 : effort(road, forwards));
  const ahead = (path.length - along) * rate(true) + ways.get(road.to)!.cost;
  const back = along * rate(false) + ways.get(road.from)!.cost;
  const forwards = ahead <= back;
  const points = between(road, along, forwards ? path.length : 0);
  let node = forwards ? road.to : road.from;
  for (;;) {
    const { leg } = ways.get(node)!;
    if (!leg) break;
    points.push(...walkLeg(leg).slice(1));
    node = leg.to;
  }
  return { points, node, cost: Math.min(ahead, back) };
}

/** Points along the streets from here to the coffee shop. */
export function routeToShop(from: Point, onFoot = false): Point[] {
  const { points } = wayAlong(nearestRoad(from), onFoot ? WALK : RIDE, onFoot);
  return points.length > 0 ? points : [{ x: SHOP_X, z: PARKING.z }];
}

/** Finds the way to any other door in town. */
export function createRoute(goal: Point, most: RoadKind = 1) {
  const { road, along } = nearestRoad(goal, most);
  const { path } = road;
  const last = path.at(along);
  const plan = (onFoot: boolean) => {
    const rate = (forwards: boolean) => (onFoot ? 1 : effort(road, forwards));
    return waysTo([[road.from, along * rate(true)], [road.to, (path.length - along) * rate(false)]], onFoot ? () => 1 : effort);
  };
  const known: Partial<Record<"walk" | "ride", Ways>> = {};
  return (from: Point, onFoot = false): Point[] => {
    const start = nearestRoad(from);
    const way = wayAlong(start, (known[onFoot ? "walk" : "ride"] ??= plan(onFoot)), onFoot);
    // Often it is simply further down the same street.
    if (start.road === road && (onFoot || !road.oneWay || start.along <= along)) return [...between(road, start.along, along), last];
    return [...way.points, ...between(road, way.node === road.from ? 0 : path.length, along), last];
  };
}

/** Length of a way, and the direction to follow a little way ahead. */
export function follow(from: Point, stops: readonly Point[], lookahead = 16) {
  let distance = 0;
  let here = from;
  let aim: Point | null = null;
  for (const stop of stops) {
    const leg = Math.hypot(stop.x - here.x, stop.z - here.z);
    if (!aim && distance + leg >= lookahead) {
      const t = (lookahead - distance) / leg;
      aim = { x: here.x + (stop.x - here.x) * t, z: here.z + (stop.z - here.z) * t };
    }
    distance += leg;
    here = stop;
  }
  aim ??= here;
  return { distance, heading: headingOf(aim.x - from.x, aim.z - from.z) };
}

export const guide = (from: Point, onFoot = false, lookahead?: number) => follow(from, routeToShop(from, onFoot), lookahead);

// ---- Buildings with a face of their own ----

export interface Landmark extends Point {
  /** Rotation about y. At 0 the front faces +z. */
  facing: number;
  width: number;
  depth: number;
}
export type LandmarkName = Exclude<keyof typeof map.landmarks, "twinNorth" | "twinSouth"> | "tugu";
/** The two corners of Semeru stand in the row of Kayutangan now: see row.ts. */
const { twinNorth: _north, twinSouth: _south, ...marked } = map.landmarks;
export const LANDMARKS = {
  tugu: { x: -1.4, z: 1.9, facing: 1.305, width: 56, depth: 56 },
  ...Object.fromEntries(
    Object.entries(marked).map(([name, [x, z, width, depth, facing]]) => [name, { x, z, width, depth, facing }]),
  ),
} as Record<LandmarkName, Landmark>;

/** A clear stretch of road outside Malang's old station. The scooter needs a road to be made on. */
export const SPAWN = (() => {
  const { x, z, facing, depth } = LANDMARKS.station;
  const door = { x: x + Math.sin(facing) * (depth / 2 + 12), z: z + Math.cos(facing) * (depth / 2 + 12) };
  const { road, along } = nearestRoad(door, 0);
  const at = road.path.at(along);
  return { x: at.x, z: at.z, heading: guide(at).heading };
})();

// ---- Traffic lights ----

export interface Signal extends Point {
  /** The way traffic drives when it meets this light. */
  heading: number;
  junction: number;
  /** Lights of one junction with the same phase turn green together. */
  phase: number;
  width: number;
}
export const SIGNALS: Signal[] = (map.signals as [number, number, number, number, number][]).reduce<Signal[]>(
  (list, [x, z, heading, junction, width]) => {
    const others = list.filter((s) => s.junction === junction);
    const alike = others.find((s) => Math.cos(s.heading - heading) > 0.7);
    const phase = alike?.phase ?? new Set(others.map((s) => s.phase)).size;
    list.push({ x, z, heading, junction, phase, width });
    return list;
  },
  [],
);
const PHASES = SIGNALS.reduce<number[]>((list, { junction, phase }) => {
  list[junction] = Math.max(list[junction] ?? 2, phase + 1);
  return list;
}, []);

/** Seconds of green for each phase, and of waiting before the next one. */
const GREEN_TIME = 9;
const CLEAR_TIME = 2.4;
/** True while cars at this light may drive on. */
export function isGreen({ junction, phase }: Signal, time: number): boolean {
  const cycle = GREEN_TIME + CLEAR_TIME;
  const now = (time + junction * 3.7) % (cycle * PHASES[junction]!);
  return Math.floor(now / cycle) === phase && now % cycle < GREEN_TIME;
}

/** Zebra crossings that are on the map. */
export const CROSSINGS = (map.crossings as [number, number, number, number][]).map(([x, z, heading, width]) => ({ x, z, heading, width }));

// ---- Traffic routes ----

export interface Route {
  path: Path;
  /** Where cars wait, in metres along the route. */
  stops: { distance: number; signal: Signal }[];
}

/** Round trips over main roads that respect every one-way street. */
let routesPlanned: Route[] | undefined;
/** Always the same routes, so they are planned once. */
export const planRoutes = () => (routesPlanned ??= createRoutes());

function createRoutes(count = 16): Route[] {
  const random = createRandom(12);
  const legal = new Map<number, Leg[]>();
  for (const [node, legs] of LEGS) {
    legal.set(node, legs.filter(({ road, forwards }) => road.kind === 0 && (forwards || !road.oneWay)));
  }
  /** Shortest legal drive that does not turn round on the spot. */
  const drive = (from: number, to: number, last: Road | null): Leg[] | null => {
    const start = `${from}`;
    const seen = new Map<string, { cost: number; leg: Leg; back: string }>();
    const open: { cost: number; node: number; key: string; road: Road | null }[] = [{ cost: 0, node: from, key: start, road: last }];
    while (open.length > 0) {
      let pick = 0;
      for (let i = 1; i < open.length; i++) if (open[i]!.cost < open[pick]!.cost) pick = i;
      const { cost, node, key, road: came } = open.splice(pick, 1)[0]!;
      if (node === to && key !== start) {
        const legs: Leg[] = [];
        for (let at = key; at !== start; at = seen.get(at)!.back) legs.unshift(seen.get(at)!.leg);
        return legs;
      }
      for (const leg of legal.get(node)!) {
        if (leg.road === came) continue;
        const next = `${ROADS.indexOf(leg.road)}${leg.forwards ? "f" : "b"}`;
        const total = cost + leg.road.path.length;
        if (total >= (seen.get(next)?.cost ?? Infinity)) continue;
        seen.set(next, { cost: total, leg, back: key });
        open.push({ cost: total, node: leg.to, key: next, road: leg.road });
      }
    }
    return null;
  };

  const nodes = [...legal].filter(([, legs]) => legs.length > 1).map(([node]) => node);
  const routes: Route[] = [];
  for (let attempt = 0; attempt < 400 && routes.length < count; attempt++) {
    // Every other trip passes the coffee shop.
    const stops = [attempt % 2 === 0 ? SHOP_NODE : nodes[Math.floor(random() * nodes.length)]!, nodes[Math.floor(random() * nodes.length)]!];
    const out = drive(stops[0]!, stops[1]!, null);
    const home = out && drive(stops[1]!, stops[0]!, out[out.length - 1]!.road);
    if (!out || !home || home[home.length - 1]!.road === out[0]!.road) continue;
    const legs = [...out, ...home];
    const length = legs.reduce((sum, { road }) => sum + road.path.length, 0);
    if (length < 700 || length > 5200) continue;
    routes.push(layRoute(legs, random() < 0.4));
  }
  return routes;
}

function layRoute(legs: Leg[], outside: boolean): Route {
  const lane: Point[] = [];
  for (const { road, forwards } of legs) {
    // Even spacing keeps the rounding of corners the same everywhere.
    const steps = Math.max(1, Math.round(road.path.length / 6));
    // Indonesia drives on the left. One-way streets have two lanes to choose from.
    // Where a barrier stands in between, they keep to the middle of their half.
    const nearest = road.name === SEMERU && road.width > 12 ? road.width / 4 : Math.min(road.width / 4, 2);
    const side = road.oneWay ? (outside ? -1 : 1) * nearest : road.width / 4;
    for (let k = 0; k < steps; k++) {
      const at = road.path.at((forwards ? (k + 0.5) / steps : 1 - (k + 0.5) / steps) * road.path.length);
      const left = forward(at.heading + (forwards ? 0 : Math.PI) + Math.PI / 2);
      lane.push({ x: at.x + left.x * side, z: at.z + left.z * side });
    }
  }
  const path = createPath(soften(lane, 2).map((p) => keepOnRoad(p, 1)), true);
  const stops: Route["stops"] = [];
  for (const signal of SIGNALS) {
    let best = { gap: signal.width * 0.6 + 0.5, distance: -1 };
    for (let d = 0; d < path.length; d += 1.5) {
      const at = path.at(d);
      const gap = Math.hypot(at.x - signal.x, at.z - signal.z);
      if (gap < best.gap && Math.cos(at.heading - signal.heading) > 0.6) best = { gap, distance: d };
    }
    if (best.distance >= 0) stops.push({ distance: best.distance, signal });
  }
  return { path, stops };
}

// ---- Buildings ----

/**
 * home: small and tile-roofed. shop: old row with shutters. house: the same with a
 * front door. villa: detached. modern and tower: concrete, glass, balconies.
 * hall: schools, offices and other large plain buildings. canopy: a roof on posts.
 */
export type Style = "home" | "shop" | "house" | "villa" | "modern" | "tower" | "hall" | "mosque" | "church" | "stadium" | "canopy";

export interface Wall {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  length: number;
  /** Rotation about y that makes a facade look outwards. */
  facing: number;
  /** Floors covered by a neighbour. */
  hidden: number;
  /** 0: side or back. 1: looks at a lane. 2: looks at a main street. */
  role: number;
}
export interface Building extends Point {
  style: Style;
  floors: number;
  walls: Wall[];
  points: Point[];
  /** Rectangles under tiled roofs. Wings of one building overlap. None: a flat roof. */
  roofs: Landmark[];
  /** Random numbers for whoever dresses the building. */
  colour: number;
  sign: number;
}

const readBuildings = (): Building[] => {
  const random = createRandom(2026);
  return (map.buildings as [number, number, number[][], number[], number[]][]).map(([style, floors, roofs, codes, line]) => {
    const points = unpack(line, 0.1);
    const walls = points.map((a, i): Wall => {
      const b = points[(i + 1) % points.length]!;
      const code = codes[i]!;
      return {
        ax: a.x,
        az: a.z,
        bx: b.x,
        bz: b.z,
        length: Math.hypot(b.x - a.x, b.z - a.z),
        facing: Math.atan2(b.z - a.z, -(b.x - a.x)),
        hidden: Math.floor(code / 3),
        role: code % 3,
      };
    });
    return {
      style: map.styles[style] as Style,
      floors,
      walls,
      points,
      roofs: roofs.map(([x, z, width, depth, facing]) => ({ x: x!, z: z!, width: width!, depth: depth!, facing: facing! })),
      x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
      z: points.reduce((sum, p) => sum + p.z, 0) / points.length,
      colour: Math.floor(random() * 1000),
      sign: Math.floor(random() * 1000),
    };
  });
};

/** A straight solid thing: a house wall, or a garden wall. */
export interface Barrier {
  ax: number;
  az: number;
  bx: number;
  bz: number;
}

/** Remembers barriers by map square, so each question looks at a few of them. */
export function createBarriers(cell = 12) {
  const cells = new Map<string, Barrier[]>();
  const none: Barrier[] = [];
  const all: Barrier[] = [];
  return {
    all: all as readonly Barrier[],
    add(b: Barrier) {
      all.push(b);
      for (let i = Math.floor((Math.min(b.ax, b.bx) - 1) / cell); i <= Math.floor((Math.max(b.ax, b.bx) + 1) / cell); i++) {
        for (let j = Math.floor((Math.min(b.az, b.bz) - 1) / cell); j <= Math.floor((Math.max(b.az, b.bz) + 1) / cell); j++) {
          const key = `${i},${j}`;
          const list = cells.get(key);
          if (list) list.push(b);
          else cells.set(key, [b]);
        }
      }
    },
    near: (x: number, z: number) => cells.get(`${Math.floor(x / cell)},${Math.floor(z / cell)}`) ?? none,
  };
}
export type Barriers = ReturnType<typeof createBarriers>;

export function nearestOn({ ax, az, bx, bz }: Barrier, x: number, z: number): Point {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return { x: ax + dx * t, z: az + dz * t };
}

export const contains = (points: readonly Point[], x: number, z: number) => {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i]!;
    const b = points[j]!;
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
};

/** The city hall's outline on the map: two wings bent towards the Tugu, and a yard behind. */
const CITY_HALL = [
  [138.8, 17], [129.3, 18.7], [122.3, -3.6], [107, 1], [108.9, 15.5], [111.4, 16], [106.6, 34.8], [104.1, 34.5], [93.1, 50.8], [104.9, 61.7], [128.3, 40.3], [133.2, 45.6],
  [101.6, 77.3], [76.6, 50.2], [89.9, 31.4], [86.7, 30.6], [87.5, 27.4], [84.8, 26.7], [88, 14.3], [90.7, 15], [91.7, 11.4], [94.9, 11.8], [92.1, -12.6], [127.6, -18],
].map(([x, z]) => ({ x: x!, z: z! }));
/** What a landmark covers. */
export const outlineOf = (name: LandmarkName, mark = LANDMARKS[name]): Point[] =>
  name === "cityHall" ? CITY_HALL
  : name === "tugu" ? Array.from({ length: 32 }, (_, k) => ({ x: mark.x + 28 * Math.sin((k / 16) * Math.PI), z: mark.z + 28 * Math.cos((k / 16) * Math.PI) }))
  : cornersOf(mark);

/** Corners of a landmark's plot. */
export const cornersOf = ({ x, z, facing, width, depth }: Landmark, extra = 0): Point[] => {
  const [c, s] = [Math.cos(facing), Math.sin(facing)];
  const [w, d] = [width / 2 + extra, depth / 2 + extra];
  return ([[-w, -d], [w, -d], [w, d], [-w, d]] as const).map(([u, v]) => ({ x: x + c * u + s * v, z: z - s * u + c * v }));
};

// ---- Gardens and planting ----

/** Water, rivers and railway lines, as flat shapes. */
export const WATER = map.water.map((line) => unpack(line, 0.1));
export const RIVERS = map.river.map((line) => unpack(line, 0.1));
export const RAILS = map.rails.map((line) => unpack(line, 0.1));

export interface Fence extends Barrier {
  facing: number;
  length: number;
  plot: number;
}

/** What stands in the way in town, and nothing else about it. */
export interface Solid {
  walls: Barriers;
  /** Outlines of everything with walls. The first few have a drawing of their own on the map. */
  houses: Point[][];
  special: number;
  /** Is there a building or a wall within `room` metres? */
  solid(x: number, z: number, room: number): boolean;
}

export interface Town extends Solid {
  buildings: Building[];
  /** Outlines of houses with a model of their own, built from photographs. */
  sites: Point[][];
  fences: Fence[];
  /** Trees on the map, then street and yard trees of our own. */
  trees: Point[];
  shrubs: Point[];
  lamps: (Point & { heading: number })[];
  benches: Planting["benches"];
  rivers: Channel[];
  /** Like `solid`, but the coffee shop's plot counts too. For planting and furniture. */
  blocked(x: number, z: number, room: number): boolean;
}

const loop = (points: readonly Point[]): Barrier[] =>
  points.map((a, i) => {
    const b = points[(i + 1) % points.length]!;
    return { ax: a.x, az: a.z, bx: b.x, bz: b.z };
  });

/** Houses built from photographs: around the Tugu and along Kayutangan. */
const SITES: Point[][] = [...RING_HOUSES, ...ROW.map(({ points }) => points), ...LOTS.map(({ points }) => points)];
/** The clothes shop on the ground floor of this house has walls of its own, with a door. */
const ENTERED = ROW.find(({ name }) => name === "dark-front")!.points;
/** The player's own plot and the workshop take the place of what the map has there. */
const CLEARED: Point[][] = [...SITES, ...PHOTO_YARDS, HOME_PLOT, WORKSHOP_PLOT, SHOWROOM_PLOT, ...STATION_PLOTS];
/** How much of an outline lies inside one of them, from 0 to 1. */
function covered(points: readonly Point[]) {
  const [xs, zs] = [points.map(({ x }) => x), points.map(({ z }) => z)];
  const box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] as const;
  const near = CLEARED.filter((site) => site.some(({ x, z }) => x > box[0] - 60 && x < box[2] + 60 && z > box[1] - 60 && z < box[3] + 60));
  if (!near.length) return 0;
  let [all, taken] = [0, 0];
  for (let x = box[0] + 0.4; x < box[2]; x += 0.8) {
    for (let z = box[1] + 0.4; z < box[3]; z += 0.8) {
      if (!contains(points, x, z)) continue;
      all++;
      if (near.some((site) => contains(site, x, z))) taken++;
    }
  }
  return all ? taken / all : 0;
}

/** A big building may lie mostly outside and still run through a photographed house. */
const cutsInto = (b: Building) =>
  [...PHOTO_HOUSES.map(({ points }) => points), WORKSHOP_PLOT, SHOWROOM_PLOT].some(([p, q, r]) => {
    if (Math.hypot(p!.x - b.x, p!.z - b.z) > 90) return false;
    let inside = 0;
    for (let i = 1; i < 20; i++) for (let j = 1; j < 20; j++) if (contains(b.points, p!.x + ((q!.x - p!.x) * i + (r!.x - q!.x) * j) / 20, p!.z + ((q!.z - p!.z) * i + (r!.z - q!.z) * j) / 20)) inside++;
    return inside > 22;
  });

/** Leaves out whatever our own houses stand in for, and shows neighbours' walls that this uncovers. */
function makeWay(everyone: Building[]): Building[] {
  // A house the map has in the army's yard, where the photograph shows open ground.
  const gone = everyone.filter((b) => covered(b.points) > 0.12 || cutsInto(b) || inKampung(b.x, b.z) || [...KAHURIPAN_GONE, ...AVENUE_GONE].some((g) => Math.hypot(b.x - g.x, b.z - g.z) < g.radius) || (b.x > -106 && b.x < -87 && b.z > 8 && b.z < 31));
  const kept = everyone.filter((b) => !gone.includes(b));
  for (const b of kept) {
    const near = gone.filter((g) => Math.hypot(g.x - b.x, g.z - b.z) < 70);
    if (!near.length) continue;
    for (const wall of b.walls) {
      if (!wall.hidden) continue;
      const [x, z] = [(wall.ax + wall.bx) / 2 + Math.sin(wall.facing) * 0.6, (wall.az + wall.bz) / 2 + Math.cos(wall.facing) * 0.6];
      if (near.some((g) => contains(g.points, x, z)) && !SITES.some((site) => contains(site, x, z))) wall.hidden = 0;
    }
  }
  return kept;
}

/** Answers whether a spot lies inside one of many outlines. */
function createInside(houses: readonly Point[][]) {
  const cells = new Map<string, Point[][]>();
  const CELL = 24;
  for (const points of houses) {
    const xs = points.map((p) => p.x);
    const zs = points.map((p) => p.z);
    for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.floor(Math.max(...xs) / CELL); i++) {
      for (let j = Math.floor(Math.min(...zs) / CELL); j <= Math.floor(Math.max(...zs) / CELL); j++) {
        const list = cells.get(`${i},${j}`);
        if (list) list.push(points);
        else cells.set(`${i},${j}`, [points]);
      }
    }
  }
  return (x: number, z: number) => cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`)?.some((points) => contains(points, x, z)) ?? false;
}
function createSolid(houses: Point[][], special: number, walls: Barriers): Solid & { inside(x: number, z: number): boolean } {
  const inside = createInside(houses);
  const solid = (x: number, z: number, room: number) =>
    inside(x, z) ||
    walls.near(x, z).some((wall) => {
      const p = nearestOn(wall, x, z);
      return Math.hypot(p.x - x, p.z - z) < room;
    });
  return { walls, houses, special, solid, inside };
}

const WALLED = /Ijen|Semeru|Tangkuban|Kawi|Arjun|Lawu|Welirang|Panderman|Bromo|Batok|Buring|Slamet Riyadi|Guntur|Merbabu|Pahlawan|Balapan|Wilis|Retawu|Jl\. Taman|Gede|Jakarta/;
function planTownNow(): Town {
  const everyone = makeWay(readBuildings());
  // On the map a few malls stand over a lane, which the game cannot show; there the lane wins.
  const overLane = ({ points }: Building) =>
    points.some((a, i) => {
      const b = points[(i + 1) % points.length]!;
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z));
      return Array.from({ length: steps }, (_, k) => k / steps).some((t) => roadDistance(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) < -1.1);
    });
  const buildings = everyone
    .filter((b) => !overLane(b))
    .map((b) => {
      const front = b.walls.reduce((best, wall) => (wall.role > best.role || (wall.role === best.role && wall.length > best.length) ? wall : best));
      return renovate(b, nearestRoad({ x: (front.ax + front.bx) / 2, z: (front.az + front.bz) / 2 }, 0).road.name);
    });
  const walls = createBarriers();
  for (const wall of [...homeWalls(), ...cafeWalls(), ...distroWalls(), ...stationWalls()]) walls.add(wall);
  for (const b of buildings) if (b.style !== "canopy") for (const wall of b.walls) walls.add(wall);
  for (const [a, b] of LOT_WALLS) walls.add({ ax: a.x, az: a.z, bx: b.x, bz: b.z });
  for (const wall of [...SITES.filter((site) => site !== ENTERED).flatMap(loop), ...ringBarriers(), ...rowBarriers(), ...waterBarriers()]) walls.add(wall);
  // Posts are square, near enough.
  for (const { x, z, radius: r } of [...ringPosts(), ...rowPosts()]) {
    walls.add({ ax: x - r, az: z, bx: x + r, bz: z });
    walls.add({ ax: x, az: z - r, bx: x, bz: z + r });
  }
  for (const [name, mark] of Object.entries(LANDMARKS)) if (name !== "tugu") for (const side of loop(outlineOf(name as LandmarkName, mark))) walls.add(side);

  const marks = [HOME_PLOT, WORKSHOP_PLOT, SHOWROOM_PLOT, ...STATION_PLOTS, ...(Object.keys(LANDMARKS) as LandmarkName[]).map((name) => outlineOf(name))];
  const special = marks.length;
  const houses = [...marks, ...SITES, ...buildings.map((b) => b.points)];
  const { solid, inside } = createSolid(houses, special, walls);
  // The water makes way for houses, and gardens and trees make way for the water.
  const rivers = traceChannels({
    lines: RIVERS,
    // The Tugu's pond has its own model.
    outlines: WATER.filter(([first]) => Math.hypot(first!.x, first!.z) > 45),
    rails: RAILS,
    extent: BOUNDS,
    roadDistance,
    taken: (x, z) => onPlot({ x, z }, 1) || [0, 1, 2, 3, 4].some((k) => inside(x + [0, 0.7, -0.7, 0, 0][k]!, z + [0, 0, 0, 0.7, -0.7][k]!)),
  });
  for (const { bank, islands } of rivers) for (const line of [bank, ...islands]) for (const side of loop(line)) walls.add(side);
  const wet = (x: number, z: number) => rivers.some((river) => inChannel(river, x, z));
  const blocked = (x: number, z: number, room: number) => onPlot({ x, z }, room) || solid(x, z, room) || wet(x, z);

  // A garden wall in front of houses that stand back from a main street.
  const fences: Fence[] = [];
  const random = createRandom(58);
  buildings.forEach((b, plot) => {
    if (!/villa|hall|house|church|home/.test(b.style)) return;
    // On these streets the photographs show a wall or a fence before every house, small ones too.
    const { name } = nearestRoad({ x: b.x, z: b.z }, 0).road;
    const walled = WALLED.test(name);
    if (b.style === "home" && !walled) return;
    const [line, deepest] = /Ijen/.test(name) ? [4.2, 24] : [2.6, walled ? 19 : 15];
    for (const wall of b.walls) {
      if (wall.role !== 2 && !(walled && wall.role === 1)) continue;
      if (wall.length < 6) continue;
      const [nx, nz] = [Math.sin(wall.facing), Math.cos(wall.facing)];
      const [mx, mz] = [(wall.ax + wall.bx) / 2, (wall.az + wall.bz) / 2];
      const gap = mainDistance(mx, mz);
      // Small houses often look at a lane, not at the street.
      if (wall.role === 1 && (gap > deepest || mainDistance(mx + nx * 2, mz + nz * 2) > gap - 1.7)) continue;
      const out = gap - line;
      if (gap > deepest || out < (walled ? 1.5 : 2.4)) continue;
      const count = Math.max(2, Math.round((wall.length + 2) / 3));
      const gate = Math.floor(count / 2);
      const at = (t: number) => ({
        x: wall.ax + (wall.bx - wall.ax) * t + nx * out,
        z: wall.az + (wall.bz - wall.az) * t + nz * out,
      });
      for (let k = 0; k < count; k++) {
        if (k === gate) continue;
        const p = at(k / count);
        const q = at((k + 1) / count);
        if ([p, q].some(({ x, z }) => roadDistance(x, z) < 1.2 || blocked(x, z, 0.4))) continue;
        fences.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, facing: wall.facing, length: Math.hypot(q.x - p.x, q.z - p.z), plot });
      }
    }
  });
  for (const fence of fences) walls.add(fence);

  /** Places where the first look around should be clear, and yards with their gates. */
  const kept = (x: number, z: number) =>
    atGate({ x, z }) ||
    RING_YARDS.some((yard) => contains(yard, x, z)) ||
    RING_GATES.some((gate) => Math.hypot(x - gate.x, z - gate.z) < gate.width / 2 + 4) ||
    KAHURIPAN_OPEN.some((open) => Math.hypot(x - open.x, z - open.z) < open.radius) ||
    Math.hypot(x - SPAWN.x, z - SPAWN.z) < 16 || (Math.abs(x - KEDAI.x) < 26 && Math.abs(z - PARKING.z) < 22);
  const trees: Point[] = (map.trees as [number, number][]).map(([x, z]) => ({ x, z })).filter(({ x, z }) => !blocked(x, z, 0.3) && !kept(x, z) && !inPark(x, z, 1));
  const shrubs: Point[] = [];
  const lamps: (Point & { heading: number })[] = [];
  // Street trees and lamps along main roads, wherever the pavement has room.
  for (const kerb of KERBS) {
    let left = 5;
    let count = 0;
    kerb.forEach((a, i) => {
      const b = kerb[(i + 1) % kerb.length]!;
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      for (; left < length; left += 7) {
        const x = a.x + ((b.x - a.x) * left) / length;
        const z = a.z + ((b.z - a.z) * left) / length;
        if (Math.abs(mainDistance(x, z)) > 0.2) continue;
        const out = awayFromRoad(x, z);
        const spot = { x: x + out.x * 0.95, z: z + out.z * 0.95 };
        if (Math.abs(roadDistance(spot.x, spot.z) - 0.95) > 0.2) continue;
        count++;
        if (count % 4 === 0) {
          if (!blocked(spot.x, spot.z, 0.4) && !inPark(spot.x, spot.z, 0.3) && !atGate(spot)) lamps.push({ ...spot, heading: headingOf(b.x - a.x, b.z - a.z) });
        } else if (count % 2 === 1 && random() < 0.8 && !kept(x, z) && !inPark(spot.x, spot.z, 0.6) && !blocked(spot.x, spot.z, 1.7) && !CROSSINGS.some((c) => Math.hypot(c.x - x, c.z - z) < 9)) {
          trees.push(spot);
        }
      }
      left -= length;
    });
  }
  for (let x = BOUNDS.x0; x < BOUNDS.x1; x += 13) {
    for (let z = BOUNDS.z0; z < BOUNDS.z1; z += 13) {
      const p = { x: x + random() * 12, z: z + random() * 12 };
      const off = roadDistance(p.x, p.z);
      if (Math.hypot(p.x, p.z) < 24 || off < 1.6) continue;
      // Sparse in open country, denser between houses.
      if (random() > (off < 16 ? 0.5 : 0.1)) continue;
      if (kept(p.x, p.z) || blocked(p.x, p.z, 2.2) || inPark(p.x, p.z, 1)) continue;
      (random() < 0.55 ? trees : shrubs).push(p);
    }
  }
  const parks = plantParks(random);
  trees.push(...parks.trees, ...HOME_TREES);
  shrubs.push(...parks.shrubs);
  lamps.push(...parks.lamps);
  for (const { x, z, facing } of parks.benches) {
    const [dx, dz] = [Math.cos(facing) * 0.7, -Math.sin(facing) * 0.7];
    walls.add({ ax: x - dx, az: z - dz, bx: x + dx, bz: z + dz });
  }
  // Nothing hides the showroom's door and name either.
  const door = showroomDoor();
  const open = (p: Point) => !atEntrance(p) && Math.hypot(p.x - door.x, p.z - door.z) > 6;
  return { buildings, sites: SITES, fences, trees: trees.filter(open), shrubs, lamps: [...lamps.filter(open), YARD_LAMP], benches: parks.benches, rivers, walls, houses, special, solid, blocked };
}

let town: Town | undefined;
/** The whole plan, worked out once. The picture and the walls you bump into share it. */
export const planTown = (): Town => (town ??= planTownNow());

// ---- What stands in the way, read back from a file ----

/** Whole centimetres: walls as four numbers each, and outlines as pairs. */
export interface PackedSolid {
  lines: number[];
  houses: number[][];
  special: number;
}
const cm = (n: number) => Math.round(n * 100);
export const packSolid = ({ walls, houses, special }: Solid): PackedSolid => ({
  lines: walls.all.flatMap(({ ax, az, bx, bz }) => [cm(ax), cm(az), cm(bx), cm(bz)]),
  houses: houses.map((points) => points.flatMap(({ x, z }) => [cm(x), cm(z)])),
  special,
});
let ground: Solid | undefined;
/** Planning the town takes seconds, so the game uses what scripts/bake-city.mjs saved of it. */
export function layGround({ lines, houses, special }: PackedSolid) {
  const walls = createBarriers();
  for (let i = 0; i < lines.length; i += 4) walls.add({ ax: lines[i]! / 100, az: lines[i + 1]! / 100, bx: lines[i + 2]! / 100, bz: lines[i + 3]! / 100 });
  ground = createSolid(houses.map((flat) => Array.from({ length: flat.length / 2 }, (_, i) => ({ x: flat[i * 2]! / 100, z: flat[i * 2 + 1]! / 100 }))), special, walls);
}
export const townGround = (): Solid => ground ?? planTown();
