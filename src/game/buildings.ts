// Decides what every building looks like: which facade piece goes where, paint,
// canopies, roofs and signs. Pure planning; facades.ts and City.tsx draw it.
//
// Rows of shops are cut into units a few metres wide, because that is how they are
// owned and painted. Styles follow the street, see streets.ts.
import {
  BAY,
  type Building,
  contains,
  createRandom,
  CURB_HEIGHT,
  FLOOR_HEIGHT,
  mainDistance,
  nearestOn,
  nearestRoad,
  type Point,
  roadDistance,
  type Wall,
} from "./layout.ts";
import { sculptModern, type Sculptors, sculptShop, tiledShop } from "./massing.ts";
import { Solids } from "./solids.ts";
import type { SignKind } from "./textures.ts";
import { type Quarter, type Street, streetOf } from "./streets.ts";

export const PIECE_NAMES = [
  "blank", "folding", "rolling", "ajar", "store", "front", "grid", "nako", "pair", "krepyak", "shut", "strip",
  "roster", "panel", "terrace", "arch", "casement", "tall", "curtain", "ribbon", "slot", "balcony", "fins", "lobby",
  "loggia", "glassbay", "slit", "eyebrow", "loft",
] as const;
export type PieceName = (typeof PIECE_NAMES)[number];
export const TRIM_NAMES = ["slab", "coping", "post"] as const;
export type TrimName = (typeof TRIM_NAMES)[number];
export const ALL_PIECES: readonly (PieceName | TrimName)[] = [...PIECE_NAMES, ...TRIM_NAMES];
export const CODE = new Map(ALL_PIECES.map((name, i) => [name, i]));

/** Deepest point of a window behind the wall surface. */
export const RECESS = 0.27;

// ---- Paint ----

/** Old rows are mostly whitewash gone grey, with cream, pale green and a loud one now and then. */
const ROW = ["#e9e8e2", "#e4dfd0", "#efede6", "#d8d8d2", "#e6dcc0", "#ecebe6", "#cdd6c4", "#dfd2b4", "#e9e8e2", "#c5d3d8", "#e3c7a6", "#dcdad2", "#d9a98c", "#7fa86b", "#e2dcc9", "#b9564a"];
const FRESH = ["#f3f2ee", "#eeece6", "#f5f4f1", "#ebe7de", "#f1f0ec", "#e3e4e2", "#f4efe4", "#f2f1ed", "#e9ddd0", "#dfe7e4", "#f3f2ee", "#8f9294"];
/** One wall or tower of a white building may be brick, coral, mint or slate. */
const ACCENT = ["#9a5a43", "#d98d76", "#8fb9ae", "#4a5258", "#c9a26a", "#7f97a8", "#a9614a"];
const SLIM = ["#2c2f33", "#33373b", "#a4a8ab", "#2c2f33", "#4a5a5e", "#d9dad7"];
/** Village houses are painted more boldly than anything on the main streets. */
const HOMES = ["#eae6da", "#a9cbbf", "#e6d3a2", "#f0ede4", "#b4c8d8", "#dfb09c", "#cfd8b2", "#e6dcc6", "#9fbab2", "#dad6cc", "#ecd3ae", "#e9e8e2", "#c9a5a0"];
const VILLA = ["#efede6", "#ecebe5", "#e8e2d2", "#f1f0eb", "#dfe2dc"];
/** Schools, offices, mosques and churches are white or close to it. */
const PUBLIC = ["#efede4", "#e9e4d4", "#e2e5dd", "#ede6cf", "#dde4e4"];
const DOORS = ["#2f6e57", "#1f6aa5", "#7a3a2b", "#8b9092", "#c4c1b6", "#3e6f63", "#6d5847", "#5b7f94", "#a9a79e", "#944634", "#d3d0c6", "#4c5a52"];
/** Bare aluminium first: it is by far the most common. */
const FRAMES = ["#a4a8ab", "#dedfdc", "#6b4a35", "#a4a8ab", "#3a3d40", "#b7babc", "#4a7462", "#8d6a4c"];
const SHUTTERS = ["#3f6b52", "#dcdad0", "#6b4630", "#55776a", "#43586b"];
const CLADDING = ["#c23a2b", "#1f5fa0", "#8c9296", "#e0a92e", "#2f7f5a", "#d7d8d6", "#3b3f44", "#c9632b", "#b8bcbe"];
const TILES = ["#8d4a35", "#9c563d", "#7b4433", "#6d4c40", "#94634b", "#5e5651", "#a05f44"];
/** Domed awnings on Kayutangan, piped in gold. */
const DOMES = ["#17181a", "#17181a", "#0f4a35", "#17181a", "#5a1f22"];
const FABRIC = ["#2c5d8a", "#8f2f2a", "#2f6b4c", "#c08a2c", "#5b6470"];

const pick = <T,>(list: readonly T[], n: number): T => list[Math.floor(n) % list.length]!;
const isModern = ({ style }: Building) => style === "modern" || style === "tower";

// ---- The street a building stands on ----

const NONE = streetOf("Gang");
const streets = new Map<Building, Street>();
export function streetBeside(b: Building): Street {
  let street = streets.get(b);
  if (!street) {
    const front = b.walls.filter((w) => w.role === 2).sort((p, q) => q.length - p.length)[0];
    street = front ? streetOf(nearestRoad({ x: (front.ax + front.bx) / 2, z: (front.az + front.bz) / 2 }, 0).road.name) : NONE;
    streets.set(b, street);
  }
  return street;
}

// ---- Units: one shop, one owner, one bucket of paint ----

type Crown = "plain" | "step" | "eave" | "screen";
export interface Unit {
  /** Middle and width along the wall, in metres. */
  at: number;
  width: number;
  bays: number;
  first: number;
  wall: string;
  door: string;
  frame: string;
  ground: PieceName;
  upper: PieceName;
  crown: Crown;
  /** Height of the parapet above the roof. */
  rise: number;
  /** Metres the concrete canopy reaches over the pavement; 0 for none. */
  canopy: number;
  sign: number;
}

