// Turns the OpenStreetMap extract into the compact town plan the game loads.
//
//   node scripts/fetch-map.mjs && node scripts/build-map.mjs
//
// Streets, one-way rules, kerbside widths, building outlines, traffic lights,
// crossings, single trees, parks, rivers and rails come from the map, at full
// scale. Floors, facades and most street trees are our own estimate, because the
// map does not record them. No business names are written to the output.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { RING_FENCES } from "../src/game/ring.ts";
import { createRoadMap } from "../src/game/roads.ts";
import { AVENUE_GONE, AVENUE_HOUSES, avenueBarriers, avenuePosts } from "../src/game/avenue.ts";
import { PHOTO_HOUSES, PHOTO_YARDS } from "../src/game/photo-houses.ts";
import { ROW } from "../src/game/row.ts";
import { inKampung, LANE, SIDE_LANE } from "../src/game/kampung.ts";
import { streetOf } from "../src/game/streets.ts";
import { inBox, readMap } from "./fetch-map.mjs";

const { osm3s } = JSON.parse(readFileSync("assets/source/osm/malang.json", "utf8"));
const elements = readMap();

// ---- Metres ----

/** The Tugu monument, taken as the middle of its round park. */
const ORIGIN = [-7.977147, 112.634041];
/** An empty plot on Jalan Basuki Rahmat, in the Kayutangan heritage area. */
const PLOT = [-515.5, 111];

const flat = ({ lat, lon }) => [
  (lon - ORIGIN[1]) * Math.cos((ORIGIN[0] * Math.PI) / 180) * 111320,
  -(lat - ORIGIN[0]) * 110574,
];

// The game's shop faces +z on a street along x, so the whole town is turned
// until Jalan Basuki Rahmat runs that way.
const along = elements
  .filter((e) => e.tags?.highway && /Basuki Rachmat/.test(e.tags.name ?? ""))
  .flatMap(({ geometry }) => geometry.slice(1).map((b, i) => [flat(geometry[i]), flat(b)]))
  .map(([a, b]) => ({ a, b, gap: gapTo(PLOT, a, b) }))
  .sort((p, q) => p.gap - q.gap)[0];
function gapTo([x, z], [ax, az], [bx, bz]) {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
const size = Math.hypot(along.b[0] - along.a[0], along.b[1] - along.a[1]);
const [tx, tz] = [(along.b[0] - along.a[0]) / size, (along.b[1] - along.a[1]) / size];
// Solves x' = x cos - z sin, z' = x sin + z cos for the street to point at -x.
const [cos, sin] = [-tx, tz];
const turn = ([x, z]) => ({ x: x * cos - z * sin, z: x * sin + z * cos });
const place = (g) => turn(flat(g));
/** Which way true north lies on the turned map, as a heading. */
const north = Math.atan2(-turn([0, -1]).x, -turn([0, -1]).z);
console.log("turned by", ((Math.atan2(sin, cos) * 180) / Math.PI).toFixed(1), "degrees");

// ---- Shapes ----

const areaOf = (points) =>
  points.reduce((sum, p, i) => {
    const q = points[(i + 1) % points.length];
    return sum + (p.x * q.z - q.x * p.z) / 2;
  }, 0);
const contains = (points, x, z) => {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [a, b] = [points[i], points[j]];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
};
/** Douglas and Peucker's line simplification. */
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)];
  let [worst, at] = [0, 0];
  for (let i = 1; i < points.length - 1; i++) {
    const gap = gapTo([points[i].x, points[i].z], [a.x, a.z], [b.x, b.z]);
    if (gap > worst) [worst, at] = [gap, i];
  }
  if (worst <= tolerance) return [a, b];
  return [...simplify(points.slice(0, at + 1), tolerance).slice(0, -1), ...simplify(points.slice(at), tolerance)];
}
function simplifyLoop(points, tolerance) {
  let far = 0;
  points.forEach((p, i) => {
    if (Math.hypot(p.x - points[0].x, p.z - points[0].z) > Math.hypot(points[far].x - points[0].x, points[far].z - points[0].z)) far = i;
  });
  return [
    ...simplify(points.slice(0, far + 1), tolerance).slice(0, -1),
    ...simplify([...points.slice(far), points[0]], tolerance).slice(0, -1),
  ];
}
/** The smallest rectangle around a shape. `angle` is the rotation about y of its width. */
function boxAround(points) {
  let best = null;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (length < 1) return;
    const [ux, uz] = [(b.x - a.x) / length, (b.z - a.z) / length];
    const u = points.map((p) => p.x * ux + p.z * uz);
    const v = points.map((p) => -p.x * uz + p.z * ux);
    const [u0, u1, v0, v1] = [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)];
    const area = (u1 - u0) * (v1 - v0);
    if (best && best.area <= area) return;
    const [cu, cv] = [(u0 + u1) / 2, (v0 + v1) / 2];
    best = { area, x: cu * ux - cv * uz, z: cu * uz + cv * ux, w: u1 - u0, d: v1 - v0, angle: Math.atan2(-uz, ux) };
  });
  return best;
}
function createGrid(size) {
  const cells = new Map();
  return {
    add(item, x0, z0, x1, z1) {
      for (let i = Math.floor(x0 / size); i <= Math.floor(x1 / size); i++) {
        for (let j = Math.floor(z0 / size); j <= Math.floor(z1 / size); j++) {
          const key = `${i},${j}`;
          cells.has(key) ? cells.get(key).push(item) : cells.set(key, [item]);
        }
      }
    },
    at: (x, z) => cells.get(`${Math.floor(x / size)},${Math.floor(z / size)}`) ?? [],
    clear: () => cells.clear(),
  };
}
const extent = (points) => [
  Math.min(...points.map((p) => p.x)), Math.min(...points.map((p) => p.z)),
  Math.max(...points.map((p) => p.x)), Math.max(...points.map((p) => p.z)),
];

// ---- Buildings ----

