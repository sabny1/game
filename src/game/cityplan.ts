// Works out the whole town: ground, buildings, street things and trees.
// This takes a slow computer many seconds, so scripts/bake-city.mjs does it once and saves the result.
import { onApron, SITE } from "../workshop/place.ts";
import { atEntrance } from "./stations.ts";
import * as THREE from "three";
import { type Sign, unitsOf } from "./buildings.ts";
import { onPlot } from "./cafe.ts";
import { inTuguPark, MEDIANS, onIjen, type Patch, planGardens } from "./gardens.ts";
import { HOME_POOL } from "./home.ts";
import { KAHURIPAN_TREES, nearKahuripan } from "./kahuripan.ts";
import { onKayutangan, planKayutangan, WALKWAY } from "./kayutangan.ts";
import {
  areaOf, awayFromRoad, BOUNDS, contains, createPath, createRandom, CROSSINGS, CURB_HEIGHT, forward, KEDAI, KERBS, LANDMARKS,
  mainDistance, nearestRoad, type Point, RAILS, type Road, roadDistance, ROADS, SIGNALS, type Town,
} from "./layout.ts";
import { lit, tubeOf } from "./neon.ts";
import { parkPosts } from "./parkShapes.ts";
import { LIP, planPavement } from "./pavement.ts";
import { HALL_TREES, onRing } from "./ring.ts";
import { RIYADI_TREES } from "./avenue.ts";
import { PHOTO_TREES } from "./photo-houses.ts";
import { GAJAH_TREES, nearGajah } from "./gajahmada.ts";
import { streetOf } from "./streets.ts";
import { Solids } from "./solids.ts";
import { isDivided, planArrows } from "./street.ts";
import { signUv } from "./textures.ts";
import { type Copies, type Copy, sortCopies, TREE_KINDS, type TreeKind, TREES } from "./trees.ts";
export function signGeometry(signs: Sign[]) {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  for (const { x, y, z, facing, sign, width, height, kind } of signs) {
    const [u0, v0, u1, v1] = signUv(kind, sign);
    const [w, h] = [width / 2, height / 2];
    const [cos, sin] = [Math.cos(facing), Math.sin(facing)];
    for (const [px, py, u, v] of [
      [-w, -h, u0, v0], [w, -h, u1, v0], [w, h, u1, v1],
      [-w, -h, u0, v0], [w, h, u1, v1], [-w, h, u0, v1],
    ] as const) {
      positions.push(x + cos * px, y + py, z - sin * px);
      normals.push(sin, 0, cos);
      uvs.push(u, v);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}

// ---- Ground ----

/** Fills the land between the roads: every loop with a positive area, and all around town. */
export function landGeometry(rivers: Town["rivers"]) {
  const { x0, z0, x1, z1 } = BOUNDS;
  const pad = 700;
  const rim = [[x0 - pad, z0 - pad], [x1 + pad, z0 - pad], [x1 + pad, z1 + pad], [x0 - pad, z1 + pad]].map(([x, z]) => new THREE.Vector2(x, z));
  const blocks = KERBS.filter((loop) => areaOf(loop) > 0).map((loop) => ({ loop, holes: [] as THREE.Vector2[][] }));
  const holes = KERBS.filter((loop) => areaOf(loop) < 0).map(flat);
  // Each river leaves a hole in the block it runs through, and so does the pool at home.
  for (const bank of [...rivers.map(({ bank }) => bank), HOME_POOL]) (blocks.find(({ loop }) => contains(loop, bank[0]!.x, bank[0]!.z))?.holes ?? holes).push(flat(bank));
  return flatGeometry(CURB_HEIGHT, [
    [rim, holes],
    ...blocks.map(({ loop, holes }): Sheet => [flat(loop), holes]),
    ...rivers.flatMap(({ islands }) => islands.map((loop): Sheet => [flat(loop), []])),
  ]);
}

const onKahuripan = (p: Point) => nearKahuripan(p) && nearestRoad(p, 0).road.name === "Jl. Kahuripan";

/** One sheet of asphalt under everything, open where the rivers run. */
export function roadGeometry(rivers: Town["rivers"]) {
  const { x0, z0, x1, z1 } = BOUNDS;
  const rim = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => new THREE.Vector2(x, z));
  return flatGeometry(0, [[rim, [...rivers.map(({ bank }) => flat(bank)), flat(HOME_POOL)]]]);
}

type Sheet = [outline: THREE.Vector2[], holes: THREE.Vector2[][]];
const flat = (loop: readonly Point[]) => loop.map(({ x, z }) => new THREE.Vector2(x, z));

/** Level ground at one height, with holes. */
function flatGeometry(height: number, shapes: Sheet[]) {
  const positions: number[] = [];
  const index: number[] = [];
  for (const [outer, holes] of shapes) {
    const start = positions.length / 3;
    const all = [outer, ...holes].flat();
    for (const v of all) positions.push(v.x, height, v.y);
    for (const [p, q, r] of THREE.ShapeUtils.triangulateShape(outer, holes) as [number, number, number][]) {
      const [a, b, c] = [all[p]!, all[q]!, all[r]!];
      const up = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0;
      index.push(start + p, start + (up ? q : r), start + (up ? r : q));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setIndex(index);
  return geometry;
}

/** A strip of the given width along a line, lying flat. */
function strip(solids: Solids, line: readonly Point[], width: number, y: number, colour: string) {
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i]!, line[i + 1]!];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    if (length < 0.05) continue;
    const facing = Math.atan2(b.x - a.x, b.z - a.z);
    // Overlap a little, so bends show no gaps.
    solids.at({ x: (a.x + b.x) / 2, y, z: (a.z + b.z) / 2, facing });
    const [w, h] = [width / 2, length / 2 + Math.min(width, 1) * 0.12];
    solids.face([[-w, 0, h], [w, 0, h], [w, 0, -h], [-w, 0, -h]], colour);
  }
}