type Weights = Partial<Record<PieceName, number>>;
const UPPER: Record<Quarter, Weights> = {
  row: { grid: 5, strip: 1.6, nako: 1.8, pair: 1.6, krepyak: 1.1, shut: 1.2, panel: 1.6, roster: 0.7, terrace: 0.8, ribbon: 0.6 },
  trade: { grid: 4, ribbon: 1.6, panel: 2.4, nako: 1, pair: 1, strip: 0.8, terrace: 0.8, slot: 0.8 },
  garden: { grid: 2, pair: 2, krepyak: 1.5, strip: 1, ribbon: 1 },
  kampung: { grid: 2, nako: 2, pair: 2, terrace: 1 },
};
const GROUND: Record<"old" | "new", Weights> = {
  old: { folding: 4, ajar: 3.4, rolling: 2.4, store: 1.6 },
  new: { store: 3.5, rolling: 3, ajar: 1.6 },
};
function draw(weights: Weights, roll: number): PieceName {
  const list = Object.entries(weights) as [PieceName, number][];
  let left = roll * list.reduce((sum, [, weight]) => sum + weight, 0);
  return (list.find(([, weight]) => (left -= weight) < 0) ?? list[0]!)[0];
}

const units = new Map<Wall, Unit[]>();
/** Cuts a street front into shops. Other walls, and buildings that are no shops, give none. */
export function unitsOf(b: Building, wall: Wall): Unit[] {
  const known = units.get(wall);
  if (known) return known;
  const list: Unit[] = [];
  units.set(wall, list);
  // One owner in three of the newer blocks builds one large front instead.
  const row = b.style === "shop" || (b.style === "modern" && b.sign % 3 !== 0);
  if (!row || wall.role !== 2 || wall.hidden > 0 || wall.length < 2.2) return list;
  const random = createRandom(b.sign * 1009 + b.colour + b.walls.indexOf(wall) * 77);
  const { quarter, heritage } = streetBeside(b);
  const bays = Math.max(1, Math.round(wall.length / BAY));
  const size = wall.length / bays;
  const fresh = b.style === "modern";
  // A developer builds a row in one go; elsewhere every front went its own way.
  const alike = fresh || random() < 0.25;
  const look = () => ({
    wall: pick(fresh ? FRESH : ROW, random() * 97),
    frame: pick(FRAMES, random() * 97),
    upper: draw(fresh ? { grid: 3, ribbon: 3, panel: 2, slot: 1.5, fins: 1, curtain: 1 } : UPPER[quarter], random()),
    crown: (["plain", "plain", "step", "eave", fresh ? "screen" : "plain"] as const)[Math.floor(random() * 5)]!,
    rise: 0.6 + random() * 0.9,
    canopy: random() < (heritage ? 0.45 : quarter === "row" ? 0.86 : 0.55) ? 0.9 + random() * 0.5 : 0,
  });
  const shared = look();
  for (let first = 0; first < bays; ) {
    const count = Math.min(bays - first, random() < 0.38 ? 1 : 2);
    list.push({
      at: (first + count / 2) * size - wall.length / 2,
      width: count * size,
      bays: count,
      first,
      ...(alike ? shared : look()),
      door: pick(DOORS, random() * 97),
      ground: draw(GROUND[fresh ? "new" : "old"], random()),
      sign: random() < 0.72 ? Math.floor(random() * 997) : -1,
    });
    first += count;
  }
  return list;
}

// ---- Plan: which piece goes where ----

/** Every piece in town, as plain columns of numbers: there are hundreds of thousands. */
export class FacadePlan {
  readonly piece: number[] = [];
  readonly x: number[] = [];
  readonly y: number[] = [];
  readonly z: number[] = [];
  readonly facing: number[] = [];
  /** Pieces are stretched a little, so a whole number fits every wall. */
  readonly stretch: number[] = [];
  readonly tint: string[] = [];
  /** Colour of doors and window frames. */
  readonly paint: string[] = [];
  /** 0 is dark, 1 has the lights on. */
  readonly lit: number[] = [];

  add(piece: PieceName | TrimName, x: number, y: number, z: number, facing: number, stretch: number, tint: string, paint: string, lit = 0) {
    this.piece.push(CODE.get(piece)!);
    this.x.push(x);
    this.y.push(y);
    this.z.push(z);
    this.facing.push(facing);
    this.stretch.push(stretch);
    this.tint.push(tint);
    this.paint.push(paint);
    this.lit.push(lit);
  }
}

/** Upper floors of a new building: which piece sits at this bay and floor. */
const DESIGNS: ((bay: number, floor: number, last: number) => PieceName)[] = [
  // Hotels: balconies from end to end between two quiet strips.
  (bay, _floor, last) => (last > 1 && (bay === 0 || bay === last) ? "slit" : "loggia"),
  // A glass corner beside a white wall.
  (bay, _floor, last) => (bay * 5 <= last * 2 ? "glassbay" : (last - bay) % 2 === 0 ? "slit" : "loft"),
  () => "eyebrow",
  () => "loft",
  (bay, _floor, last) => (bay * 2 === last || bay * 2 === last + 1 ? "slit" : "eyebrow"),
  () => "ribbon",
  (bay, floor) => ((bay + floor) % 2 === 0 ? "loggia" : "loft"),
  (bay, _floor, last) => (bay === last ? "glassbay" : "loggia"),
  () => "curtain",
];
const designOf = (b: Building) => b.colour % (b.style === "tower" ? 2 : DESIGNS.length);
/** Flat-roofed homes are the newer ones. */
const FLAT_WINDOWS: PieceName[] = ["loft", "slit", "grid", "eyebrow", "strip"];
const HOME_WINDOWS: PieceName[] = ["casement", "nako", "casement", "tall", "pair"];
const HOUSE_WINDOWS: PieceName[] = ["pair", "nako", "krepyak", "grid", "shut"];
const VILLA_WINDOWS: PieceName[] = ["krepyak", "shut", "krepyak", "pair"];
const SIDE_WINDOWS: PieceName[] = ["pair", "nako", "strip", "grid", "pair", "shut"];
const HALL_WINDOWS: PieceName[] = ["casement", "nako", "pair", "shut"];

/** The colour of a building's sides, and of all of it when it has no shops. */
function tintOf(b: Building): string {
  if (b.style === "shop") return pick(ROW, (b.colour % 4) + 0.5);
  const list = isModern(b) ? FRESH : b.style === "home" ? HOMES : b.style === "villa" ? VILLA : b.style === "house" ? ROW : PUBLIC;
  return pick(list, b.colour);
}
const paintOf = (b: Building) => isModern(b) ? pick(SLIM, b.sign) : pick(b.style === "villa" ? SHUTTERS : b.style === "home" || b.style === "house" ? [...SHUTTERS, ...FRAMES] : FRAMES, b.sign);