/** Models of our own replace these outlines. */
const LANDMARKS = {
  w427917727: "cityHall",
  w427952883: "station",
  w428365943: "church",
  w428366535: "grandMosque",
  w428366574: "immanuel",
  // The pair of corner towers from the 1930s where Kahuripan becomes Semeru.
  w1109879901: "twinNorth",
  w632045288: "twinSouth",
  w1520639798: "newStation",
};
/** The compass direction each front looks: metres east, metres north. */
const LOOKS = {
  cityHall: [0, 1], station: [-1, 0], church: [-1, 0], grandMosque: [1, 0], immanuel: [1, 0], twinNorth: [1, 0], twinSouth: [1, 0], newStation: [1, 0],
};
/** A landmark as x, z, width, depth, facing: of its box's four sides, take the one that looks that way. */
function front(name, points) {
  // The city hall is a splayed U that looks straight at the Tugu. Ours is a straight one.
  if (name === "cityHall") {
    const at = turn([-19.3, 109.6]);
    const look = turn([0.187, -0.982]);
    return [at.x, at.z, 72, 46, Math.atan2(look.x, look.z)];
  }
  const b = boxAround(points);
  const [east, north] = LOOKS[name];
  const look = turn([east, -north]);
  const score = (k) => Math.sin(b.angle + (k * Math.PI) / 2) * look.x + Math.cos(b.angle + (k * Math.PI) / 2) * look.z;
  const best = [0, 1, 2, 3].sort((p, q) => score(q) - score(p))[0];
  return [b.x, b.z, best % 2 ? b.d : b.w, best % 2 ? b.w : b.d, b.angle + (best * Math.PI) / 2];
}
/** Large buildings by map id: style and floors as remembered from photographs. */
const KNOWN = {
  w165177865: ["modern", 4], w428366532: ["modern", 4], w1489118136: ["modern", 4], w428365950: ["modern", 5],
  w947453320: ["hall", 3], r17780144: ["hall", 2], w1489692713: ["modern", 4], 
  w925063195: ["hall", 4], w427949188: ["modern", 3], w782882757: ["modern", 5], r20279707: ["shop", 2],
  w428366537: ["hall", 2], w428657042: ["hall", 2], w403210143: ["tower", 8], w325122563: ["tower", 8],
  w1320782138: ["tower", 7], w428696741: ["modern", 4], w628656399: ["modern", 5], w427960134: ["modern", 3],
  w428366536: ["modern", 3], w428477405: ["hall", 2], w428657134: ["modern", 4], w428366062: ["modern", 3],
  w428477329: ["modern", 3], r10028690: ["hall", 2], w1109879902: ["tower", 9], w1063428112: ["modern", 4],
  w428666998: ["modern", 3], w427920720: ["modern", 3], w1378266495: ["modern", 4], w427949197: ["modern", 3],
  w453031131: ["house", 2], w499426132: ["tower", 7], w632346447: ["modern", 4], w499426146: ["tower", 7],
  w499426362: ["tower", 8], w628714100: ["villa", 1], w632344744: ["hall", 2], w453238393: ["modern", 5],
  r20598913: ["stadium", 3], w1492725867: ["stadium", 4],
};
/** The colonial school buildings west of the Tugu carry no name: found by place. */
const SCHOOLS = [[-31, -162], [-19, -287], [-55, -100]];
const landmarks = {};
let buildings = [];
for (const e of elements) {
  if (!e.tags?.building || e.tags.building === "ruins") continue;
  const rings = e.geometry ? [e.geometry] : e.members.filter((m) => m.role === "outer" && m.geometry).map((m) => m.geometry);
  for (const ring of rings) {
    if (!ring.some(inBox)) continue;
    let points = ring.map(place);
    if (Math.hypot(points[0].x - points.at(-1).x, points[0].z - points.at(-1).z) < 0.01) points.pop();
    if (points.length < 3) continue;
    points = simplifyLoop(points, 0.2);
    const area = areaOf(points);
    if (points.length < 3 || Math.abs(area) < 9) continue;
    // One winding everywhere: the outside is on the left when walking along.
    if (area < 0) points.reverse();
    const id = e.type[0] + e.id;
    const mark = LANDMARKS[id];
    if (mark) {
      landmarks[mark] = { at: front(mark, points), points };
      continue;
    }
    buildings.push({ id, points, area: Math.abs(area), kind: e.tags.building, levels: Number(e.tags["building:levels"]) || 0, name: e.tags.name ?? "" });
  }
}
const blocks = createGrid(20);
const index = () => buildings.forEach((b) => blocks.add(b, ...extent(b.points)));
index();
const buildingAt = (x, z, not) => blocks.at(x, z).find((b) => b !== not && !b.gone && contains(b.points, x, z));
let wallsNear;
/** Our own houses along the avenue replace what the map has there, as makeWay() in layout.ts does. */
const replaced = (b) => {
  const [bx0, bz0, bx1, bz1] = extent(b.points);
  if (AVENUE_GONE.some((g) => Math.hypot((bx0 + bx1) / 2 - g.x, (bz0 + bz1) / 2 - g.z) < g.radius)) return true;
  const near = [...AVENUE_HOUSES, ...PHOTO_YARDS.map((points) => ({ points }))].filter(({ points }) => points.some(({ x, z }) => x > bx0 - 60 && x < bx1 + 60 && z > bz0 - 60 && z < bz1 + 60));
  if (!near.length) return false;
  let [all, taken] = [0, 0];
  for (let x = bx0 + 0.4; x < bx1; x += 0.8) for (let z = bz0 + 0.4; z < bz1; z += 0.8) {
    if (!contains(b.points, x, z)) continue;
    all++;
    if (near.some(({ points }) => contains(points, x, z))) taken++;
  }
  return taken > all * 0.12;
};
const measureWalls = () => {
  wallsNear = createGrid(20);
  for (const b of buildings) if (!replaced(b)) b.points.forEach((p, i) => {
    const q = b.points[(i + 1) % b.points.length];
    wallsNear.add([p, q], Math.min(p.x, q.x) - 20, Math.min(p.z, q.z) - 20, Math.max(p.x, q.x) + 20, Math.max(p.z, q.z) + 20);
  });
};
measureWalls();

// ---- Streets ----

const KIND = { trunk: 0, primary: 0, secondary: 0, tertiary: 0, residential: 1, unclassified: 1, living_street: 2, service: 2 };
const lanesWide = { trunk: 14, primary: 8.5, secondary: 7.5, tertiary: 7, residential: 5.2, unclassified: 5.2, living_street: 4.2, service: 4.4 };
// Widths between the kerbs measured from street photographs (docs/kayutangan.md), where
// two lanes on the map are really two halves with a barrier in between: Jalan Semeru.
// The others are Jalan Kahuripan: its two halves, then one road over the bridge to the Tugu.
const MEASURED = { 233203886: 12.6, 560925661: 12.6, 1247192691: 12.6, 232756455: 7.4, 818980234: 7.4, 185318309: 7.4, 981660206: 8.2, 259232745: 9, 125286506: 9 };
/** Zebra crossings seen on the same photographs that the map does not have. */
const SEEN_CROSSINGS = [[116.5, 519.5], [165.5, 517], [-105.8, 487.5], [-113.6, 487.5], [-82.4, 326.5], [-73.4, 256.6], [-62.9, 219]];
const ways = [];
for (const e of elements) {
  const type = e.tags?.highway?.replace("_link", "");
  if (e.type !== "way" || !(type in KIND)) continue;
  if (e.tags.access === "private" || /^(parking_aisle|driveway|drive-through)$/.test(e.tags.service ?? "")) continue;
  const lanes = Number(e.tags.lanes);
  const oneWay = e.tags.oneway === "yes" || e.tags.junction === "roundabout";
  let width = lanesWide[type];
  if (KIND[type] === 0 && lanes > 0 && lanes < 7) width = Math.max(oneWay ? 5 : 6.6, lanes * 3.3 + 1.2);
  if (Number(e.tags.width)) width = Number(e.tags.width);
  width = MEASURED[e.id] ?? width;
  ways.push({ nodes: e.nodes, geometry: e.geometry, kind: KIND[type], oneWay, width, name: e.tags.name ?? "" });
}

/** Metres from the middle of a street to the houses beside it, every two metres. */
function roomAlong(points) {
  const gaps = [];
  points.slice(1).forEach((b, i) => {
    const a = points[i];
    const steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 2));
    for (let k = 0; k < steps; k++) {
      const [x, z] = [a.x + ((b.x - a.x) * k) / steps, a.z + ((b.z - a.z) * k) / steps];
      gaps.push(Math.min(30, ...wallsNear.at(x, z).map(([p, q]) => gapTo([x, z], [p.x, p.z], [q.x, q.z]))));
    }
  });
  return gaps.sort((p, q) => p - q);
}
/** Keeps streets clear of the houses beside them. */
for (const way of ways) {
  if (way.kind === 2) continue;
  const gaps = roomAlong(way.geometry.map(place));
  const tight = gaps[Math.floor(gaps.length * 0.08)];
  way.width = Math.max([5.5, 3.6][way.kind], Math.min(way.width, 2 * tight - [1.6, 0.8][way.kind]));
}

const uses = new Map();
for (const { nodes } of ways) nodes.forEach((id, i) => uses.set(id, (uses.get(id) ?? 0) + (i === 0 || i === nodes.length - 1 ? 2 : 1)));
let edges = [];
for (const way of ways) {
  let piece = [];
  way.nodes.forEach((id, i) => {
    const spot = way.geometry[i];
    if (!inBox(spot)) {
      if (piece.length > 1) edges.push({ ...way, from: piece[0].id, to: piece.at(-1).id, points: piece });
      piece = [];
      return;
    }
    piece.push({ id, ...place(spot) });
    if (piece.length > 1 && uses.get(id) > 1) {
      edges.push({ ...way, from: piece[0].id, to: id, points: piece });
      piece = [piece.at(-1)];
    }
  });
  if (piece.length > 1) edges.push({ ...way, from: piece[0].id, to: piece.at(-1).id, points: piece });
}
edges = edges.filter(({ points, from, to }) => from !== to || points.length > 3);

// Lanes that squeeze under or through a building are left out. Where a proper
// street does so, the building goes instead.
{
  const before = edges.length;
  let razed = 0;
  edges = edges.filter(({ points, kind }) =>
    points.slice(1).every((b, i) => {
      const a = points[i];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)));
      for (let k = 0; k <= steps; k++) {
        const [x, z] = [a.x + ((b.x - a.x) * k) / steps, a.z + ((b.z - a.z) * k) / steps];
        const over = buildingAt(x, z);
        if (kind === 2) {
          if (over || wallsNear.at(x, z).some(([p, q]) => gapTo([x, z], [p.x, p.z], [q.x, q.z]) < 0.8)) return false;
        } else if (over) {
          over.gone = true;
          razed++;
        }
      }
      return true;
    }),
  );
  console.log("lanes through buildings", before - edges.length, "buildings over streets", razed);
}