export function planPaint() {
  const paint = new Solids();
  const white = "#ffffff";
  // Where three or more main roads meet, or a light stands, lines stop.
  const meeting = new Map<number, { count: number; at: Point }>();
  for (const { kind, from, to, path } of ROADS) {
    if (kind !== 0) continue;
    for (const [node, at] of [[from, path.points[0]!], [to, path.points[path.points.length - 1]!]] as const) {
      meeting.set(node, { count: (meeting.get(node)?.count ?? 0) + 1, at });
    }
  }
  const busy = [...meeting.values()].filter(({ count }) => count > 2).map(({ at }) => at);
  const clear = ({ x, z }: Point) =>
    !busy.some((p) => Math.hypot(p.x - x, p.z - z) < 13) && !CROSSINGS.some((p) => Math.hypot(p.x - x, p.z - z) < 5);
  const yellow = "#e0a62e";
  const lanesOf = (road: Road) => (isDivided(road) ? 4 : Math.max(2, Math.floor(road.width / 3.6)));
  const line = (x0: number, x1: number, half: number, colour: string) =>
    paint.face([[x0, 0, half], [x1, 0, half], [x1, 0, -half], [x0, 0, -half]], colour);
  for (const road of ROADS) {
    const { kind, width, path, oneWay } = road;
    if (kind !== 0 || width < 6.4) continue;
    const lanes = lanesOf(road);
    const divided = isDivided(road);
    for (let d = 1.5; d < path.length - 0.5; d += 3) {
      const at = path.at(d);
      if (!clear(at)) continue;
      const right = forward(at.heading - Math.PI / 2);
      const on = (s: number) => paint.at({ x: at.x + right.x * s, y: 0.006, z: at.z + right.z * s, facing: at.heading });
      for (let lane = 1; lane < lanes; lane++) {
        const s = (lane / lanes - 0.5) * width;
        if ((!oneWay || divided) && lane * 2 === lanes) {
          // Traffic comes the other way beyond a double line, or a barrier stands there.
          const apart = divided ? 0.3 : 0.06;
          on(s);
          line(-apart - 0.11, -apart, 1.54, white);
          line(apart, apart + 0.11, 1.54, white);
        } else if (Math.floor(d / 3) % 3 === 0) {
          on(s);
          line(-0.065, 0.065, 1.5, white);
        }
      }
      // The edge of the lane, unless another road runs along there.
      for (const side of [1, -1]) {
        const s = side * (width / 2 - 0.38);
        const gap = roadDistance(at.x + right.x * s, at.z + right.z * s);
        if (gap < -0.6 || gap > -0.2) continue;
        on(s);
        line(-0.05, 0.05, 1.54, white);
      }
    }
  }
  // Where the two halves of Kahuripan run side by side, a double line keeps them apart.
  const seam = createPath([{ x: -104.6, z: 470 }, { x: -103.2, z: 454 }, { x: -100.4, z: 440 }, { x: -97.4, z: 425 }, { x: -94.8, z: 413 }]);
  for (let d = 1.5; d < seam.length; d += 3) {
    const at = seam.at(d);
    if (roadDistance(at.x, at.z) > -1) continue;
    paint.at({ ...at, y: 0.006, facing: at.heading });
    line(-0.17, -0.06, 1.54, white);
    line(0.06, 0.17, 1.54, white);
  }
  for (const { x, z, facing } of planArrows(lanesOf)) {
    paint.at({ x, y: 0.007, z, facing });
    line(-0.08, 0.08, 1.7, white);
    paint.face([[-0.42, 0, -1.2], [0.42, 0, -1.2], [0, 0, -2.6]], white);
  }
  for (const { x, z, heading, width } of CROSSINGS) {
    paint.at({ x, y: 0.007, z, facing: heading });
    const bars = Math.floor((width - 0.5) / 1.2);
    for (let k = 0; k < bars; k++) {
      const s = (k + 0.5 - bars / 2) * 1.2;
      paint.face([[s - 0.31, 0, 1.75], [s + 0.31, 0, 1.75], [s + 0.31, 0, -1.75], [s - 0.31, 0, -1.75]], white);
    }
  }
  for (const { x, z, heading, width } of SIGNALS) {
    // The line drivers wait behind.
    paint.at({ x, y: 0.007, z, facing: heading });
    const w = width / 2 - 0.3;
    paint.face([[-w, 0, 1.45], [w, 0, 1.45], [w, 0, 1], [-w, 0, 1]], white);
    // Keep clear: a hatched wedge at the kerb before the junction.
    if (width < 7) continue;
    const [near, far, wide] = [2.6, 15, 1.9];
    for (const [x0, x1] of [[-w + wide, -w + wide + 0.13], [-w, -w + 0.13]] as const) paint.face([[x0, 0, far], [x1, 0, far], [x1, 0, near], [x0, 0, near]], yellow);
    for (let d = near; d < far - 1; d += 2.1) paint.face([[-w, 0, d + 1.5], [-w + wide, 0, d + 0.32], [-w + wide, 0, d], [-w, 0, d + 1.18]], yellow);
  }
  return paint.build();
}

const RIVER_LEVEL = -1.55;
const PARAPET = 0.72;