/** Whether anyone could stand back and look at this wall: nothing is built close to it. */
export function createOpenness(buildings: readonly Building[]) {
  const SIDE = 24;
  const squares = new Map<string, Building[]>();
  for (const b of buildings) {
    const [xs, zs] = [b.points.map((p) => p.x), b.points.map((p) => p.z)];
    for (let i = Math.floor(Math.min(...xs) / SIDE); i <= Math.floor(Math.max(...xs) / SIDE); i++) {
      for (let j = Math.floor(Math.min(...zs) / SIDE); j <= Math.floor(Math.max(...zs) / SIDE); j++) {
        const list = squares.get(`${i},${j}`);
        if (list) list.push(b);
        else squares.set(`${i},${j}`, [b]);
      }
    }
  }
  const built = (x: number, z: number) => squares.get(`${Math.floor(x / SIDE)},${Math.floor(z / SIDE)}`)?.some((b) => contains(b.points, x, z)) ?? false;
  return ({ ax, az, bx, bz, facing }: Wall) => {
    const [x, z] = [(ax + bx) / 2, (az + bz) / 2];
    return [1.5, 4, 7].every((out) => !built(x + Math.sin(facing) * out, z + Math.cos(facing) * out));
  };
}

function pieceFor(b: Building, { role: beside }: Wall, open: boolean, bay: number, bays: number, floor: number): PieceName {
  // A wall away from the street but in plain view gets windows as well.
  const role = beside === 0 && open ? 1 : beside;
  const last = bays - 1;
  const middle = Math.floor(bays / 2);
  switch (b.style) {
    case "home":
      if (beside > 0 && floor === 0 && bay === (b.sign % 2 === 0 ? 0 : last)) return "front";
      return role === 0 && (bay + floor + b.sign) % 3 !== 0 ? "blank" : pick(b.roofs.length === 0 ? FLAT_WINDOWS : HOME_WINDOWS, b.colour);
    case "modern":
    case "tower": {
      const piece = DESIGNS[designOf(b)]!(bay, floor, last);
      if (floor === 0 && role === 2) return bay === b.sign % bays ? "lobby" : "store";
      if (role === 2) return piece;
      if (b.style === "tower") return floor === 0 ? "ribbon" : piece === "loggia" && bay % 2 === 1 ? "slit" : piece;
      // Balconies need air; the sides have strips of windows instead.
      if (role === 1) return piece === "loggia" ? "loft" : piece;
      return bays > 1 && (bay + b.sign) % 3 === 0 ? "slit" : "blank";
    }
    case "hall":
      if (beside > 0 && floor === 0 && bay === middle) return "lobby";
      return role === 0 && bay % 2 === 1 ? "blank" : pick(HALL_WINDOWS, b.colour);
    case "mosque":
    case "church":
      return beside > 0 && floor === 0 && bay === middle ? "lobby" : bay % 2 === 0 ? "arch" : "blank";
    case "shop":
      // Walls between neighbours have no windows, only a vent here and there.
      if (floor > 0 && (bay * 3 + floor + b.sign) % 7 === 0) return "roster";
      return role === 1 && (floor > 0 ? (bay + b.sign) % 3 > 0 : (bay + b.sign) % 4 === 1) ? pick(SIDE_WINDOWS, b.sign + b.colour) : "blank";
    default: {
      const windows = b.style === "villa" ? VILLA_WINDOWS : HOUSE_WINDOWS;
      if (beside > 0 && floor === 0 && bay === middle) return "front";
      return role === 0 && (bay + b.sign) % 2 === 0 ? "blank" : pick(windows, b.colour);
    }
  }
}

export function planFacades(buildings: Building[]): FacadePlan {
  const random = createRandom(31);
  const plan = new FacadePlan();
  const openness = createOpenness(buildings);
  for (const b of buildings) {
    if (b.style === "canopy" || b.style === "stadium") continue;
    const tint = tintOf(b);
    const paint = paintOf(b);
    for (const wall of b.walls) {
      if (wall.hidden >= b.floors || wall.length < 0.7) continue;
      const bays = Math.max(1, Math.round(wall.length / BAY));
      const stretch = wall.length / (bays * BAY);
      const { facing } = wall;
      const [ux, uz] = [Math.cos(facing), -Math.sin(facing)];
      const [mx, mz] = [(wall.ax + wall.bx) / 2, (wall.az + wall.bz) / 2];
      const shops = unitsOf(b, wall);
      const open = openness(wall);
      for (let bay = 0; bay < bays; bay++) {
        const along = (bay - (bays - 1) / 2) * BAY * stretch;
        const [x, z] = [mx + ux * along, mz + uz * along];
        const put = (piece: PieceName | TrimName, up: number, colour: string, second = paint, lit = 0) =>
          plan.add(piece, x, CURB_HEIGHT + up, z, facing, stretch, colour, second, lit);
        const unit = shops.find(({ first, bays: count }) => bay >= first && bay < first + count);
        for (let floor = wall.hidden; floor < b.floors; floor++) {
          const lit = random() < 0.34 ? 0.35 + random() * 0.65 : 0;
          const up = floor * FLOOR_HEIGHT;
          if (unit && (floor === 0 || !isModern(b))) {
            const { ground, upper } = unit;
            const cladding = upper === "panel" ? pick(CLADDING, unit.door.charCodeAt(3) + unit.first) : unit.frame;
            put(floor === 0 ? ground : upper, up, unit.wall, floor === 0 ? (ground === "store" ? unit.frame : unit.door) : cladding, floor === 0 && ground !== "folding" ? 1 : lit);
            continue;
          }
          // Slivers of wall have no room for a window.
          const piece = stretch < 0.62 ? "blank" : pieceFor(b, wall, open, bay, bays, floor);
          put(piece, up, tint, piece === "panel" ? pick(CLADDING, b.sign) : paint, piece === "store" ? 1 : lit);
          if (isModern(b) && floor > 0 && wall.role > 0) put("slab", up, tint);
        }
        if (isModern(b)) put("coping", b.floors * FLOOR_HEIGHT, tint);
      }
      if (!isModern(b) || wall.role < 2 || wall.length < 3) continue;
      for (const end of [-1, 1]) {
        const along = (end * (wall.length - 0.24)) / 2;
        for (let floor = wall.hidden; floor < b.floors; floor++) {
          plan.add("post", mx + ux * along, CURB_HEIGHT + floor * FLOOR_HEIGHT, mz + uz * along, facing, 1, tint, paint);
        }
      }
    }
  }
  return plan;
}