// Lanes are as wide as the houses beside them allow, stretch by stretch, so one
// tight corner does not squeeze a whole lane. The map has no widths for them; the
// game gives a scooter more room than many real lanes do.
{
  const STRETCH = 16;
  edges = edges.flatMap((edge) => {
    if (edge.kind !== 2) return [edge];
    const pieces = [];
    const length = edge.points.slice(1).reduce((sum, b, i) => sum + Math.hypot(b.x - edge.points[i].x, b.z - edge.points[i].z), 0);
    const each = length / Math.max(1, Math.round(length / STRETCH));
    let piece = [edge.points[0]];
    let left = each;
    edge.points.slice(1).forEach((b, i) => {
      let a = edge.points[i];
      let gap = Math.hypot(b.x - a.x, b.z - a.z);
      while (gap > left + 0.5) {
        a = { id: `${edge.from}-${edge.to}-${i}-${pieces.length}`, x: a.x + ((b.x - a.x) * left) / gap, z: a.z + ((b.z - a.z) * left) / gap };
        pieces.push([...piece, a]);
        piece = [a];
        gap -= left;
        left = each;
      }
      piece.push(b);
      left -= gap;
    });
    pieces.push(piece);
    const widths = pieces.map((points) => {
      const tight = roomAlong(points)[0];
      return Math.max(1.9, Math.min(edge.width, 2 * tight - 0.5));
    });
    // Kerbs that jump in and out every few steps look like a mistake.
    for (let round = 0; round < 6; round++) widths.forEach((w, i) => (widths[i] = Math.min(w, (widths[i - 1] ?? 9) + 0.9, (widths[i + 1] ?? 9) + 0.9)));
    // Neighbours of the same width are one stretch again.
    const out = [];
    pieces.forEach((points, i) => {
      const last = out.at(-1);
      if (last && Math.abs(last.width - widths[i]) < 0.25) {
        last.points.push(...points.slice(1));
        last.width = Math.min(last.width, widths[i]);
      } else out.push({ ...edge, points: [...points], width: widths[i] });
    });
    return out.map((e) => ({ ...e, from: e.points[0].id, to: e.points.at(-1).id }));
  });
}

// ---- Room to drive ----

const plot = turn(PLOT);
/** Kayutangan's own street, the widest in town. */
const PROMENADE = 19;
/** How wide each would like to be. */
const wish = ({ kind, width, oneWay, name }) => {
  if (kind === 1) return 8.6;
  if (/Tugu/.test(name)) return 10;
  if (/Besar Ijen/.test(name)) return BOULEVARD;
  if (/Basuki Rachmat/.test(name) && width > 12) return PROMENADE;
  if (/Semeru/.test(name) && width > 12) return width + 2.4;
  if (/Kahuripan/.test(name)) return width + 1.4;
  if (/Slamet Riyadi/.test(name)) return 11.5;
  if (width > 12) return 18;
  return oneWay ? Math.max(11.5, width * 1.35) : 13;
};
/** Race nights go down Kahuripan, round the Tugu and home along Majapahit: room for two cars side by side, sliding. */
const raceWish = (edge) => (/Tugu/.test(edge.name) ? 12.5 : /Kahuripan/.test(edge.name) ? 12 : /Majapahit/.test(edge.name) ? 13.5 : wish(edge));
/** Each half of the Ijen boulevard. They grow mostly into the wide green between them. */
const BOULEVARD = 13;
{
  const halves = edges.filter((e) => /Besar Ijen/.test(e.name) && e.oneWay);
  const moved = new Map();
  for (const edge of halves) edge.points.forEach((p, i) => {
    const [a, b] = [edge.points[Math.max(0, i - 1)], edge.points[Math.min(edge.points.length - 1, i + 1)]];
    const long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    // Traffic keeps left, so the other half is always on the right.
    const [rx, rz] = [-(b.z - a.z) / long, (b.x - a.x) / long];
    const far = Math.min(40, ...halves.filter((o) => o !== edge).flatMap((o) => o.points.slice(1).map((q, k) => gapTo([p.x + rx * 3, p.z + rz * 3], [o.points[k].x, o.points[k].z], [q.x, q.z]))));
    const near = Math.max(0, Math.min(1, (far - 6) / 8)) * (far < 39 ? 1 : 0);
    const old = moved.get(p.id) ?? { x: 0, z: 0, n: 0 };
    moved.set(p.id, { x: old.x + rx * near, z: old.z + rz * near, n: old.n + 1 });
  });
  for (const edge of edges) edge.points = edge.points.map((p) => {
    const by = moved.get(p.id);
    return by ? { ...p, x: p.x + by.x / by.n, z: p.z + by.z / by.n } : p;
  });
}

// Houses along a street that is to grow stand back, and those behind them close up a
// little, so that nothing overlaps. What was built by hand stays where it is.
{
  const PAVEMENT = [3.3, 1.9];
  const REACH = 34;
  const far = [
    ...Object.values(landmarks).map(({ at: [x, z, w, d] }) => [x, z, Math.max(w, d) / 2 + 6]),
    [0, 0, 135], [plot.x, plot.z, 18], [-733.3, 1227.3, 24], [218.6, 908.5, 15], [138, 506.3, 16],
  ];
  const own = createGrid(20);
  for (const { points } of ROW) points.forEach((p, i) => { const q = points[(i + 1) % points.length]; own.add([p, q], Math.min(p.x, q.x) - 20, Math.min(p.z, q.z) - 20, Math.max(p.x, q.x) + 20, Math.max(p.z, q.z) + 20); });
  const ease = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const free = (x, z) => {
    let share = inKampung(x, z) ? 0 : 1;
    for (const [px, pz, r] of far) share = Math.min(share, ease(r, r + 12, Math.hypot(x - px, z - pz)));
    for (const [p, q] of own.at(x, z)) share = Math.min(share, ease(3, 16, gapTo([x, z], [p.x, p.z], [q.x, q.z])));
    return share;
  };
  // Every few metres along a street and on both of its sides: how much is missing.
  const streets = new Map();
  for (const edge of edges) {
    if (edge.kind === 2) continue;
    const half = wish(edge) / 2 + PAVEMENT[edge.kind];
    edge.points.slice(1).forEach((b, i) => {
      const a = edge.points[i];
      const long = Math.hypot(b.x - a.x, b.z - a.z);
      const count = Math.max(1, Math.round(long / 4));
      for (let k = 0; k < count; k++) for (const side of [-1, 1]) {
        const t = (k + 0.5) / count;
        const [ux, uz] = [(b.x - a.x) / long, (b.z - a.z) / long];
        const [nx, nz] = [-uz * side, ux * side];
        const [x, z] = [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t];
        let gap = 40;
        for (const [p, q] of wallsNear.at(x, z)) {
          // The nearest wall on this side, right beside this spot.
          for (const s of [0, 0.5, 1]) {
            const [dx, dz] = [p.x + (q.x - p.x) * s - x, p.z + (q.z - p.z) * s - z];
            const [out, by] = [dx * nx + dz * nz, Math.abs(dx * ux + dz * uz)];
            if (out > 0.5 && by < 7) gap = Math.min(gap, out);
          }
        }
        const lacks = gap < 40 ? Math.max(0, Math.min([5.5, 2.6][edge.kind], half - gap)) : 0;
        const key = `${edge.name}|${edge.kind}`;
        if (!streets.has(key)) streets.set(key, { spots: [], near: createGrid(20) });
        const street = streets.get(key);
        const spot = { x, z, nx, nz, ux, uz, gap: Math.min(gap, half), lacks };
        street.spots.push(spot);
      }
    });
  }
  for (const { spots, near } of streets.values()) {
    // Neighbours stand back together.
    const most = spots.map((s) => Math.max(...spots.filter((o) => o.nx * s.nx + o.nz * s.nz > 0.8 && Math.hypot(o.x - s.x, o.z - s.z) < 9).map((o) => o.lacks)));
    spots.forEach((s, i) => { s.most = most[i]; near.add(s, s.x - REACH - 14, s.z - REACH - 14, s.x + REACH + 14, s.z + REACH + 14); });
  }
  const push = ({ x, z }) => {
    const share = free(x, z);
    const by = { x: 0, z: 0 };
    if (!share) return by;
    for (const { near } of streets.values()) {
      let [sum, dx, dz] = [0, 0, 0];
      for (const s of near.at(x, z)) {
        const [px, pz] = [x - s.x, z - s.z];
        const [out, along] = [px * s.nx + pz * s.nz, px * s.ux + pz * s.uz];
        if (out <= 0 || out > s.gap + REACH || Math.abs(along) > 14) continue;
        const w = (1 - (along / 14) ** 2) ** 2;
        const go = s.most * Math.min(1, out / Math.max(1, s.gap)) * (1 - ease(s.gap + 2, s.gap + REACH, out));
        sum += w;
        dx += s.nx * go * w;
        dz += s.nz * go * w;
      }
      if (sum > 0) {
        by.x += dx / Math.max(sum, 1.5);
        by.z += dz / Math.max(sum, 1.5);
      }
    }
    return { x: by.x * share, z: by.z * share };
  };
  let [moved, most] = [0, 0];
  for (const b of buildings) {
    const steps = b.points.map(push);
    // A house keeps its shape as long as its corners mostly agree.
    const mean = steps.reduce((s, p) => ({ x: s.x + p.x / steps.length, z: s.z + p.z / steps.length }), { x: 0, z: 0 });
    const [w, d] = [Math.max(...b.points.map((p) => p.x)) - Math.min(...b.points.map((p) => p.x)), Math.max(...b.points.map((p) => p.z)) - Math.min(...b.points.map((p) => p.z))];
    const whole = Math.max(w, d) < 16;
    b.points = b.points.map((p, i) => ({ x: p.x + (whole ? mean : steps[i]).x, z: p.z + (whole ? mean : steps[i]).z }));
    if (Math.hypot(mean.x, mean.z) > 0.3) moved++;
    most = Math.max(most, Math.hypot(mean.x, mean.z));
  }
  const shift = new Map();
  for (const edge of edges) if (edge.kind === 2) for (const p of edge.points) if (!shift.has(p.id)) shift.set(p.id, push(p));
  for (const edge of edges) if (edge.kind !== 2) for (const p of edge.points) shift.delete(p.id);
  for (const edge of edges) edge.points = edge.points.map((p) => { const by = shift.get(p.id); return by ? { ...p, x: p.x + by.x, z: p.z + by.z } : p; });
  console.log("houses that stand back", moved, "at most", most.toFixed(1), "m");
  blocks.clear();
  index();
  measureWalls();
}