/** Water between stone banks with a low wall on top, a dark arch under every bridge, and the railway. */
export function planWaterAndRails(rivers: Town["rivers"]) {
  const water = new Solids();
  const banks = new Solids();
  for (const { bank, islands } of rivers) {
    const { x, z } = bank[0]!;
    water.at({ x, y: RIVER_LEVEL, z, facing: 0 }).lid(bank.map((p) => ({ x: p.x - x, z: p.z - z })), 0, "#3a3d2a");
    for (const loop of [bank, ...islands]) {
      loop.forEach((a, i) => {
        const b = loop[(i + 1) % loop.length]!;
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        if (length < 0.02) return;
        // In this frame +z looks at the water.
        const facing = Math.atan2(-(b.z - a.z), b.x - a.x);
        const at = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, facing };
        const w = length / 2;
        const foot = RIVER_LEVEL - 0.3 - CURB_HEIGHT;
        banks.at({ ...at, y: CURB_HEIGHT }).face([[-w, foot, 0], [w, foot, 0], [w, 0, 0], [-w, 0, 0]], "#6f695d");
        banks.box([length + 0.1, PARAPET, 0.2], [0, PARAPET / 2, -0.1], "#b9b4a8", "d").box([length + 0.16, 0.08, 0.3], [0, PARAPET + 0.04, -0.1], "#8f8a7f");
        // Where the river goes under a bridge.
        if (length > 2.6 && Math.abs(roadDistance(at.x, at.z) - 2.9) < 0.5) {
          const wide = Math.min(length - 1, 5) / 2;
          banks.box([wide * 2 + 0.5, 1.5, 0.16], [0, foot + 0.95, 0.06], "#8a8478", "d").box([wide * 2, 1.25, 0.1], [0, foot + 0.82, 0.12], "#0c0d0c", "d");
        }
      });
    }
  }
  const rails = new Solids();
  for (const line of RAILS) {
    strip(rails, line, 3, CURB_HEIGHT + 0.03, "#6a6259");
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i]!, line[i + 1]!];
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      rails.at({ x: (a.x + b.x) / 2, y: CURB_HEIGHT, z: (a.z + b.z) / 2, facing: Math.atan2(b.x - a.x, b.z - a.z) });
      for (const side of [-0.55, 0.55]) rails.box([0.08, 0.16, length], [side, 0.12, 0], "#7a5a48", "fbd");
      for (let d = 0.6 - length / 2; d < length / 2; d += 1.3) rails.box([2, 0.06, 0.24], [0, 0.06, d], "#4b4238", "d");
    }
  }
  return { water: water.build(), banks: banks.build(), rails: rails.build() };
}

/** The same loop, walked in short equal steps. */
function createSteps(loop: readonly Point[], step: number): Point[] {
  const path = createPath([...loop], true);
  const count = Math.max(4, Math.round(path.length / step / 2) * 2);
  return Array.from({ length: count }, (_, k) => path.at((k / count) * path.length));
}

/** Kerb stones along every edge of the road: painted on main roads, plain in lanes. */
/** Kerbs, in half metres along the workshop, where its yard runs over them and they are left out. */
const CUT_KERBS: Point[][] = KERBS.map((kerb) =>
  kerb.flatMap((a, i) => {
    const b = kerb[(i + 1) % kerb.length]!;
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    const t = long && Math.max(0, Math.min(1, ((SITE.x - a.x) * (b.x - a.x) + (SITE.z - a.z) * (b.z - a.z)) / long ** 2));
    if (Math.hypot(a.x + (b.x - a.x) * t - SITE.x, a.z + (b.z - a.z) * t - SITE.z) > 20) return [a];
    const steps = Math.ceil(long / 0.5);
    return Array.from({ length: steps }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / steps, z: a.z + ((b.z - a.z) * k) / steps }));
  }),
);

export function curbGeometry(painted: boolean) {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colours: number[] = [];
  const h = CURB_HEIGHT + 0.012;
  const lip = painted ? 0.22 : 0.14;
  for (const kerb of CUT_KERBS) {
    let along = 0;
    // On Ijen, Kayutangan and Kahuripan the stones are painted black and white, half a metre each.
    const marked = (p: Point) => onIjen(p, 1) || onKayutangan(p, 1) || onKahuripan(p);
    const striped = painted && kerb.some(marked);
    const points = striped ? createSteps(kerb, 0.55) : kerb;
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length]!;
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      if (length < 1e-4) return;
      const [nx, nz] = [-(b.z - a.z) / length, (b.x - a.x) / length];
      const [ix, iz] = [nx * lip, nz * lip];
      const [u, v] = [along / 2, (along + length) / 2];
      along += length;
      const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      if (mainDistance(middle.x, middle.z) < 0.4 !== painted) return;
      if (onApron(middle)) return;
      // Yellow where nobody may park.
      const keepClear = painted && [...CROSSINGS, ...SIGNALS].some((p) => Math.hypot(p.x - middle.x, p.z - middle.z) < 15);
      for (const [x, y, z, s, t, up] of [
        [a.x, 0, a.z, u, 0, 0], [b.x, h, b.z, v, 0.5, 0], [b.x, 0, b.z, v, 0, 0],
        [a.x, 0, a.z, u, 0, 0], [a.x, h, a.z, u, 0.5, 0], [b.x, h, b.z, v, 0.5, 0],
        [a.x, h, a.z, u, 0.5, 1], [b.x + ix, h, b.z + iz, v, 1, 1], [b.x, h, b.z, v, 0.5, 1],
        [a.x, h, a.z, u, 0.5, 1], [a.x + ix, h, a.z + iz, u, 1, 1], [b.x + ix, h, b.z + iz, v, 1, 1],
      ] as const) {
        positions.push(x, y, z);
        normals.push(up ? 0 : -nx, up, up ? 0 : -nz);
        uvs.push(s, t);
        colours.push(...(striped && marked(middle) ? (i % 2 ? [0.72, 0.71, 0.68] : [0.045, 0.045, 0.045]) : keepClear ? [0.72, 0.42, 0.07] : [0.62, 0.59, 0.54]));
      }
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}