// ---- Bulk ----

/** Moves every wall inwards by its own amount and joins them up again. */
function inset(points: readonly Point[], amounts: readonly number[]): Point[] {
  return points.map((p, i) => {
    const before = points[(i - 1 + points.length) % points.length]!;
    const after = points[(i + 1) % points.length]!;
    const line = (a: Point, b: Point, by: number) => {
      const size = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      // The inside is on the right when walking along.
      const [nx, nz] = [-(b.z - a.z) / size, (b.x - a.x) / size];
      return { nx, nz, d: nx * p.x + nz * p.z + by };
    };
    const u = line(before, p, amounts[(i - 1 + points.length) % points.length]!);
    const v = line(p, after, amounts[i]!);
    const cross = u.nx * v.nz - u.nz * v.nx;
    if (Math.abs(cross) < 0.25) {
      const by = Math.max(amounts[i]!, amounts[(i - 1 + points.length) % points.length]!);
      return { x: p.x + v.nx * by, z: p.z + v.nz * by };
    }
    return { x: (u.d * v.nz - v.d * u.nz) / cross, z: (v.d * u.nx - u.d * v.nx) / cross };
  });
}

/** Colours of roofs, tanks and other things on top, by building. */
const TANKS = ["#c9692b", "#2f6a9a", "#c9692b", "#9da1a3"];

/** Everything solid about the buildings: bodies, roofs, porches, tanks, cooling units. */
export function planBodies(buildings: Building[]) {
  const random = createRandom(7);
  const walls = new Solids();
  const roofs = new Solids();
  const tools: Sculptors = { bulk: walls, detail: new Solids() };
  // Things too small to be missed from a few streets away.
  const trim = new Solids();
  for (const b of buildings) {
    const h = b.floors * FLOOR_HEIGHT;
    const tint = tintOf(b);
    const tile = pick(TILES, b.colour);
    walls.at({ x: b.x, y: CURB_HEIGHT, z: b.z, facing: 0 });
    // Coordinates below are relative to the building's middle.
    const outline = b.points.map((p) => ({ x: p.x - b.x, z: p.z - b.z }));
    if (b.style === "canopy") {
      walls.prism(outline, 4.2, 4.55, "#8f3a2a", "#8a4a30");
      for (const p of inset(outline, outline.map(() => 0.6))) walls.drum(0.14, 4.2, [p.x, 0, p.z], "#d9d4c8", 8);
      continue;
    }
    if (b.style === "stadium") {
      stands(walls, outline, h);
      continue;
    }
    const body = inset(outline, b.walls.map(({ hidden }) => (hidden >= b.floors ? 0 : RECESS + 0.02)));
    walls.prism(body, 0, h, tint);
    if (b.roofs.length > 0) {
      const shop = b.style === "shop" && !tiledShop(b);
      const over = tiledShop(b) ? 0.7 : shop ? 0.05 : b.style === "villa" ? 1 : b.style === "hall" || b.style === "house" ? 0.75 : 0.5;
      const gable = b.style === "home" && b.roofs.length === 1 && b.sign % 5 > 2 ? "#e2ddd0" : undefined;
      if (shop) walls.prism(outline, h - 0.02, h + 0.3, tint, "#8f8c84");
      b.roofs.forEach(({ x, z, width, depth, facing }, i) => {
        // Shops hide theirs behind the parapet.
        const [w, d] = shop ? [Math.max(1, width - 0.7), Math.max(1, depth - 0.7)] : [width + over * 2, depth + over * 2];
        // The villas of the 1920s have remarkably steep roofs.
        const steep = b.style === "mosque" || b.style === "villa" ? 0.46 : b.style === "house" ? 0.36 : 0.29;
        const rise = Math.min(b.style === "villa" ? 5.6 : shop ? 2.3 : 4.4, Math.min(w, d) * steep);
        // Hairline differences in height keep overlapping wings from flickering.
        const frame = { x, y: CURB_HEIGHT + (b.sign % 7) * 0.02 + i * 0.012, z, facing };
        roofs.at(frame).roof(w, d, h, rise, tile, gable);
        // A board closes the gap between wall and tiles, and a cap covers the ridge.
        if (!shop) walls.at(frame).box([w - 0.06, 0.2, d - 0.06], [0, h - 0.09, 0], b.colour % 3 === 0 ? "#6b4a35" : "#e6e2d6", "t");
        const [long, cut] = [Math.max(w, d), gable ? 0 : Math.min(w, d)];
        if (long - cut > 0.5) {
          roofs.at({ ...frame, facing: w >= d ? facing : facing + Math.PI / 2 }).box([long - cut + 0.2, 0.16, 0.3], [0, h + rise + 0.01, 0], tile, "d");
        }
        if (b.style !== "mosque" || i > 0) return;
        walls.at(frame).box([2.6, 1.6, 2.6], [0, h + rise + 0.2, 0], "#f3f0e6", "d");
        dome(walls, [0, h + rise + 1, 0], 1.7, b.colour % 2 === 0 ? "#2f7d5b" : "#c9cdd0");
      });
      walls.at({ x: b.x, y: CURB_HEIGHT, z: b.z, facing: 0 });
    } else {
      walls.prism(outline, h - 0.02, h + (isModern(b) ? 0.12 : 0.4), tint, isModern(b) ? "#b7b4ac" : "#8f8c84");
      if (isModern(b) && !sculptModern(tools, b, tint, frontOf(b), ({ x, z }) => mainDistance(x, z))) furnishRoof(trim, b, h, tint);
      walls.at({ x: b.x, y: CURB_HEIGHT, z: b.z, facing: 0 });
      if (b.style === "mosque") dome(walls, [0, h + 0.5, 0], 2.6, "#2f7d5b");
    }
    // Water tanks on a small steel tower, on every other house of two floors.
    if (b.floors > 1 && b.floors < 6 && !/mosque|church|villa|modern/.test(b.style) && random() < 0.42) {
      const base = b.roofs.length > 0 ? h + 1.9 : h + 1.1;
      trim.at({ x: b.x, y: CURB_HEIGHT, z: b.z, facing: 0 });
      for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const) trim.box([0.07, base - h, 0.07], [x, (h + base) / 2, z], "#5d5f60", "td");
      trim.box([1.3, 0.08, 1.3], [0, base, 0], "#77746c").drum(0.56, 1.15, [0, base + 0.04, 0], pick(TANKS, b.sign), 12).drum(0.2, 0.1, [0, base + 1.19, 0], "#2b2d2f", 8);
    }
    for (const wall of b.walls) dressWall(tools, trim, roofs, b, wall, random, tile);
  }
  return { walls: walls.build(), roofs: roofs.build(), detail: tools.detail.build(), trim: trim.build() };
}