// The owner of the project wants streets wide enough for cars to race and drift, wider
// than they really are. Each stretch grows as far as the houses, fences and the road
// next to it allow, and a pavement always stays.
{
  const steps = (points, each, visit) =>
    points.slice(1).forEach((b, i) => {
      const a = points[i];
      const long = Math.hypot(b.x - a.x, b.z - a.z);
      const count = Math.max(1, Math.round(long / each));
      for (let k = 0; k < count; k++) visit(a.x + ((b.x - a.x) * k) / count, a.z + ((b.z - a.z) * k) / count, (b.x - a.x) / long, (b.z - a.z) / long);
    });
  const addWall = (p, q) => wallsNear.add([p, q], Math.min(p.x, q.x) - 20, Math.min(p.z, q.z) - 20, Math.max(p.x, q.x) + 20, Math.max(p.z, q.z) + 20);
  for (const { points } of ROW) points.forEach((p, i) => addWall(p, points[(i + 1) % points.length]));
  for (const { points } of RING_FENCES) points.slice(1).forEach((q, i) => addWall(points[i], q));

  // Kayutangan grows towards the west only, so that the coffee shop's side stays as it is.
  const rise = (from, to, v) => { const t = Math.max(0, Math.min(1, (v - from) / (to - from))); return t * t * (3 - 2 * t); };
  const aside = (x) => ((PROMENADE - 14.4) / 2) * rise(-70, 0, x) * (1 - rise(292, 332, x));
  const moved = new Map();
  for (const edge of edges) if (/Basuki Rachmat/.test(edge.name) && edge.width > 12) for (const p of edge.points) if (p.z > 440 && !moved.has(p.id)) moved.set(p.id, { ...p, z: p.z + aside(p.x) });
  for (const edge of edges) edge.points = edge.points.map((p) => moved.get(p.id) ?? p);

  // The widest street narrows bit by bit where a corner house stands in the way.
  edges = edges.flatMap((edge) => {
    if (!/Basuki Rachmat|Semeru/.test(edge.name) || edge.width <= 12) return [edge];
    const pieces = [];
    let piece = [edge.points[0]];
    let left = 9;
    edge.points.slice(1).forEach((b, i) => {
      let a = piece.at(-1);
      let gap = Math.hypot(b.x - a.x, b.z - a.z);
      while (gap > left + 4) {
        a = { id: `${edge.from}-${edge.to}-w${i}-${pieces.length}`, x: a.x + ((b.x - a.x) * left) / gap, z: a.z + ((b.z - a.z) * left) / gap };
        pieces.push([...piece, a]);
        piece = [a];
        gap = Math.hypot(b.x - a.x, b.z - a.z);
        left = 9;
      }
      piece.push(b);
      left = Math.max(2, left - gap);
    });
    pieces.push(piece);
    return pieces.map((points) => ({ ...edge, points, from: points[0].id, to: points.at(-1).id }));
  });
  // Carriageways side by side keep a strip of green between them.
  const lanes = createGrid(20);
  edges.forEach((edge) => {
    if (edge.kind === 0) edge.points.slice(1).forEach((b, i) => {
      const a = edge.points[i];
      const long = Math.hypot(b.x - a.x, b.z - a.z);
      if (long > 0.5) lanes.add({ edge, a, b, ux: (b.x - a.x) / long, uz: (b.z - a.z) / long }, Math.min(a.x, b.x) - 30, Math.min(a.z, b.z) - 30, Math.max(a.x, b.x) + 30, Math.max(a.z, b.z) + 30);
    });
  });
  const before = edges.map(({ width }) => width);
  const grow = (wish) => {
  const widths = edges.map((edge) => {
    if (edge.kind === 2) return edge.width;
    const gaps = roomAlong(edge.points);
    const tight = gaps[Math.floor(gaps.length * 0.08)];
    let most = Math.min(wish(edge), 2 * tight - [3.4, 1.9][edge.kind]);
    if (edge.kind === 0) {
      const free = [];
      steps(edge.points, 4, (x, z, ux, uz) => {
        let least = Infinity;
        for (const other of lanes.at(x, z)) {
          if (other.edge === edge || Math.abs(ux * other.uz - uz * other.ux) > 0.3) continue;
          const [dx, dz] = [other.b.x - other.a.x, other.b.z - other.a.z];
          const t = ((x - other.a.x) * dx + (z - other.a.z) * dz) / (dx * dx + dz * dz);
          if (t < 0 || t > 1) continue;
          least = Math.min(least, Math.hypot(x - other.a.x - dx * t, z - other.a.z - dz * t) - edge.width / 2 - other.edge.width / 2);
        }
        if (least > 1 && least < 24) free.push(least);
      });
      free.sort((p, q) => p - q);
      if (free.length > 1) most = Math.min(most, edge.width + Math.max(0, free[Math.floor(free.length * 0.15)] - 2.4));
    }
    return Math.max(edge.width, most);
  });
  // A kerb should not jump where two stretches of one street meet.
  const meets = new Map();
  edges.forEach((edge, i) => { for (const id of [edge.from, edge.to]) meets.set(id, [...(meets.get(id) ?? []), i]); });
  for (let round = 0; round < 24; round++) {
    for (const list of meets.values()) for (const i of list) for (const j of list) {
      // Where this street splits in two, the narrow slip road does not hold back the other half.
      if (/Slamet Riyadi/.test(edges[i].name) && list.filter((k) => edges[k].name === edges[i].name).length > 2) continue;
      if (i !== j && edges[i].name && edges[i].name === edges[j].name && edges[i].kind === edges[j].kind) widths[i] = Math.max(before[i], Math.min(widths[i], widths[j] + (/Basuki Rachmat|Semeru/.test(edges[i].name) ? 0.7 : 1.6)));
    }
  }
  return widths;
  };
  const [widths, wide] = [grow(wish), grow(raceWish)];
  // The race streets get theirs further down, when the houses stand: or one wider street would reshuffle the whole town.
  edges.forEach((edge, i) => Object.assign(edge, { width: widths[i], race: wide[i] > widths[i] + 0.05 ? wide[i] : null }));
  for (const kind of [0, 1]) {
    const mine = edges.map((e, i) => i).filter((i) => edges[i].kind === kind);
    const mean = (list) => (mine.reduce((sum, i) => sum + list[i], 0) / mine.length).toFixed(1);
    console.log("wider streets, kind", kind, ":", mean(before), "to", mean(widths), "m; unchanged", mine.filter((i) => widths[i] - before[i] < 0.2).length, "of", mine.length);
  }
}