/** The pavement beside main roads, round the corner into side streets, up to the houses. */
/** Lawn between the two carriageways of Jalan Ijen. */
export function medianGeometry() {
  const position: number[] = [];
  const index: number[] = [];
  for (const kerb of MEDIANS) {
    const start = position.length / 3;
    for (const { x, z } of kerb) position.push(x, CURB_HEIGHT + 0.012, z);
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(kerb.map(({ x, z }) => new THREE.Vector2(x, z)), [])) index.push(start + a!, start + c!, start + b!);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute("laidAt", new THREE.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  geometry.setIndex(index);
  return geometry;
}

export function walkGeometry(kind: "plain" | "heritage" | "avenue") {
  const heritage = kind === "heritage";
  const style = (p: Point) => (onKayutangan(p, 2) || onKahuripan(p) ? "heritage" : onIjen(p, 2) ? "avenue" : "plain");
  const positions: number[] = [];
  const laid: number[] = [];
  const index: number[] = [];
  for (const ribs of [
    ...planPavement(CUT_KERBS, (p) => mainDistance(p.x, p.z) <= 3.4 && style(p) === kind && !onApron(p) && (!heritage || onPlot(p, 0.6) || (onKahuripan(p) && !onKayutangan(p, 2))), kind === "avenue" ? 5.4 : undefined),
    ...(heritage ? planPavement(CUT_KERBS, (p) => mainDistance(p.x, p.z) <= 3.4 && onKayutangan(p, 2) && !onPlot(p, 0.6), 5.4) : []),
  ]) {
    const start = positions.length / 3;
    for (const { inner, outer, along, deep } of ribs) {
      positions.push(inner.x, CURB_HEIGHT + 0.008, inner.z, outer.x, CURB_HEIGHT + 0.008, outer.z);
      laid.push(along, 0, along, deep - LIP);
    }
    index.push(start, start + 1, start + 3, start, start + 3, start + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute("laidAt", new THREE.Float32BufferAttribute(laid, 2));
  geometry.setIndex(index);
  return geometry;
}

const WALL_PAINT = ["#efe8d8", "#d8d0bf", "#b9a68c", "#f3f0e8", "#a9b3a4", "#c98f6e"];
type FenceStyle = "plain" | "bars" | "pillars" | "timber" | "boards" | "tall" | "green" | "slats" | "stone" | "arcs";
/** What stands before the houses, street by street, as the owner's photographs show it (docs/photo-notes.md). */
const FENCED: [RegExp, FenceStyle[]][] = [
  // South of the church low white walls with pillars and pickets, timber here and there, white boards.
  [/Ijen/, ["pillars", "tall", "pillars", "green", "timber", "pillars", "slats", "boards"]],
  [/Semeru|Tangkuban|Kawi|Arjun/, ["stone", "stone", "pillars", "bars"]],
  [/Lawu|Welirang|Panderman/, ["green", "boards", "green", "bars"]],
  [/Bromo|Batok|Buring/, ["bars", "timber", "stone", "timber"]],
  [/Slamet Riyadi|Suprapto/, ["arcs", "pillars", "boards", "arcs"]],
  [/Guntur|Merbabu|Pahlawan|Balapan|Wilis|Retawu|Jl\. Taman|Gede|Jakarta/, ["tall", "slats", "green", "pillars", "stone"]],
];
const FENCE_AT: FenceStyle[] = ["plain", "bars", "bars"];
function fenceStyle(x: number, z: number, plot: number): FenceStyle {
  const name = nearestRoad({ x, z }, 0).road.name;
  const styles = FENCED.find(([street]) => street.test(name))?.[1] ?? FENCE_AT;
  return styles[(plot * 5 + (plot >> 3)) % styles.length]!;
}

/** Garden walls along the pavement, one kind for each house. */
export function planWallsAndBars({ fences }: Town) {
  const walls = new Solids();
  const bars = new Solids();
  for (const { ax, az, bx, bz, facing, length, plot } of fences) {
    const frame = { x: (ax + bx) / 2, y: CURB_HEIGHT, z: (az + bz) / 2, facing };
    const style = fenceStyle(frame.x, frame.z, plot);
    const own = WALL_PAINT[(plot * 7) % WALL_PAINT.length]!;
    const white = plot % 2 ? "#eeebe2" : "#e2ddd0";
    walls.at(frame);
    bars.at(frame);
    /** Upright iron from y to top, held by two rails. */
    const iron = (y: number, top: number, colour: string, step = 0.17, thick = 0.022, spear = 0) => {
      const count = Math.max(1, Math.round(length / step));
      for (let k = 0; k < count; k++) {
        const high = top - y + (k % 2 ? spear : 0);
        bars.box([thick, high, thick], [((k + 0.5) / count - 0.5) * length, y + high / 2, 0], colour, "td");
      }
      for (const at of [y + 0.12, top - 0.14]) bars.box([length, 0.04, 0.03], [0, at, 0], colour);
    };
    const foot = (high: number, colour: string, cap?: string, thick = 0.16) => {
      walls.box([length + 0.04, high, thick], [0, high / 2, 0], colour, "dt");
      walls.box([length + 0.04, 0.07, thick + 0.1], [0, high + 0.03, 0], cap ?? colour);
    };
    const pillar = (high: number, wide: number, colour: string, cap?: string, at = length / 2) => {
      walls.box([wide, high, wide], [at, high / 2, 0], colour, "d");
      if (cap) walls.box([wide + 0.12, 0.1, wide + 0.12], [at, high + 0.05, 0], cap);
    };
    if (style === "plain") {
      foot(1.95, own, "#8a4a30");
      pillar(2.1, 0.3, own);
    } else if (style === "bars") {
      foot(0.75, own, "#cfc8ba");
      pillar(1.85, 0.3, own);
      iron(0.78, 1.72, plot % 2 === 0 ? "#22242a" : "#3f4a44", 0.19);
    } else if (style === "pillars") {
      foot(0.55, white, "#cfcabd");
      for (const at of [0, length / 2]) pillar(1.6, 0.34, white, "#d8d3c6", at);
      iron(0.6, 1.4, "#1f2124", 0.15, 0.024, 0.09);
    } else if (style === "timber") {
      foot(0.3, "#77736b");
      pillar(1.95, 0.3, white, "#cfcabd");
      const tone = ["#6d4a33", "#7d583d", "#5c3e2c"][plot % 3]!;
      const count = Math.max(1, Math.round(length / 0.16));
      for (let k = 0; k < count; k++) bars.box([0.125, 1.45, 0.03], [((k + 0.5) / count - 0.5) * length, 1.05, 0], tone, "d");
      for (const y of [0.55, 1.55]) bars.box([length, 0.07, 0.05], [0, y, -0.04], "#4a3223");
    } else if (style === "boards") {
      const count = Math.max(1, Math.round(length / 0.17));
      for (let k = 0; k < count; k++) bars.box([0.1, 1.2 + (k % 2) * 0.05, 0.025], [((k + 0.5) / count - 0.5) * length, 0.7, 0], white, "d");
      for (const y of [0.35, 1.0]) bars.box([length, 0.07, 0.05], [0, y, -0.03], "#cfcabd");
      pillar(1.4, 0.16, "#cfcabd");
    } else if (style === "tall") {
      foot(2.35, white, "#a8a297");
      pillar(2.55, 0.36, white, "#a8a297");
      walls.box([length + 0.02, 0.4, 0.2], [0, 0.2, 0], "#7a766d", "dt");
      // A row of narrow slots under the coping.
      const count = Math.max(1, Math.round(length / 0.6));
      for (let k = 0; k < count; k++) bars.box([0.24, 0.3, 0.175], [((k + 0.5) / count - 0.5) * length, 1.95, 0], "#4b4943", "td");
    } else if (style === "green") {
      foot(0.4, "#8b877c", "#a8a297");
      pillar(1.95, 0.34, white, "#d8d3c6");
      iron(0.45, 1.8, plot % 2 ? "#2f5a45" : "#3d6b50", 0.14, 0.026);
    } else if (style === "slats") {
      foot(0.35, "#8d8a81");
      pillar(1.75, 0.3, white, "#b9b5a9");
      for (let k = 0; k < 5; k++) walls.box([length, 0.17, 0.07], [0, 0.6 + k * 0.25, 0], white);
    } else if (style === "stone") {
      foot(0.6, "#77726a", "#5f5b54", 0.24);
      pillar(1.85, 0.48, "#6f6a62", "#8b867c");
      iron(0.66, 1.62, "#1c1e20", 0.15, 0.024, 0.1);
    } else {
      // A wall that dips in arcs, with white iron in the hollows.
      pillar(1.75, 0.34, white, "#cbbf9c");
      const parts = 9;
      for (let k = 0; k < parts; k++) {
        const high = 1.4 - 0.65 * Math.sin((Math.PI * (k + 0.5)) / parts);
        walls.box([length / parts + 0.005, high, 0.18], [((k + 0.5) / parts - 0.5) * length, high / 2, 0], white, "d");
      }
      iron(0.7, 1.55, "#b9bcbb", 0.16, 0.02);
    }
  }
  return { walls: walls.build(), bars: bars.build() };
}


/** Everything that lights the street after dark. */
export function planLamplight({ buildings, lamps }: Town, promenade: readonly Point[]) {
  const pools = lamps.filter((p) => !(mainDistance(p.x, p.z) < 5 && onKayutangan(p, 5)) && !inTuguPark(p) && !onIjen(p, 7)).map(({ x, z }) => ({ x, z, radius: 13, colour: "#c08a50" }));
  // Tall lamps reach over the whole street.
  for (const p of promenade) pools.push(onIjen(p, 7) ? { x: p.x, z: p.z, radius: 19, colour: "#c88a4c" } : { x: p.x, z: p.z, radius: 13, colour: "#a8743c" });
  for (const b of buildings) {
    for (const wall of b.walls) {
      if (wall.hidden > 0) continue;
      const [x, z] = [(wall.ax + wall.bx) / 2, (wall.az + wall.bz) / 2];
      const [nx, nz] = [Math.sin(wall.facing), Math.cos(wall.facing)];
      const shops = unitsOf(b, wall);
      for (const { at, width, ground, sign } of shops) {
        if (ground === "folding" || ground === "rolling") continue;
        pools.push({ x: x + Math.cos(wall.facing) * at + nx * 1.6, z: z - Math.sin(wall.facing) * at + nz * 1.6, radius: 3 + width * 0.7, colour: lit(b) ? "#4a3a2c" : sign % 3 === 0 ? "#a07c58" : "#8c8a80" });
      }
      // The lamp beside the front door, on in most houses.
      if (shops.length === 0 && /home|house|villa/.test(b.style) && wall.role > 0 && wall.length > 3 && b.sign % 5 > 1) {
        pools.push({ x: x + nx * 1.4, z: z + nz * 1.4, radius: 6.5, colour: b.sign % 2 === 0 ? "#7d6244" : "#6c6c66" });
      }
    }
  }
  // Neon colours the pavement below it.
  for (const b of buildings) {
    const tube = lit(b) && tubeOf(b);
    if (!tube) continue;
    for (const wall of b.walls) {
      if (wall.role !== 2 || wall.hidden > 0 || wall.length < 3) continue;
      const steps = Math.max(1, Math.round(wall.length / 9));
      for (let k = 0; k < steps; k++) {
        const along = ((k + 0.5) / steps - 0.5) * wall.length;
        pools.push({
          x: (wall.ax + wall.bx) / 2 + Math.cos(wall.facing) * along + Math.sin(wall.facing) * 1.8,
          z: (wall.az + wall.bz) / 2 - Math.sin(wall.facing) * along + Math.cos(wall.facing) * 1.8,
          radius: 10,
          colour: tube,
        });
      }
    }
  }
  // The coffee shop: terrace, garden and parking yard.
  for (const [x, z, radius, colour] of [[-8, 2.5, 8, "#b08050"], [0, 2.5, 8, "#b08050"], [-4, -26, 12, "#a87848"], [15.5, -16, 9, "#8c9096"], [15.5, -4, 9, "#8c9096"]] as const) {
    pools.push({ x: KEDAI.x + x, z: KEDAI.z + z, radius, colour });
  }
  return pools;
}

// ---- Trees, lamps and cables ----

const LEAF_TONES = ["#5d7a2a", "#48661f", "#6d8a2c", "#566f30"];


/** Which trees stand along a street, how many of each in a hundred, and their size. docs/photo-notes.md says where each was seen. */
const PLANTED: [RegExp, [TreeKind, number, number][]][] = [
  // Old shade trees that close over the road.
  [/Semeru$|Tangkuban|Kertanegara|Suropati|Tugu/, [["mahogany", 48, 0.95], ["rain", 26, 0.82], ["tall", 8, 0.9], ["bare", 7, 0.9], ["round", 11, 0.95]]],
  [/Bromo$|Welirang|Batok|Arjuno$|Lawu|Taman Slamet|Sumbing|Merapi|Tenes/, [["mahogany", 32, 0.84], ["rain", 16, 0.8], ["round", 26, 0.92], ["bare", 13, 0.78], ["tall", 13, 0.72]]],
  [/Buring|Majapahit|Kahuripan|Gajah Mada/, [["rain", 38, 0.68], ["mahogany", 34, 0.78], ["round", 16, 0.95], ["tall", 12, 0.74]]],
  [/Dempo|Retawu|Wilis|Rinjani|Sindoro|Pahlawan/, [["pillar", 30, 0.95], ["mahogany", 26, 0.72], ["round", 22, 0.95], ["palm", 14, 0.82], ["pine", 8, 0.8]]],
  [/Kawi|Terusan Ijen/, [["mahogany", 44, 0.8], ["rain", 14, 0.7], ["palm", 16, 0.72], ["round", 26, 0.88]]],
  [/Slamet Riyadi|Suprapto|Pattimura/, [["mahogany", 38, 0.7], ["round", 32, 0.88], ["rain", 14, 0.64], ["bare", 8, 0.72], ["street", 8, 0.8]]],
];
function choose(near: string, roll: number): [TreeKind, number] | undefined {
  const mix = near && PLANTED.find(([street]) => street.test(near))?.[1];
  if (!mix) return undefined;
  let left = roll * mix.reduce((sum, [, share]) => sum + share, 0);
  for (const [kind, share, size] of mix) if ((left -= share) < 0) return [kind, size];
  return undefined;
}

export function planStreet({ trees: allTrees, shrubs, lamps: allLamps, blocked }: Town) {
  // Kayutangan has lamps and trees of its own.
  const kayutangan = planKayutangan(blocked);
  const gardens = planGardens(blocked);
  const elsewhere = (p: Point) => !(mainDistance(p.x, p.z) < 5 && onKayutangan(p, 5)) && !inTuguPark(p) && !onIjen(p, 7);
  const trees = allTrees.filter((p) => elsewhere(p) && !inForecourt(p) && !nearGajah(p) && ![...RIYADI_TREES, ...PHOTO_TREES].some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 6));
  const lamps = allLamps.filter(elsewhere);
  const random = createRandom(99);
  const grown = Object.fromEntries(TREE_KINDS.map((kind) => [kind, []])) as unknown as Record<TreeKind, Copy[]>;
  const plant = (kind: TreeKind, x: number, z: number, size: number) =>
    grown[kind].push({
      matrix: new THREE.Matrix4().makeRotationY(random() * Math.PI * 2).scale(new THREE.Vector3(size, size * (0.92 + random() * 0.18), size)).setPosition(x, CURB_HEIGHT, z),
      // Slight differences in age and thirst.
      colour: kind === "blossom" ? "#a08a30" : new THREE.Color().setHSL(0.2 + random() * 0.06, 0.38, 0.27 + random() * 0.12),
    });
  const wires: number[] = [];
  const poles = new Solids();
  const polePosts: Point[] = [];
  let turn = 0;
  for (const { x, z } of trees) {
    // Royal palms are what Jalan Ijen is known for; here the other main streets have some too.
    const near = mainDistance(x, z) < 6 ? nearestRoad({ x, z }, 0).road.name : "";
    const own = onRing({ x, z }) ? undefined : choose(near, random());
    if (own) plant(own[0], x, z, own[1] * (0.88 + random() * 0.26));
    else if (/Besar Ijen/.test(near) || (/Sudirman|Basuki|Salim|Merdeka/.test(near) && ++turn % 5 < 3)) {
      // The avenue's own palms are older, and taller.
      plant("palm", x, z, /Ijen/.test(near) ? 0.9 + random() * 0.2 : 0.62 + random() * 0.16);
    } else if (onRing({ x, z })) plant("rain", x, z, 0.8 + random() * 0.16);
    else {
      // Gardens leave room for tall crowns, shops wall to wall do not.
      const { quarter } = streetOf(near);
      const roomy = near !== "" && (quarter === "garden" || quarter === "trade");
      const pick = random();
      if (roomy && pick < 0.2) plant("mahogany", x, z, 0.6 + random() * 0.16);
      else if (roomy && pick < 0.3) plant("tall", x, z, 0.56 + random() * 0.2);
      else if (roomy && pick < 0.42) plant("slim", x, z, 0.62 + random() * 0.24);
      else if (pick < 0.6) plant("street", x, z, (roomy ? 0.78 : 0.62) + random() * 0.26);
      else if (pick < 0.8) plant("round", x, z, 0.66 + random() * 0.26);
      else plant("young", x, z, 0.76 + random() * 0.34);
    }
  }
  for (const { x, z, kind, size } of [...KAHURIPAN_TREES, ...HALL_TREES]) plant(kind, x, z, size * (kind === "rain" ? 0.86 : 1));
  for (const { x, z, kind, size } of [...GAJAH_TREES, ...RIYADI_TREES, ...PHOTO_TREES]) plant(kind, x, z, size);
  for (const { x, z } of kayutangan.trees) {
    // The photographs show grown trees between young tabebuyas, some in yellow blossom.
    if (random() < 0.3) plant("street", x, z, 0.6 + random() * 0.14);
    else plant(random() < 0.28 ? "blossom" : "young", x, z, 0.72 + random() * 0.26);
  }
  for (const { x, z, size } of gardens.palms) plant("palm", x, z, size);
  // Low concrete edges with dark soil inside.
  const beds = new Solids();
  for (const { from, to } of kayutangan.beds) {
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    beds.at({ x: (from.x + to.x) / 2, y: CURB_HEIGHT, z: (from.z + to.z) / 2, facing: Math.atan2(to.x - from.x, to.z - from.z) });
    beds.box([0.68, 0.1, length + 0.02], [0, 0.05, 0], "#2a1c12", "dfb");
    for (const side of [-1, 1]) beds.box([0.09, 0.17, length + 0.02], [side * 0.38, 0.085, 0], "#9b968b", "d");
  }
  // Bushes between the houses grow like those in the gardens.
  for (const { x, z } of shrubs) {
    if (inTuguPark({ x, z }) || inForecourt({ x, z }) || nearGajah({ x, z }, 15)) continue;
    (gardens.things.shrub ??= []).push({ x, z, facing: random() * 6, size: 0.7 + random() * 0.6, tint: LEAF_TONES[Math.floor(random() * LEAF_TONES.length)] });
  }
  // The coffee shop's garden.
  for (const [x, z] of [[-11.2, -30.6], [-1.8, -31.2], [2.7, -24.8], [-11.4, -21.6]] as const) plant("street", KEDAI.x + x, KEDAI.z + z, 0.7 + random() * 0.2);

  // Concrete poles with cables on one side of the main streets.
  for (const { kind, name, width, path } of ROADS) {
    if (kind !== 0 || path.length < 60 || /Tugu|Ijen/.test(name)) continue;
    let last: Point | null = null;
    for (let mark = 14; mark < path.length - 8; mark += 27) {
      let d = mark;
      const own = kayutangan.posts;
      const taken = (at: Point & { heading: number }) => {
        const left = forward(at.heading + Math.PI / 2);
        return own.some((q) => Math.hypot(q.x - at.x - left.x * (width / 2 + 0.55), q.z - at.z - left.z * (width / 2 + 0.55)) < q.radius + 0.7);
      };
      for (let k = 0; k < 6 && taken(path.at(d)); k++) d += 0.8;
      const at = path.at(d);
      const left = forward(at.heading + Math.PI / 2);
      const out = width / 2 + 0.55;
      const p = { x: at.x + left.x * out, z: at.z + left.z * out };
      if (Math.abs(mainDistance(p.x, p.z) - 0.55) > 0.3 || blocked(p.x, p.z, 0.3)) {
        last = null;
        continue;
      }
      // The wires go on, but nobody has to drive round a pole.
      if (atEntrance(p)) continue;
      poles.at({ ...p, y: CURB_HEIGHT, facing: at.heading });
      // Cast concrete, thicker at the foot, with steel straps.
      for (const [size, from, to] of [[0.38, 0, 2.6], [0.34, 2.6, 5.4], [0.3, 5.4, 8.6]] as const) poles.box([size, to - from, size], [0, (from + to) / 2, 0], "#a39c8f");
      for (const y of [0.42, 1.75, 1.9]) poles.box([0.42, 0.05, 0.42], [0, y, 0], y === 1.75 ? "#b3672c" : "#8b8880");
      poles.box([1.9, 0.11, 0.11], [0, 8.1, 0.16], "#5a4c3c").box([1.5, 0.1, 0.1], [0, 7.35, 0.16], "#5a4c3c");
      for (const side of [-0.85, -0.45, 0.45, 0.85]) poles.box([0.07, 0.14, 0.07], [side, 8.22, 0.16], "#6b7a72");
      // Every few poles carries a transformer or a meter box.
      const turn = Math.round(mark / 27);
      if (turn % 5 === 2) poles.drum(0.27, 0.95, [0.42, 6.2, 0], "#7c8580", 12).box([0.3, 0.08, 0.08], [0.2, 6.9, 0], "#4b4238");
      if (turn % 3 === 1) poles.box([0.3, 0.55, 0.2], [0, 1.35, -0.29], "#8e938d");
      if (turn % 4 === 0 && elsewhere(p)) {
        // A bin beside it.
        const b = path.at(d + 2.2);
        const spot = { x: b.x + left.x * (out + 0.1), z: b.z + left.z * (out + 0.1) };
        if (!blocked(spot.x, spot.z, 0.3)) {
          poles.at({ ...spot, y: CURB_HEIGHT, facing: b.heading }).drum(0.27, 0.82, [0, 0.03, 0], "#1d4a30", 14).drum(0.3, 0.07, [0, 0.85, 0], "#15351f", 14);
          polePosts.push(spot);
        }
      }
      polePosts.push(p);
      if (last) {
        for (const [side, y] of [[-0.85, 8.3], [-0.45, 8.3], [0.45, 8.3], [0.85, 8.3], [-0.6, 7.42], [0.5, 7.42], [0.12, 6.3], [-0.1, 5.9]] as const) {
          const from = last;
          const spot = (t: number) => [
            from.x + (p.x - from.x) * t + left.x * side,
            CURB_HEIGHT + y - Math.sin(t * Math.PI) * (0.4 + (8.3 - y) * 0.2),
            from.z + (p.z - from.z) * t + left.z * side,
          ];
          for (let s = 0; s < 6; s++) wires.push(...spot(s / 6), ...spot((s + 1) / 6));
        }
      }
      last = p;
    }
  }
  // Yellow boards warn drivers of people crossing.
  for (const { x, z, heading, width } of CROSSINGS) {
    for (const side of [-1, 1]) {
      const right = forward(heading - Math.PI / 2);
      const ahead = forward(heading);
      const p = { x: x + right.x * side * (width / 2 + 0.6) - ahead.x * side * 2.6, z: z + right.z * side * (width / 2 + 0.6) - ahead.z * side * 2.6 };
      if (blocked(p.x, p.z, 0.3) || Math.abs(mainDistance(p.x, p.z) - 0.6) > 0.4) continue;
      poles.at({ ...p, y: CURB_HEIGHT, facing: heading + (side > 0 ? 0 : Math.PI) }).drum(0.035, 2.75, [0, 0, 0], "#8f938f", 8);
      for (const [r, depth, colour] of [[0.47, 0.045, "#16140f"], [0.44, 0.052, "#e3a51c"]] as const) {
        poles.face([[0, 2.45 - r, depth], [r, 2.45, depth], [0, 2.45 + r, depth], [-r, 2.45, depth]], colour);
      }
      poles.face([[0, 1.98, 0.03], [-0.47, 2.45, 0.03], [0, 2.92, 0.03], [0.47, 2.45, 0.03]], "#77797a");
      // Someone walking.
      const ink = "#16140f";
      poles.box([0.075, 0.075, 0.01], [0.01, 2.66, 0.055], ink).box([0.085, 0.2, 0.01], [0, 2.5, 0.055], ink);
      poles.face([[-0.04, 2.42, 0.06], [-0.14, 2.24, 0.06], [-0.09, 2.23, 0.06], [0.01, 2.41, 0.06]], ink);
      poles.face([[0.0, 2.42, 0.06], [0.07, 2.23, 0.06], [0.12, 2.24, 0.06], [0.045, 2.42, 0.06]], ink);
      polePosts.push(p);
    }
  }
  const wireGeometry = new THREE.BufferGeometry();
  wireGeometry.setAttribute("position", new THREE.Float32BufferAttribute(wires, 3));

  return {
    trees: Object.fromEntries(TREE_KINDS.map((kind) => [kind, sortCopies(grown[kind])])) as Record<TreeKind, Copies>,
    palmSpots: grown.palm.map(({ matrix }) => ({ x: matrix.elements[12]!, z: matrix.elements[14]! })),
    gardens,
    paths: layFlat(gardens.paths, 0.02),
    soil: layFlat(gardens.soil, 0.03),
    paint: layFlat(gardens.paint, 0.008 - CURB_HEIGHT),
    lamps: sortCopies(lamps.map(({ x, z, heading }) => ({ matrix: new THREE.Matrix4().makeRotationY(heading).setPosition(x, CURB_HEIGHT, z).multiply(LAMP_SCALE) }))),
    poles: poles.build(),
    kayutangan,
    beds: beds.build(),
    wireGeometry,
    posts: [
      ...TREE_KINDS.flatMap((kind) => grown[kind].map(({ matrix: { elements } }) => ({ x: elements[12]!, z: elements[14]!, radius: TREES[kind].trunk * Math.hypot(elements[0]!, elements[2]!) }))),
      ...lamps.map(({ x, z }) => ({ x, z, radius: 0.18 })),
      ...polePosts.map(({ x, z }) => ({ x, z, radius: 0.24 })),
      ...parkPosts(),
      ...kayutangan.posts,
      ...gardens.posts,
    ],
  };
}
/** The city hall's yard, kept free of the trees that grow anywhere. */
function inForecourt({ x, z }: Point) {
  const { x: cx, z: cz, facing } = LANDMARKS.cityHall;
  const [dx, dz] = [x - cx, z - cz];
  const [across, out] = [dx * Math.cos(facing) - dz * Math.sin(facing), dx * Math.sin(facing) + dz * Math.cos(facing)];
  return Math.abs(across) < 36 && out > 14 && out < 44;
}
/** Thin pieces laid on the ground. */
function layFlat(patches: readonly Patch[], height: number) {
  const solids = new Solids();
  for (const { points, colour } of patches) {
    const [first] = points;
    const loop = areaOf(points) > 0 ? [...points].reverse() : points;
    solids.at({ x: first!.x, y: CURB_HEIGHT, z: first!.z, facing: 0 }).face(loop.map((p) => [p.x - first!.x, height, p.z - first!.z] as const), colour);
  }
  return solids.build();
}
const LAMP_SCALE = new THREE.Matrix4().makeScale(1.35, 1.35, 1.35);

// ---- People ----

/** Stretches of pavement along the main streets where nothing stands in the way. */
export function planWalks({ blocked }: Pick<Town, "blocked">): Point[][] {
  const walks: Point[][] = [];
  for (const kerb of KERBS) {
    const line = createPath(kerb, true);
    let points: Point[] = [];
    const finish = () => {
      if (points.length > 7) walks.push(points);
      points = [];
    };
    for (let d = 0; d < line.length; d += 3) {
      const at = line.at(d);
      const out = awayFromRoad(at.x, at.z);
      const aside = onKayutangan(at, 1) ? WALKWAY : 2.3;
      const p = { x: at.x + out.x * aside, z: at.z + out.z * aside };
      if (Math.abs(mainDistance(p.x, p.z) - aside) < 0.5 && !blocked(p.x, p.z, 0.75)) points.push(p);
      else finish();
    }
    finish();
  }
  return walks;
}