/** Terraces that step down towards the pitch. */
function stands(solids: Solids, outline: readonly Point[], h: number) {
  const steps = 7;
  const deep = Math.min(17, Math.sqrt(Math.abs(outline.reduce((sum, p, i) => sum + p.x * outline[(i + 1) % outline.length]!.z - outline[(i + 1) % outline.length]!.x * p.z, 0)) / 2) * 0.2);
  solids.prism(outline, 0, h + 1, "#cfcabd");
  let from = outline;
  for (let k = 1; k <= steps; k++) {
    const to = inset(outline, outline.map(() => (deep * k) / steps));
    const y = h * (1 - (k - 1) / steps);
    from.forEach((a, i) => {
      const n = (i + 1) % from.length;
      const [b, c, d] = [from[n]!, to[n]!, to[i]!];
      solids.face([[a.x, y, a.z], [d.x, y, d.z], [c.x, y, c.z], [b.x, y, b.z]], k % 2 ? "#a9a498" : "#5b7f8f");
      solids.face([[d.x, y - h / steps, d.z], [c.x, y - h / steps, c.z], [c.x, y, c.z], [d.x, y, d.z]], "#8d887e");
    });
    from = to;
  }
}

function dome(solids: Solids, [x, y, z]: readonly [number, number, number], r: number, colour: string) {
  const rings = [[1, 0], [1.06, 0.3], [0.92, 0.72], [0.55, 1.1], [0.14, 1.32], [0.03, 1.8]] as const;
  const sides = 14;
  for (let k = 0; k + 1 < rings.length; k++) {
    const [[r0, y0], [r1, y1]] = [rings[k]!, rings[k + 1]!];
    for (let i = 0; i < sides; i++) {
      const [a, b] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
      solids.face(
        [
          [x + Math.sin(a) * r * r0, y + y0 * r, z + Math.cos(a) * r * r0],
          [x + Math.sin(b) * r * r0, y + y0 * r, z + Math.cos(b) * r * r0],
          [x + Math.sin(b) * r * r1, y + y1 * r, z + Math.cos(b) * r * r1],
          [x + Math.sin(a) * r * r1, y + y1 * r, z + Math.cos(a) * r * r1],
        ],
        colour,
      );
    }
  }
}

/** An outdoor cooling unit with its fan. */
function cooler(walls: Solids, x: number, y: number, z: number) {
  walls.box([0.8, 0.54, 0.28], [x, y, z + 0.16], "#dcdad2", "b").box([0.7, 0.05, 0.34], [x, y - 0.3, z + 0.17], "#54575a", "b");
  const round = (r: number, out: number, colour: string) =>
    walls.face(Array.from({ length: 10 }, (_, k) => [x - 0.12 + Math.cos((k / 10) * Math.PI * 2) * r, y + Math.sin((k / 10) * Math.PI * 2) * r, z + out] as const), colour);
  round(0.22, 0.306, "#3b3d40");
  round(0.06, 0.312, "#b9b7af");
}

/** The front of a building: its longest wall on the most important street. */
export function frontOf(b: Building): Wall {
  return b.walls.reduce((best, wall) => (wall.role > best.role || (wall.role === best.role && wall.length > best.length) ? wall : best));
}