// The shop gets a node of its own on the street in front of it.
{
  let best = null;
  edges.forEach((edge, e) => {
    if (!/Basuki Rachmat/.test(edge.name)) return;
    edge.points.slice(1).forEach((b, i) => {
      const a = edge.points[i];
      const gap = gapTo([plot.x, plot.z], [a.x, a.z], [b.x, b.z]);
      if (!best || gap < best.gap) best = { gap, e, i, a, b };
    });
  });
  const { e, i, a, b } = best;
  const t = ((plot.x - a.x) * (b.x - a.x) + (plot.z - a.z) * (b.z - a.z)) / ((b.x - a.x) ** 2 + (b.z - a.z) ** 2);
  const spot = { id: "shop", x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  const edge = edges[e];
  edges.splice(e, 1, { ...edge, to: "shop", points: [...edge.points.slice(0, i + 1), spot] }, { ...edge, from: "shop", points: [spot, ...edge.points.slice(i + 1)] });
  plot.street = spot;
  plot.width = edge.width;
}

// Drop whatever cannot be reached from the shop.
const reached = new Set(["shop"]);
for (let grew = true; grew; ) {
  grew = false;
  for (const { from, to } of edges) {
    if (reached.has(from) !== reached.has(to)) {
      reached.add(from).add(to);
      grew = true;
    }
  }
}
const before = edges.length;
edges = edges.filter(({ from }) => reached.has(from));
for (const edge of edges) edge.points = simplify(edge.points, 0.12);
console.log("streets", edges.length, "of", before, "nodes", reached.size);

let roads = createRoadMap(edges);
const main = createRoadMap(edges.filter(({ kind }) => kind === 0));

// ---- What stands where ----

const shop = { x: plot.street.x, z: plot.street.z - plot.width / 2 };
const clearing = [shop.x - 11, shop.z - 17, shop.x + 11, shop.z + 1];
let [onRoad, inPlot] = [0, 0];
for (const b of buildings) {
  const middle = b.points.reduce((s, p) => ({ x: s.x + p.x / b.points.length, z: s.z + p.z / b.points.length }), { x: 0, z: 0 });
  b.middle = middle;
  if (Object.entries(landmarks).some(([, { at: [x, z, w, d, facing] }]) => {
    const [dx, dz] = [middle.x - x, middle.z - z];
    return Math.abs(dx * Math.cos(facing) - dz * Math.sin(facing)) < w / 2 + 1 && Math.abs(dx * Math.sin(facing) + dz * Math.cos(facing)) < d / 2 + 1;
  })) b.gone = true;
  // The Tugu's own base is part of its model.
  if (Math.hypot(middle.x, middle.z) < 26) b.gone = true;
  // Roofs over a street, such as gates, would block it.
  const deepest = Math.min(...b.points.map((p) => roads.distance(p.x, p.z)));
  if (roads.distance(middle.x, middle.z) < -0.5 || deepest < -1.6) {
    b.gone = true;
    onRoad++;
  }
  if (b.points.some((p) => p.x > clearing[0] && p.x < clearing[2] && p.z > clearing[1] && p.z < clearing[3])) {
    console.log("on the shop's plot:", Math.round(b.area), "m2 at", Math.round(middle.x - shop.x), Math.round(middle.z - shop.z));
    b.gone = true;
    inPlot++;
  }
}
// A house that stood back into a lane would close it.
let inLane = 0;
{
  const lanes = createGrid(20);
  for (const { kind, points } of edges) if (kind === 2) points.slice(1).forEach((q, i) => { const p = points[i]; lanes.add([p, q], Math.min(p.x, q.x) - 2, Math.min(p.z, q.z) - 2, Math.max(p.x, q.x) + 2, Math.max(p.z, q.z) + 2); });
  for (const b of buildings) {
    if (b.gone || b.area > 260) continue;
    const shut = b.points.some((p, i) => {
      const q = b.points[(i + 1) % b.points.length];
      const steps = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.5);
      return Array.from({ length: steps }, (_, k) => [p.x + ((q.x - p.x) * k) / steps, p.z + ((q.z - p.z) * k) / steps]).some(([x, z]) => lanes.at(x, z).some(([a, c]) => gapTo([x, z], [a.x, a.z], [c.x, c.z]) < 0.8));
    });
    if (shut) { b.gone = true; inLane++; }
  }
}
console.log("left out in a lane", inLane);
buildings = buildings.filter((b) => !b.gone);
console.log("buildings", buildings.length, "left out on a road", onRoad, "on the plot", inPlot);

let seed = 5;
const random = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// ---- Homes the map does not have yet ----

// Volunteers have drawn some quarters house by house and others hardly at all.
// Where a neighbourhood is nearly empty we line its streets with homes of our own.
const rings = (test) =>
  elements
    .filter((e) => e.type === "way" && test(e.tags ?? {}) && e.geometry?.some(inBox))
    .map((e) => simplifyLoop(e.geometry.map(place), 0.3))
    .filter((r) => r.length > 2);
const lines = (test) =>
  elements
    .filter((e) => e.type === "way" && test(e.tags ?? {}))
    .map((e) => simplify(e.geometry.filter(inBox).map(place), 0.1))
    .filter((l) => l.length > 1);
const green = rings((t) => /^(park|garden|pitch|sports_centre)$/.test(t.leisure ?? "") || /^(grass|forest|cemetery|recreation_ground|village_green)$/.test(t.landuse ?? "") || /^(wood|scrub)$/.test(t.natural ?? ""));
const water = rings((t) => t.natural === "water");
const rails = lines((t) => t.railway === "rail");
const river = lines((t) => /^(river|stream)$/.test(t.waterway ?? "") && !t.tunnel);
{
  const cell = 50;
  const covered = new Map();
  for (const b of buildings) {
    const key = `${Math.floor(b.middle.x / cell)},${Math.floor(b.middle.z / cell)}`;
    covered.set(key, (covered.get(key) ?? 0) + b.area);
  }
  const empty = (x, z) => {
    let sum = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) sum += covered.get(`${Math.floor(x / cell) + i},${Math.floor(z / cell) + j}`) ?? 0;
    return sum / (9 * cell * cell) < 0.15;
  };
  const tracks = createGrid(20);
  for (const [list, room] of [[rails, 6], [river, 8]]) {
    for (const line of list) line.slice(1).forEach((b, i) => {
      const a = line[i];
      tracks.add([a, b, room], Math.min(a.x, b.x) - 20, Math.min(a.z, b.z) - 20, Math.max(a.x, b.x) + 20, Math.max(a.z, b.z) + 20);
    });
  }
  // The barracks and their drill ground east of the railway really are open.
  const barracks = turn([620, -120]);
  const taken = createGrid(20);
  const fits = (points) => {
    const probes = points.flatMap((p, i) => {
      const q = points[(i + 1) % points.length];
      return [0, 0.33, 0.67].map((t) => ({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t }));
    });
    const middle = { x: (points[0].x + points[2].x) / 2, z: (points[0].z + points[2].z) / 2 };
    return [...probes, middle].every(({ x, z }) =>
      roads.distance(x, z) > 0.9 &&
      !buildingAt(x, z) &&
      !AVENUE_HOUSES.some((h) => contains(h.points, x, z)) &&
      !PHOTO_YARDS.some((yard) => contains(yard, x, z)) &&
      !wallsNear.at(x, z).some(([p, q]) => gapTo([x, z], [p.x, p.z], [q.x, q.z]) < 1) &&
      !taken.at(x, z).some((other) => contains(other, x, z)) &&
      !tracks.at(x, z).some(([a, b, room]) => gapTo([x, z], [a.x, a.z], [b.x, b.z]) < room) &&
      ![...green, ...water].some((r) => contains(r, x, z)) &&
      // Forecourts and gardens around the landmarks stay open.
      !Object.values(landmarks).some(({ at: [lx, lz, w, d] }) => Math.hypot(x - lx, z - lz) < Math.max(w, d) / 2 + 28) &&
      Math.hypot(x, z) > 90 && Math.hypot(x - barracks.x, z - barracks.z) > 210 &&
      !(x > clearing[0] - 3 && x < clearing[2] + 3 && z > clearing[1] - 12 && z < clearing[3]));
  };
  let added = 0;
  // The photographs show villas behind walls all along these streets, also where the map has only a gap:
  // width, depth, how far back from the kerb, room between two.
  const VILLAS = [[/Besar Ijen/, [15, 20, 13, 17, 13, 5]], [/Guntur|Buring|Pahlawan TRIP|Merbabu|Wilis|Retawu|Semeru|Tangkuban|Lawu|Welirang|Kawi|Balapan/, [12, 16, 11, 15, 7.5, 3.5]]];
  const drawn = new Set(PHOTO_HOUSES.map(({ name }) => name));
  const ours = AVENUE_HOUSES.filter(({ name }) => !drawn.has(name)).flatMap(({ points }) => points);
  const tried = {};
  for (const [streets, [w0, w1, d0, d1, back, gap]] of VILLAS) for (const edge of edges) {
    if (edge.kind !== 0 || !streets.test(edge.name)) continue;
    for (const side of [-1, 1]) {
      let left = 3;
      edge.points.slice(1).forEach((b, i) => {
        const a = edge.points[i];
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        const [ux, uz] = [(b.x - a.x) / length, (b.z - a.z) / length];
        const [nx, nz] = [-uz * side, ux * side];
        while (left < length) {
          const [w, d] = [w0 + random() * (w1 - w0), d0 + random() * (d1 - d0)];
          const near = edge.width / 2 + back + random() * 1.5;
          const at = (u, v) => ({ x: a.x + ux * (left + u) + nx * v, z: a.z + uz * (left + u) + nz * v });
          const points = [at(0, near), at(w, near), at(w, near + d), at(0, near + d)];
          if (areaOf(points) < 0) points.reverse();
          const middle = at(w / 2, near + d / 2);
          const open = [0.3, 0.6, 0.9].every((v) => roads.distance(at(w / 2, edge.width / 2 + back * v).x, at(w / 2, edge.width / 2 + back * v).z) > 0.3);
          if (open && fits(points) && !ours.some((p) => Math.hypot(p.x - middle.x, p.z - middle.z) < 20)) {
            const b2 = { points, area: w * d, kind: "yes", levels: 0, name: "", middle, ours: true, villa: true };
            buildings.push(b2);
            taken.add(at2(points), ...extent(at2(points)));
            blocks.add(b2, ...extent(points));
            tried[edge.name] = (tried[edge.name] ?? 0) + 1;
            left += w + gap;
          } else left += 2.5;
        }
        left -= length;
      });
    }
  }
  console.log("villas added after the photographs", tried);
  // The photographs also show these quarters built up without a gap, while the map leaves lots blank.
  const PHOTOGRAPHED = /Basuki Rahmat|Slamet Riyadi|Semeru|Bromo|Buring|Arjuno|Kawi|Welirang|Kahuripan/;
  const seen = edges.filter((e) => PHOTOGRAPHED.test(e.name)).flatMap((e) => e.points);
  const [fences, posts] = [avenueBarriers(), avenuePosts()];
  const stadium = AVENUE_HOUSES.at(-1).points;
  const blank = (points, middle) =>
    seen.some((p) => Math.hypot(p.x - middle.x, p.z - middle.z) < 110) &&
    !stadium.some((p) => Math.hypot(p.x - middle.x, p.z - middle.z) < 45) &&
    [...points, middle].every(({ x, z }) =>
      !posts.some((p) => Math.hypot(p.x - x, p.z - z) < p.radius + 2) &&
      !fences.some((f) => gapTo([x, z], [f.ax, f.az], [f.bx, f.bz]) < 2.5) &&
      !AVENUE_HOUSES.some((h) => contains(h.points, x, z) || h.points.some((p, i) => { const q = h.points[(i + 1) % h.points.length]; return gapTo([x, z], [p.x, p.z], [q.x, q.z]) < 1.6; })));
  const filled = [];
  for (const edge of [...edges].sort((a, b) => a.kind - b.kind)) {
    const [w0, w1, d0, d1, back] = [[10, 15, 12, 19, 5], [9, 13, 10, 15, 3.4], [6.5, 9.5, 8, 12, 1.3]][edge.kind];
    for (const row of [0, 1]) for (const side of [-1, 1]) {
      let left = 4;
      edge.points.slice(1).forEach((b, i) => {
        const a = edge.points[i];
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        const [ux, uz] = [(b.x - a.x) / length, (b.z - a.z) / length];
        const [nx, nz] = [-uz * side, ux * side];
        while (left < length) {
          const w = w0 + random() * (w1 - w0);
          const d = d0 + random() * (d1 - d0);
          const near = edge.width / 2 + back + random() * 1.5 + row * (d1 + 3);
          const at = (u, v) => ({ x: a.x + ux * (left + u) + nx * v, z: a.z + uz * (left + u) + nz * v });
          let points = [at(0, near), at(w, near), at(w, near + d), at(0, near + d)];
          if (areaOf(points) < 0) points.reverse();
          const middle = at(w / 2, near + d / 2);
          const lot = !empty(middle.x, middle.z);
          if ((!lot || blank(points, middle)) && fits(points)) {
            if (lot) filled.push(middle);
            const b2 = { points, area: w * d, kind: "yes", levels: 0, name: "", middle, ours: true };
            buildings.push(b2);
            taken.add(at2(points), ...extent(at2(points)));
            blocks.add(b2, ...extent(points));
            added++;
            left += w + 0.8 + random() * 1.6;
          } else left += 3;
        }
        left -= length;
      });
    }
  }
  /** The plot a house takes up, a little more than its walls. */
  function at2(points) {
    const c = { x: (points[0].x + points[2].x) / 2, z: (points[0].z + points[2].z) / 2 };
    return points.map((p) => ({ x: p.x + (p.x - c.x) * 0.12, z: p.z + (p.z - c.z) * 0.12 }));
  }
  console.log("homes added where the map is empty", added, "of which on blank lots in the photographs", filled.length);
}

const nearestName = (p) => {
  let best = { gap: 60, name: "" };
  for (const { points, name, kind } of edges) {
    if (kind !== 0) continue;
    for (let i = 0; i + 1 < points.length; i++) {
      const gap = gapTo([p.x, p.z], [points[i].x, points[i].z], [points[i + 1].x, points[i + 1].z]);
      if (gap < best.gap) best = { gap, name };
    }
  }
  return best.name;
};