const SHADES = ["#2f5fa8", "#eceae4", "#2f5fa8", "#d9a441", "#b8453a", "#3f7f78"];
/** What people put on a flat roof: stairs, cooling, and on many a deck to sit on. */
function furnishRoof(walls: Solids, b: Building, h: number, tint: string) {
  const { facing } = frontOf(b);
  const [ux, uz, nx, nz] = [Math.cos(facing), -Math.sin(facing), Math.sin(facing), Math.cos(facing)];
  const far = (x: number, z: number) => Math.min(...b.walls.map((wall) => {
    const p = nearestOn(wall, x, z);
    return Math.hypot(p.x - x, p.z - z);
  }));
  // Free spots, from the street side to the back.
  const spots: { u: number; v: number }[] = [];
  const reach = Math.max(...b.points.map((p) => Math.hypot(p.x - b.x, p.z - b.z)));
  const step = reach > 22 ? 4.6 : 3.1;
  for (let v = reach; v > -reach; v -= step) {
    for (let u = -Math.floor(reach / step) * step; u < reach; u += step) {
      const [x, z] = [b.x + ux * u + nx * v, b.z + uz * u + nz * v];
      if (contains(b.points, x, z) && far(x, z) > 1.55) spots.push({ u, v });
    }
  }
  const y = CURB_HEIGHT + h + 0.12;
  const at = ({ u, v }: { u: number; v: number }) => walls.at({ x: b.x + ux * u + nx * v, y, z: b.z + uz * u + nz * v, facing });
  const back = spots.pop();
  if (!back) return;
  // The head of the stairs, with a door and a lid.
  const accent = pick(ACCENT, b.sign);
  at(back).box([2.7, 2.5, 2.7], [0, 1.25, 0], b.sign % 3 === 0 ? accent : tint, "d").box([3, 0.14, 3], [0, 2.56, 0], tint);
  walls.box([0.9, 2, 0.05], [0.4, 1, 1.37], "#4a4f53", "bd");
  if (b.floors > 6) walls.box([1.7, 2.2, 1.7], [0, 3.7, 0], tint, "d").box([0.05, 4, 0.05], [0.6, 6.5, 0.6], "#8f9294");
  for (let k = 0; k < Math.min(4, Math.ceil(spots.length / 3)); k++) {
    const spot = spots.pop();
    if (!spot) return;
    at(spot);
    if (k % 3 === 2) {
      walls.box([0.5, 0.5, 2.9], [0, 0.45, 0], "#a9adae").box([1.2, 0.7, 0.9], [0, 0.45, 1.1], "#c9cbc9");
      continue;
    }
    for (const side of [-0.7, 0.7]) {
      walls.box([1.15, 1.05, 1.05], [side, 0.7, 0], "#cfd0cc", "d").box([1.2, 0.12, 1.1], [side, 0.1, 0], "#55595c");
      walls.box([1.0, 0.75, 0.02], [side, 0.72, 0.535], "#5b6063", "b");
      const ring = Array.from({ length: 10 }, (_, i) => [side + Math.cos((-i / 10) * Math.PI * 2) * 0.4, 1.235, Math.sin((-i / 10) * Math.PI * 2) * 0.4] as const);
      walls.face(ring[1]![2] > 0 ? ring : [...ring].reverse(), "#303336");
    }
  }
  if (b.sign % 10 > 6 || spots.length < 2) return;
  // A deck along the street with parasols, loungers and boxes of green.
  const shade = pick(SHADES, b.colour);
  spots.slice(0, 9).forEach((spot, k) => {
    at(spot).box([step, 0.06, step], [0, 0.03, 0], "#9a7a58", "d");
    if (k % 4 === 3) {
      walls.box([1.9, 0.5, 0.5], [0, 0.3, 0.9], tint, "d").box([1.8, 0.55, 0.42], [0, 0.75, 0.9], "#3f5f2c", "d").box([1.2, 0.35, 0.3], [0.1, 1.15, 0.9], "#54753a", "d");
      return;
    }
    walls.drum(0.03, 2.35, [0, 0, 0], "#e8e6e0", 6);
    const rim = Array.from({ length: 8 }, (_, i) => [Math.cos((i / 8) * Math.PI * 2) * 1.35, 2.12, Math.sin((i / 8) * Math.PI * 2) * 1.35] as const);
    rim.forEach((p, i) => {
      const q = rim[(i + 1) % 8]!;
      walls.face([q, p, [0, 2.6, 0]], shade).face([p, q, [0, 2.45, 0]], shade);
    });
    for (const side of [-0.75, 0.75]) walls.box([0.58, 0.1, 1.25], [side, 0.34, 0.25], "#efede7").box([0.58, 0.55, 0.09], [side, 0.58, -0.42], "#efede7").box([0.5, 0.24, 0.05], [side, 0.18, 0.7], "#8d6a4c").box([0.5, 0.24, 0.05], [side, 0.18, -0.3], "#8d6a4c");
  });
}

/** Things that hang on one wall. */
function dressWall(tools: Sculptors, walls: Solids, roofs: Solids, b: Building, wall: Wall, random: () => number, tile: string) {
  if (wall.length < 2.2 || wall.hidden >= b.floors) return;
  const [x, z] = [(wall.ax + wall.bx) / 2, (wall.az + wall.bz) / 2];
  const frame = { x, y: CURB_HEIGHT, z, facing: wall.facing };
  const h = b.floors * FLOOR_HEIGHT;
  const { length } = wall;
  if (b.style === "home" || b.style === "villa" || b.style === "house") {
    if (b.style !== "home") {
      // A foot of dark river stone, as the old houses have.
      walls.at(frame).box([length + 0.1, b.style === "villa" ? 0.62 : 0.4, 0.07], [0, b.style === "villa" ? 0.31 : 0.2, 0.035], b.style === "villa" ? "#55534e" : "#8a857a", "bd");
    }
    if (wall.role === 0 || wall.hidden > 0) return;
    porch(walls, roofs, b, wall, frame, tile);
    return;
  }
  walls.at(frame);
  const shops = unitsOf(b, wall);
  if (/shop|hall|modern/.test(b.style)) trimWall(tools.detail.at(frame), b, wall, h, shops.length > 0);
  shops.forEach((unit, i) => dressUnit(walls, unit, b, h, i === shops.length - 1, mainDistance(x, z)));
  if (!isModern(b)) for (const unit of shops) sculptShop(tools, frame, b, unit, mainDistance(x, z));
  // Cooling units and drainpipes, which every wall here collects over the years.
  if (/shop|modern|hall/.test(b.style)) {
    const often = isModern(b) ? (wall.role === 0 ? 0.12 : 0) : shops.length > 0 ? 0.24 : wall.role === 2 ? 0.05 : 0.26;
    for (let floor = Math.max(1, wall.hidden); floor < Math.min(b.floors, 6); floor++) {
      for (let along = 1.5 - length / 2; along < length / 2 - 1; along += 3) {
        if (random() < often) cooler(walls, along + random() * 0.8, floor * FLOOR_HEIGHT + 0.5 + (shops.length > 0 ? 0.12 : 0), 0);
      }
    }
    if (wall.hidden === 0) walls.box([0.09, h, 0.09], [length / 2 - 0.22, h / 2, 0.06], "#b5b2a8", "btd");
  }
}

const PLINTHS = ["#6f6a62", "#4d5358", "#7d3a2c", "#5b6b5e", "#8b8377", "#54606d", "#6f6a62"];
/** What keeps a plastered wall from being a plain box: a painted foot, bands at the floors, a lip on top. */
function trimWall(detail: Solids, b: Building, wall: Wall, h: number, shops: boolean) {
  const { length, hidden } = wall;
  const tint = tintOf(b);
  if (hidden === 0 && !shops) detail.box([length, 0.62, 0.035], [0, 0.31, 0.0175], pick(PLINTHS, b.colour + b.sign), "b").box([length, 0.04, 0.05], [0, 0.64, 0.025], tint, "b");
  if (isModern(b) || shops) return;
  for (let floor = Math.max(1, hidden); floor < b.floors; floor++) detail.box([length, 0.14, 0.06], [0, floor * FLOOR_HEIGHT, 0.03], tint, "b").box([length, 0.04, 0.1], [0, floor * FLOOR_HEIGHT + 0.09, 0.05], tint, "b");
  detail.box([length + 0.1, 0.1, 0.16], [0, h - 0.06, 0.08], tint, "b").box([length + 0.1, 0.05, 0.22], [0, h + 0.01, 0.11], tint, "b");
}