/** Order matters: the game reads styles by number. */
const STYLES = ["home", "shop", "house", "villa", "modern", "tower", "hall", "mosque", "church", "stadium", "canopy"];
for (const b of buildings) {
  b.edges = b.points.map((p, i) => {
    const q = b.points[(i + 1) % b.points.length];
    const length = Math.hypot(q.x - p.x, q.z - p.z);
    const [nx, nz] = [(q.z - p.z) / length, -(q.x - p.x) / length];
    return { p, q, length, nx, nz, x: (p.x + q.x) / 2, z: (p.z + q.z) / 2 };
  });
  for (const edge of b.edges) {
    const ahead = { x: edge.x + edge.nx * 2, z: edge.z + edge.nz * 2 };
    edge.main = main.distance(ahead.x, ahead.z);
    edge.any = roads.distance(ahead.x, ahead.z);
    const [mx, ax] = [main.distance(edge.x, edge.z), roads.distance(edge.x, edge.z)];
    edge.facesMain = edge.main < 12 && edge.main < mx - 1;
    edge.facesAny = edge.any < 10 && edge.any < ax - 1;
  }
  const street = b.edges.some((e) => e.facesMain && e.length > 3) ? nearestName(b.middle) : "";
  const { area, kind } = b;
  const roll = random();
  let style = "home";
  let floors = area > 60 && random() < 0.27 ? 2 : 1;
  if (kind === "mosque") [style, floors] = ["mosque", area > 250 ? 2 : 1];
  else if (kind === "church" || kind === "chapel") [style, floors] = ["church", 2];
  else if (/^(school|hospital|college|public|office|village_office|train_station)$/.test(kind)) [style, floors] = ["hall", area > 500 ? 2 : 1];
  else if (street) {
    const { quarter } = streetOf(street);
    // Shares of shop, house, villa; the rest is newer than 1980.
    const [shop, house, villa] = { row: [0.72, 0.8, 0.8], trade: [0.42, 0.6, 0.66], garden: [0.06, 0.24, 0.82], kampung: [0.25, 0.6, 0.6] }[quarter];
    if (area > 1500) [style, floors] = ["modern", 3 + Math.floor(roll * 3)];
    else if (area > (quarter === "garden" ? 700 : 520)) [style, floors] = [roll < 0.55 ? "modern" : quarter === "row" ? "shop" : "house", 2 + Math.floor(random() * 2)];
    else {
      style = roll < shop ? "shop" : roll < house ? "house" : roll < villa ? "villa" : "modern";
      floors = style === "villa" ? (area > 140 && random() < 0.4 ? 2 : 1) : 2 + (random() < (style === "modern" ? 0.4 : 0.1) ? 1 : 0);
      if (quarter !== "row" && style !== "villa" && random() < 0.25) floors = Math.max(1, floors - 1);
    }
  } else if (area > 420) [style, floors] = ["hall", roll < 0.4 ? 2 : 1];
  if (/^(SMA|SMK|SMP|SLTP|SD|Madrasah|Yayasan)/.test(b.name)) [style, floors] = ["hall", 2];
  if (/Masjid/.test(b.name)) [style, floors] = ["mosque", area > 250 ? 2 : 1];
  if (/Gereja|Greja|GKI|GBI|GPdI|GBIS|Batak/.test(b.name)) [style, floors] = ["church", 2];
  if (kind === "roof") [style, floors] = ["canopy", 1];
  const [ox, oz] = [b.middle.x * cos + b.middle.z * sin, -b.middle.x * sin + b.middle.z * cos];
  if (SCHOOLS.some(([x, z]) => Math.hypot(ox - x, oz - z) < 15)) [style, floors] = ["hall", 2];
  if (b.levels) floors = b.levels;
  if (floors > 6) style = "tower";
  if (KNOWN[b.id]) [style, floors] = KNOWN[b.id];
  if (b.villa) [style, floors] = ["villa", roll < 0.35 ? 2 : 1];
  Object.assign(b, { style, floors });
}
/** Covers a building with rectangles, so each wing gets a tiled roof and they meet in valleys. */
function roofsFor(points) {
  const box = boxAround(points);
  if (Math.abs(areaOf(points)) / box.w / box.d > 0.9) return box.d < 30 ? [box] : [];
  const [ux, uz] = [Math.cos(box.angle), -Math.sin(box.angle)];
  const local = points.map((p) => ({ x: (p.x - box.x) * ux + (p.z - box.z) * uz, z: -(p.x - box.x) * uz + (p.z - box.z) * ux }));
  const cuts = (values) => values.sort((a, b) => a - b).filter((v, i, all) => i === 0 || v - all[i - 1] > 0.05).reduce((list, v) => (list.length && v - list.at(-1) < 0.9 ? list : [...list, v]), []);
  const [xs, zs] = [cuts(local.map((p) => p.x)), cuts(local.map((p) => p.z))];
  if (xs.length < 2 || zs.length < 2 || xs.length > 26 || zs.length > 26) return [];
  const [nx, nz] = [xs.length - 1, zs.length - 1];
  const cell = (i, j) => (xs[i + 1] - xs[i]) * (zs[j + 1] - zs[j]);
  const full = Array.from({ length: nx }, (_, i) => Array.from({ length: nz }, (_, j) => contains(local, (xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2)));
  const bare = full.map((column) => [...column]);
  let left = 0;
  full.forEach((column, i) => column.forEach((yes, j) => (left += yes ? cell(i, j) : 0)));
  const total = left;
  const found = [];
  while (left > total * 0.05 && found.length < 9) {
    let best = null;
    for (let i0 = 0; i0 < nx; i0++) for (let j0 = 0; j0 < nz; j0++) {
      let most = nz;
      let gain = [];
      for (let i1 = i0; i1 < nx && most > j0; i1++) {
        let j = j0;
        while (j < most && full[i1][j]) j++;
        most = j;
        gain.push(i1);
        if (most <= j0) break;
        let fresh = 0;
        for (const i of gain) for (let k = j0; k < most; k++) if (bare[i][k]) fresh += cell(i, k);
        const [w, d] = [xs[i1 + 1] - xs[i0], zs[most] - zs[j0]];
        const score = fresh + w * d * 0.2;
        if (fresh > 0 && Math.min(w, d) > 1.5 && (!best || score > best.score)) best = { score, fresh, i0, i1, j0, j1: most, w, d };
      }
    }
    if (!best) break;
    for (let i = best.i0; i <= best.i1; i++) for (let j = best.j0; j < best.j1; j++) bare[i][j] = false;
    left -= best.fresh;
    const [cu, cv] = [(xs[best.i0] + xs[best.i1 + 1]) / 2, (zs[best.j0] + zs[best.j1]) / 2];
    found.push({ x: box.x + cu * ux - cv * uz, z: box.z + cu * uz + cv * ux, w: best.w, d: best.d, angle: box.angle });
  }
  // Odd shapes keep a flat roof.
  return left < total * 0.12 && found.every((r) => Math.min(r.w, r.d) < 30) ? found : [];
}
for (const b of buildings) {
  const door = [...b.edges].filter((e) => e.length > 2.4).sort((p, q) => p.any - q.any || q.length - p.length)[0];
  for (const edge of b.edges) {
    // Floors covered by whatever stands against this wall.
    const behind = [0.2, 0.5, 0.8].map((t) => {
      const x = edge.p.x + (edge.q.x - edge.p.x) * t + edge.nx * 0.6;
      const z = edge.p.z + (edge.q.z - edge.p.z) * t + edge.nz * 0.6;
      return buildingAt(x, z, b)?.floors ?? 0;
    });
    edge.hidden = Math.min(...behind, b.floors);
    edge.role = edge.facesMain ? 2 : edge === door || (b.style !== "home" && edge.facesAny) ? 1 : 0;
  }
  b.roofs = /modern|tower|stadium|canopy/.test(b.style) ? [] : roofsFor(b.points);
}
const bays = buildings.reduce((n, b) => n + b.edges.reduce((s, e) => s + Math.max(1, Math.round(e.length / 3)) * (b.floors - e.hidden), 0), 0);
const count = {};
for (const b of buildings) count[b.style] = (count[b.style] ?? 0) + 1;
console.log(count, "wall pieces", bays, "with a pitched roof", buildings.filter((b) => b.roofs.length).length);

// ---- The kampung ----

// Behind the gates of Kayutangan the lanes are as narrow as they really are. This comes
// last, so that nothing elsewhere in the town moves.
{
  const lanes = edges.filter((e) => e.kind === 2 && e.points.every((p) => inKampung(p.x, p.z) || p.z < 545) && e.points.some((p) => inKampung(p.x, p.z)));
  // The way in from the street, as far as the first bends.
  const wide = (p) => (p.x > 110 && p.x < 127 && p.z < 583) || (p.x > 160 && p.x < 174);
  for (const e of lanes) e.width = e.points.every(wide) ? LANE : SIDE_LANE;
  for (const edge of edges) if (edge.race) edge.width = edge.race;
  roads = createRoadMap(edges);
  console.log("lanes in the kampung", lanes.length);
}

// ---- Kerbs ----

const everything = [...edges.flatMap((e) => e.points), ...buildings.map((b) => b.middle)];
const [x0, z0, x1, z1] = extent(everything).map((v, i) => Math.round(v + (i < 2 ? -30 : 30)));
const bounds = { x0, z0, x1, z1 };
console.log("bounds", bounds);

function outlines(step) {
  const columns = Math.ceil((x1 - x0) / step) + 1;
  const rows = Math.ceil((z1 - z0) / step) + 1;
  const value = new Float32Array(columns * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) value[j * columns + i] = roads.distance(x0 + i * step, z0 + j * step) || 1e-6;
  // Each crossing sits on one grid edge. Its number links neighbouring cells.
  const next = new Map();
  const spots = new Map();
  const crossing = (i, j, down) => {
    const at = j * columns + i;
    const id = at * 2 + (down ? 1 : 0);
    if (!spots.has(id)) {
      const a = value[at];
      const t = a / (a - value[down ? at + columns : at + 1]);
      spots.set(id, { x: x0 + (i + (down ? 0 : t)) * step, z: z0 + (j + (down ? t : 0)) * step });
    }
    return id;
  };
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < columns - 1; i++) {
      const at = j * columns + i;
      const [a, b, c, d] = [value[at] > 0, value[at + 1] > 0, value[at + columns + 1] > 0, value[at + columns] > 0];
      if (a === b && b === c && c === d) continue;
      // Walk with land on the right-hand side.
      const [enter, leave] = [[], []];
      const edge = (from, to, id) => from !== to && (from ? leave : enter).push(id());
      edge(a, b, () => crossing(i, j, false));
      edge(b, c, () => crossing(i + 1, j, true));
      edge(c, d, () => crossing(i, j + 1, false));
      edge(d, a, () => crossing(i, j, true));
      if (enter.length === 1) next.set(leave[0], enter[0]);
      else {
        next.set(leave[0], enter[1]);
        next.set(leave[1], enter[0]);
      }
    }
  }
  const loops = [];
  while (next.size > 0) {
    const points = [];
    let id = next.keys().next().value;
    while (id !== undefined && next.has(id)) {
      points.push(spots.get(id));
      const following = next.get(id);
      next.delete(id);
      id = following;
    }
    // Slivers between lanes are paint in real life, not land.
    if (points.length > 8 && Math.abs(areaOf(points)) > 6) loops.push(simplifyLoop(points, 0.07));
  }
  return loops;
}
const kerbs = outlines(1);
console.log("kerbs", kerbs.length, "loops,", kerbs.reduce((n, l) => n + l.length, 0), "points, outer", kerbs.filter((l) => areaOf(l) < 0).length);

// ---- Street furniture ----

const nodesOf = (test) => elements.filter((e) => e.type === "node" && test(e.tags ?? {}) && inBox(e)).map((e) => ({ ...place(e), tags: e.tags, id: e.id }));
const nearestEdge = (p, kinds = [0, 1, 2]) => {
  let best = null;
  edges.forEach((edge, e) => {
    if (!kinds.includes(edge.kind)) return;
    for (let i = 0; i + 1 < edge.points.length; i++) {
      const [a, b] = [edge.points[i], edge.points[i + 1]];
      const gap = gapTo([p.x, p.z], [a.x, a.z], [b.x, b.z]);
      if (!best || gap < best.gap) best = { gap, e, edge, heading: Math.atan2(-(b.x - a.x), -(b.z - a.z)) };
    }
  });
  return best;
};
const signalNodes = nodesOf((t) => t.highway === "traffic_signals");
const clusters = [];
for (const node of signalNodes) {
  let cluster = clusters.find((c) => c.some((o) => Math.hypot(o.x - node.x, o.z - node.z) < 60));
  if (!cluster) clusters.push((cluster = []));
  cluster.push(node);
}
const signals = clusters.flatMap((cluster, junction) => {
  const centre = { x: cluster.reduce((s, p) => s + p.x, 0) / cluster.length, z: cluster.reduce((s, p) => s + p.z, 0) / cluster.length };
  return cluster.map((node) => {
    const { edge, heading } = nearestEdge(node, [0, 1]);
    const inward = -Math.sin(heading) * (centre.x - node.x) - Math.cos(heading) * (centre.z - node.z);
    const forwards = edge.oneWay || (node.tags["traffic_signals:direction"] ? node.tags["traffic_signals:direction"] !== "backward" : inward >= 0);
    return { ...node, junction, width: edge.width, heading: forwards ? heading : heading + Math.PI };
  });
});
const crossings = [...nodesOf((t) => t.highway === "crossing"), ...SEEN_CROSSINGS.map(([x, z]) => ({ x, z }))].flatMap((node) => {
  const { gap, edge, heading } = nearestEdge(node, [0, 1]);
  return gap < 2 ? [{ ...node, heading, width: edge.width }] : [];
});
const open = (x, z, room) => !buildings.length || ![[0, 0], [room, 0], [-room, 0], [0, room], [0, -room]].some(([a, b]) => buildingAt(x + a, z + b));
const trees = nodesOf((t) => t.natural === "tree");
for (const e of elements) {
  if (e.tags?.natural !== "tree_row") continue;
  const points = e.geometry.map(place);
  points.slice(1).forEach((b, i) => {
    const a = points[i];
    const steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 8));
    for (let k = 0; k < steps; k++) trees.push({ x: a.x + ((b.x - a.x) * k) / steps, z: a.z + ((b.z - a.z) * k) / steps });
  });
}
const mapped = trees.filter((t) => roads.distance(t.x, t.z) > 0.3);

// ---- What covers the ground ----

// Empty land that became a park gets a lawn too. Groves stay wild.
const lawns = existsSync("src/game/park-sites.json") ? JSON.parse(readFileSync("src/game/park-sites.json", "utf8")).filter((p) => p[5] !== 3) : [];

// Red: metres to the kerb of a main road. Green: parks. Blue: metres to any road.
const texel = 2;
const [wide, high] = [Math.ceil((x1 - x0) / texel), Math.ceil((z1 - z0) / texel)];
const shape = (r) => r.map((p) => `${((p.x - x0) / texel).toFixed(2)},${((p.z - z0) / texel).toFixed(2)}`).join(" ");
const parks = await sharp(
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${high}"><rect width="100%" height="100%"/>${green.map((r) => `<polygon points="${shape(r)}" fill="#fff"/>`).join("")}${lawns
    .map(([x, z, r]) => `<circle cx="${(x - x0) / texel}" cy="${(z - z0) / texel}" r="${r / texel}" fill="#fff"/>`)
    .join("")}</svg>`),
).removeAlpha().raw().toBuffer();
// Shopfronts stand on paving that runs from the kerb to the door.
const GREEN_YARDS = new Set([...PHOTO_HOUSES.filter(({ name, fence }) => fence && name !== "museum").map(({ name }) => name), "cathedral", "cream-villa", "brick-church", "white-school", "stadium", "library", "scallop-house"]);
const PAVED = new Set(["shop", "modern", "tower"]);
const fronts = await sharp(
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${high}"><rect width="100%" height="100%"/>${buildings
    .filter((b) => PAVED.has(b.style))
    .concat(AVENUE_HOUSES.filter((h) => !GREEN_YARDS.has(h.name)))
    .map((b) => `<polygon points="${shape(b.points)}" fill="#fff" stroke="#fff" stroke-width="${18 / texel}" stroke-linejoin="round"/>`)
    .join("")}</svg>`),
).removeAlpha().raw().toBuffer();
const zones = Buffer.alloc(wide * high * 3);
for (let j = 0; j < high; j++) {
  for (let i = 0; i < wide; i++) {
    const [x, z] = [x0 + (i + 0.5) * texel, z0 + (j + 0.5) * texel];
    const at = (j * wide + i) * 3;
    const kerb = main.distance(x, z);
    const paving = fronts[at] > 127 && parks[at] < 127 && kerb < 14;
    zones[at] = Math.max(0, Math.min(255, (((paving ? Math.min(kerb, 1.5) : kerb) + 8) / 24) * 255));
    zones[at + 1] = parks[at];
    zones[at + 2] = Math.max(0, Math.min(255, ((roads.distance(x, z) + 8) / 24) * 255));
  }
}
await sharp(zones, { raw: { width: wide, height: high, channels: 3 } }).webp({ lossless: true }).toFile("public/textures/zones.webp");

// ---- Compact output ----

/** Whole numbers, each point given as steps from the one before. */
const pack = (points, unit) => {
  let [px, pz] = [0, 0];
  return points.flatMap((p) => {
    const [x, z] = [Math.round(p.x / unit), Math.round(p.z / unit)];
    const step = [x - px, z - pz];
    [px, pz] = [x, z];
    return step;
  });
};
const names = [...new Set(edges.map((e) => e.name))];
const ids = new Map([...reached].map((id, i) => [id, i]));
const r1 = (v) => Math.round(v * 10) / 10;
const r3 = (v) => Math.round(v * 1000) / 1000;
const station = landmarks.station;
const output = {
  source: "© OpenStreetMap contributors, ODbL 1.0",
  date: osm3s.timestamp_osm_base,
  north: r3(north),
  bounds,
  shop: [r1(shop.x), r1(shop.z), ids.get("shop"), r1(plot.width)],
  // x, z, width, depth, rotation about y with the front towards +z at 0.
  landmarks: Object.fromEntries(Object.entries(landmarks).map(([k, { at }]) => [k, [...at.slice(0, 4).map(r1), r3(at[4])]])),
  names,
  // Name, kind, width in decimetres, one-way, from, to, line in decimetres.
  roads: edges.map((e) => [names.indexOf(e.name), e.kind, Math.round(e.width * 10), Number(e.oneWay), ids.get(e.from), ids.get(e.to), pack(e.points, 0.1)]),
  styles: STYLES,
  // Style, floors, rectangles under tiled roofs, walls (hidden floors * 3 + role), outline in decimetres.
  buildings: buildings.map((b) => [
    STYLES.indexOf(b.style),
    b.floors,
    b.roofs.map((r) => [r1(r.x), r1(r.z), r1(r.w), r1(r.d), r3(r.angle)]),
    b.edges.map((e) => e.hidden * 3 + e.role),
    pack(b.points, 0.1),
  ]),
  kerbs: kerbs.map((l) => pack(l, 0.01)),
  signals: signals.map((s) => [r1(s.x), r1(s.z), r3(s.heading), s.junction, r1(s.width)]),
  crossings: crossings.map((s) => [r1(s.x), r1(s.z), r3(s.heading), r1(s.width)]),
  trees: mapped.map((t) => [r1(t.x), r1(t.z)]),
  water: water.map((l) => pack(l, 0.1)),
  river: river.map((l) => pack(l, 0.1)),
  rails: rails.map((l) => pack(l, 0.1)),
};
const text = JSON.stringify(output);
writeFileSync("src/game/malang-map.json", text);
console.log("map", (text.length / 1e6).toFixed(2), "MB; signals", signals.length, "in", clusters.length, "junctions; crossings", crossings.length, "trees", mapped.length, "parks", green.length, "water", water.length, "rails", rails.length);
console.log("landmarks", output.landmarks, "shop", output.shop, "station to shop", Math.round(Math.hypot(station.at[0] - shop.x, station.at[1] - shop.z)), "m as the crow flies");