function porch(walls: Solids, roofs: Solids, b: Building, wall: Wall, frame: Point & { y: number; facing: number }, tile: string) {
  const { x, z } = frame;
  const { length } = wall;
  const room = roadDistance(x + Math.sin(wall.facing) * 1.7, z + Math.cos(wall.facing) * 1.7);
  if (room < 0.2) {
    // Lanes leave room for a small canopy only.
    roofs.at(frame).box([Math.min(length, 3), 0.06, 0.8], [0, 2.55, 0.38], tile);
    return;
  }
  const colour = b.colour % 2 === 0 ? "#5b3a24" : "#e9e4d8";
  const deep = b.style === "home" ? 1.5 : 2.2;
  const wide = b.style === "home" ? length : Math.min(length, 4.6);
  walls.at(frame).box([wide, 0.14, deep], [0, 0.07, deep / 2], "#a6998a", "bd");
  const posts = Math.max(1, Math.round(wide / 3));
  for (let k = 0; k <= posts; k++) {
    walls.box([0.14, 2.3, 0.14], [(k / posts - 0.5) * (wide - 0.3), 1.2, deep - 0.12], colour, "td");
    if (b.style !== "home") walls.box([0.34, 0.95, 0.34], [(k / posts - 0.5) * (wide - 0.3), 0.6, deep - 0.12], "#6a6862", "d");
  }
  walls.box([wide, 0.13, 0.11], [0, 2.36, deep - 0.12], colour);
  const [w, y0, y1, out] = [wide / 2 + 0.2, 2.36, b.style === "home" ? 2.85 : 2.95, deep + 0.25];
  roofs.at(frame).face([[-w, y0, out], [w, y0, out], [w, y1, 0], [-w, y1, 0]], tile);
}

/** Canopy, parapet and party walls of one shop. The frame is the middle of its wall. */
function dressUnit(walls: Solids, unit: Unit, b: Building, h: number, end: boolean, room: number) {
  const { at, width: w, wall: tint, rise } = unit;
  const tiles = tiledShop(b);
  const top = tiles ? h - 0.2 : h + (unit.crown === "screen" ? rise + 1 : rise);
  // Party walls stand a hand proud of the fronts between them.
  if (!isModern(b)) walls.box([0.2, top + 0.06, 0.12], [at - w / 2 + 0.1, top / 2 + 0.03, 0.05], tint, "bd");
  if (end && !isModern(b)) walls.box([0.2, top + 0.06, 0.12], [at + w / 2 - 0.1, top / 2 + 0.03, 0.05], tint, "bd");
  const reach = Math.min(unit.canopy, room - 0.5);
  if (b.floors > 1 && reach > 0.45) {
    walls.box([w, 0.13, reach], [at, 2.8, reach / 2], tint, "bf");
    walls.box([w - 0.01, 0.52, 0.11], [at, 2.99, reach - 0.055], tint, "");
    walls.box([w - 0.01, 0.05, reach - 0.1], [at, 3.0, reach / 2 - 0.05], "#8c897f", "bdf");
  }
  if (isModern(b) || tiles) return;
  // The parapet hides the roof. Its outline tells the decade.
  walls.box([w, rise, 0.18], [at, h + rise / 2, -0.09], tint, "d");
  if (unit.crown === "plain") walls.box([w, 0.08, 0.3], [at, h + rise + 0.03, -0.09], tint);
  if (unit.crown === "step") {
    walls.box([w * 0.62, 0.34, 0.2], [at, h + rise + 0.17, -0.09], tint, "d").box([w * 0.3, 0.3, 0.22], [at, h + rise + 0.48, -0.09], tint, "d");
    for (const side of [-0.18, 0, 0.18]) walls.box([0.09, rise + 0.5, 0.06], [at + side * w, h + rise / 2 + 0.1, 0.03], tint, "bd");
  }
  if (unit.crown === "eave") walls.box([w, 0.16, 0.95], [at, h + 0.02, 0.4], tint).box([w, 0.07, 1.03], [at, h + 0.12, 0.4], "#a5a29a");
  if (unit.crown === "screen") walls.box([w * 0.96, 1.5, 0.12], [at, h + rise + 0.25, 0.08], pick(CLADDING, unit.first + b.sign));
}

// ---- Signs and awnings ----

export interface Sign extends Point {
  y: number;
  facing: number;
  sign: number;
  width: number;
  height: number;
  kind: SignKind;
}

/** A quarter-round awning over a shop front. */
function domedAwning(cloth: Solids, steel: Solids, half: number, colour: string) {
  const [out, low, high, steps] = [1.25, 2.28, 0.86, 6];
  const rib = Array.from({ length: steps + 1 }, (_, k) => [low + Math.sin((k / steps) * (Math.PI / 2)) * high, Math.cos((k / steps) * (Math.PI / 2)) * out + 0.02] as const);
  for (let k = 0; k < steps; k++) {
    const [[y0, z0], [y1, z1]] = [rib[k]!, rib[k + 1]!];
    cloth.face([[-half, y0, z0], [half, y0, z0], [half, y1, z1], [-half, y1, z1]], colour);
    for (const side of [-1, 1]) {
      const fan = [[side * half, low, 0.02], [side * half, y0, z0], [side * half, y1, z1]] as const;
      cloth.face(side < 0 ? fan : [fan[0], fan[2], fan[1]], colour);
    }
    // Gold piping over the ribs.
    const bars = Math.max(2, Math.round(half / 0.6));
    for (let i = 0; i <= bars; i++) {
      const x = (i / bars - 0.5) * 2 * half;
      steel.face([[x - 0.014, y0, z0 + 0.012], [x + 0.014, y0, z0 + 0.012], [x + 0.014, y1 + 0.01, z1 + 0.006], [x - 0.014, y1 + 0.01, z1 + 0.006]], "#b9822c");
    }
  }
  cloth.box([half * 2, 0.16, 0.02], [0, low - 0.07, out + 0.02], colour);
  steel.box([half * 2, 0.025, 0.03], [0, low + 0.01, out + 0.03], "#b9822c").box([half * 2, 0.025, 0.03], [0, low - 0.15, out + 0.025], "#b9822c");
}

/** Awnings, shop signs and advertisement boards along the main streets. */
export function planFronts(buildings: Building[]) {
  const cloth = new Solids();
  const steel = new Solids();
  const signs: Sign[] = [];
  for (const b of buildings) {
    if (b.style !== "shop" && b.style !== "modern") continue;
    const street = streetBeside(b);
    for (const wall of b.walls) {
      const [x, z] = [(wall.ax + wall.bx) / 2, (wall.az + wall.bz) / 2];
      const { facing } = wall;
      const [ux, uz, nx, nz] = [Math.cos(facing), -Math.sin(facing), Math.sin(facing), Math.cos(facing)];
      const room = mainDistance(x, z);
      const h = b.floors * FLOOR_HEIGHT;
      if (b.style === "modern" && wall.role === 2 && wall.hidden === 0 && wall.length > 5 && b.sign % 5 < 2 && room > 1.2) {
        // A tall light box on the corner, readable from far down the street.
        const end = (b.sign % 2 === 0 ? 1 : -1) * (wall.length / 2 - 0.45);
        const [high, y] = [Math.min(4.4, h - FLOOR_HEIGHT - 0.4), FLOOR_HEIGHT + 0.3 + Math.min(4.4, h - FLOOR_HEIGHT - 0.4) / 2];
        const spot = { x: x + ux * end, y: CURB_HEIGHT, z: z + uz * end, facing };
        steel.at(spot).box([0.24, high + 0.16, high * 0.4 + 0.12], [0, y, 0.35 + high * 0.2], "#26282b");
        for (const side of [-1, 1]) {
          signs.push({
            x: spot.x + ux * side * 0.127 + nx * (0.35 + high * 0.2),
            z: spot.z + uz * side * 0.127 + nz * (0.35 + high * 0.2),
            y: CURB_HEIGHT + y, facing: facing + (side * Math.PI) / 2, sign: b.sign, width: high * 0.4, height: high, kind: "blade",
          });
        }
      }
      for (const unit of unitsOf(b, wall)) {
        const { at, width: w } = unit;
        const frame = { x: x + ux * at, y: CURB_HEIGHT, z: z + uz * at, facing };
        const hang = (y: number, out: number, width: number, height: number, sign: number, kind: SignKind = "strip") =>
          signs.push({ x: frame.x + nx * out, y: CURB_HEIGHT + y, z: frame.z + nz * out, facing, sign, width, height, kind });
        const reach = Math.min(unit.canopy, room - 0.5);
        const covered = b.floors > 1 && reach > 0.45;
        if (!covered && room > 1.9) {
          const colour = pick(FABRIC, unit.sign + 5);
          const half = w / 2 - 0.12;
          if (street.heritage) {
            domedAwning(cloth.at(frame), steel.at(frame), half, pick(DOMES, unit.sign + 5));
          } else if (room > 3.6 && unit.first % 2 === 0) {
            // A steel roof on posts over the parking in front.
            const out = Math.min(3.6, room - 1.6);
            steel.at(frame).box([w, 0.07, out], [0, 2.86, out / 2], "#7f868a").box([w, 0.16, 0.07], [0, 2.82, out], "#54595d");
            for (const side of [-1, 1]) steel.box([0.08, 2.8, 0.08], [side * half, 1.4, out - 0.05], "#54595d", "td");
          } else {
            const out = Math.min(1.5, room - 0.6);
            cloth.at(frame).face([[-half, 2.3, out], [half, 2.3, out], [half, 2.86, 0.02], [-half, 2.86, 0.02]], colour);
            cloth.box([half * 2, 0.22, 0.02], [0, 2.2, out], colour);
          }
        }
        if (unit.sign < 0) continue;
        const kind = unit.sign % 5;
        const wide = Math.min(w * 0.92, kind === 0 ? 3 : 5.4);
        if (covered && kind < 3) {
          // Along the edge of the canopy, a little taller than the concrete behind it.
          const high = Math.min(0.82, wide / 4.4);
          steel.at(frame).box([wide + 0.06, high + 0.06, 0.1], [0, 3.05, reach + 0.06], "#d9d8d3", "b");
          hang(3.05, reach + 0.115, wide, high, unit.sign);
        } else if (b.floors > 1 && kind === 3) {
          // Sideways, for people who walk by.
          const y = FLOOR_HEIGHT + 1.7;
          steel.at(frame).box([0.16, 1.9, 0.78], [w / 2 - 0.2, y, 0.55], "#e8e7e2").box([0.05, 0.05, 0.3], [w / 2 - 0.2, y + 0.6, 0.12], "#54595d");
          for (const side of [-1, 1]) {
            const spot = { x: frame.x + ux * (w / 2 - 0.2 + side * 0.086) + nx * 0.55, z: frame.z + uz * (w / 2 - 0.2 + side * 0.086) + nz * 0.55 };
            signs.push({ ...spot, y: CURB_HEIGHT + y, facing: facing + (side * Math.PI) / 2, sign: unit.sign, width: 0.72, height: 1.82, kind: "blade" });
          }
        } else {
          const y = b.floors > 1 ? FLOOR_HEIGHT + 0.46 : FLOOR_HEIGHT + 0.42;
          const high = Math.min(0.9, wide / 4.2);
          steel.at(frame).box([wide + 0.06, high + 0.06, 0.1], [0, y, 0.12], "#3a3c3f", "b");
          hang(y, 0.175, wide, high, unit.sign);
        }
        if (street.boards > 0 && w > 4 && (unit.sign % 100) / 100 < street.boards) {
          // An advertisement on a steel frame above the roof.
          const [bw, bh, y] = [Math.min(w * 0.95, 5.6), 3.4, h + unit.rise + 2.4];
          steel.at(frame).box([bw + 0.16, bh + 0.16, 0.12], [0, y, -0.7], "#5d6266");
          for (const side of [-0.4, 0, 0.4]) steel.box([0.1, y - h, 0.1], [side * bw, (y + h) / 2, -0.85], "#5d6266", "td").box([0.06, 0.06, 1.7], [side * bw, h + 1.5, -1.6], "#5d6266");
          hang(y, -0.63, bw, bh, unit.sign + 3, "board");
        }
      }
    }
  }
  return { cloth: cloth.build(), steel: steel.build(), signs };
}
