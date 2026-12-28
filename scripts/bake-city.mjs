// Works out the whole town once and saves it in map squares, so the game only has to
// fetch the ones around the player. Writes public/city/. Run: npm run city:bake
// It does nothing when the town has not changed since the last run (--force to redo).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import sharp from "sharp";
import { alongLanes } from "../src/game/kampung.ts";

const SOURCE = "src/game/";
const OUT = "public/city/";
/** How things move and sound leaves the town as it is. */
const MOVES = /^(body|boarding|carried|clips|engine|engine\.worklet|film|input|mend|motion|people|prayer|recorded|seats|sound|stage|steady|taps|tuning|condition|dial|drape|errands|feel|fuel|mood|shopping|goods|clock|fleet|bases|vehicles|car-parts|errands)\.(ts|json)$/;
const files = readdirSync(SOURCE).filter((name) => /\.(ts|json)$/.test(name) && !MOVES.test(name)).sort();
const print = createHash("sha256").update(readFileSync(new URL(import.meta.url)));
for (const name of files) print.update(name).update(readFileSync(SOURCE + name, "utf8").replace(/\r/g, ""));
// The workshop and the showroom keep their plots free of houses.
for (const place of ["workshop", "showroom"]) print.update(readFileSync(`src/${place}/place.ts`, "utf8").replace(/\r/g, ""));
const made = print.digest("hex").slice(0, 10);
if (!process.argv.includes("--force") && existsSync(`${OUT}index.json`) && JSON.parse(readFileSync(`${OUT}index.json`, "utf8")).made === made) {
  console.log("The town is up to date.");
  process.exit(0);
}

const started = performance.now();
const from = (name) => import(`../${SOURCE}${name}.ts`);
const { planTown, packSolid, BOUNDS } = await from("layout");
const { planBodies, planFacades, planFronts } = await from("buildings");
const city = await from("cityplan");
const { distantGeometry } = await from("facades");
const { planParkPieces } = await from("parkShapes");
const { planNeon } = await from("neon");
const { shade, TILE } = await from("solids");
const { LAYERS } = await from("layers");
const { planSigns } = await from("street");
const { planSpots } = await from("spots");
const { encodeParts, decodeParts } = await from("tileFormat");

const town = planTown();
const street = city.planStreet(town);
const water = city.planWaterAndRails(town.rivers);
const fronts = planFronts(town.buildings);
const bodies = planBodies(town.buildings);
const garden = city.planWallsAndBars(town);
const parks = planParkPieces(town.benches);
const facades = planFacades(town.buildings);

// ---- Pieces ----

const squareOf = (x, z) => `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;

/** Cuts one large mesh into map squares, and joins corners that are the same. */
function cut(geometry, each = 3) {
  const names = Object.keys(geometry.attributes);
  const place = geometry.getAttribute("position");
  const order = geometry.index?.array ?? Array.from({ length: place.count }, (_, i) => i);
  const squares = new Map();
  for (let i = 0; i < order.length; i += each) {
    let [x, z] = [0, 0];
    for (let k = 0; k < each; k++) {
      x += place.getX(order[i + k]) / each;
      z += place.getZ(order[i + k]) / each;
    }
    const key = squareOf(x, z);
    if (!squares.has(key)) squares.set(key, { corners: [], known: new Map(), index: [] });
    const { corners, known, index } = squares.get(key);
    for (let k = 0; k < each; k++) {
      const corner = order[i + k];
      const look = names.map((name) => { const { array, itemSize } = geometry.getAttribute(name); return array.slice(corner * itemSize, (corner + 1) * itemSize).join(); }).join(";");
      let slot = known.get(look);
      if (slot === undefined) known.set(look, (slot = corners.push(corner) - 1));
      index.push(slot);
    }
  }
  return [...squares].map(([key, { corners, index }]) => ({
    key,
    index: corners.length > 65535 ? new Uint32Array(index) : new Uint16Array(index),
    columns: Object.fromEntries(names.map((name) => {
      const { array, itemSize, normalized } = geometry.getAttribute(name);
      const part = new array.constructor(corners.length * itemSize);
      corners.forEach((corner, i) => part.set(array.subarray(corner * itemSize, (corner + 1) * itemSize), i * itemSize));
      return [name, { size: itemSize, unit: normalized, array: part }];
    })),
  }));
}
/** Pieces that were already cut. */
const whole = (list) =>
  list.map((geometry) => ({
    key: geometry.name,
    index: geometry.index?.array ?? null,
    columns: Object.fromEntries(Object.entries(geometry.attributes).map(([name, { array, itemSize, normalized }]) => [name, { size: itemSize, unit: normalized, array }])),
  }));

/** Facade pieces by map square: where, which way and how wide, and how it looks. */
function facadePieces(plan) {
  const squares = new Map();
  plan.piece.forEach((_, i) => {
    const key = squareOf(plan.x[i], plan.z[i]);
    squares.set(key, [...(squares.get(key) ?? []), i]);
  });
  return [...squares].map(([key, list]) => ({
    key,
    index: null,
    columns: {
      position: { size: 3, unit: false, array: new Float32Array(list.flatMap((i) => [plan.x[i], plan.y[i], plan.z[i]])) },
      turn: { size: 2, unit: false, array: new Float32Array(list.flatMap((i) => [plan.facing[i], plan.stretch[i]])) },
      look: { size: 8, unit: false, array: new Uint8Array(list.flatMap((i) => [plan.piece[i], Math.round(plan.lit[i] * 255), ...shade(plan.tint[i]), ...shade(plan.paint[i])])) },
    },
  }));
}

const content = {
  walk: cut(city.walkGeometry("plain")), promenade: cut(city.walkGeometry("heritage")), avenue: [...cut(city.walkGeometry("avenue")), ...cut(city.medianGeometry())],
  curb: cut(city.curbGeometry(true)), plainCurb: cut(city.curbGeometry(false)),
  roadPaint: whole(city.planPaint()), water: whole(water.water), banks: whole(water.banks), rails: whole(water.rails),
  paths: whole(street.paths), soil: whole(street.soil), gardenPaint: whole(street.paint), beds: whole(street.beds), poles: whole(street.poles), wires: cut(street.wireGeometry, 2),
  parkGround: whole(parks.ground), parkLines: whole(parks.lines), parkBuilt: whole(parks.built), parkRoofs: whole(parks.roofs),
  walls: whole(bodies.walls), roofs: whole(bodies.roofs), detail: whole(bodies.detail), trim: whole(bodies.trim), distant: whole(distantGeometry(facades)),
  gardenWalls: whole(garden.walls), gardenBars: whole(garden.bars),
  tubes: whole(planNeon(town.buildings, [])), bulbs: whole(planNeon([], street.palmSpots)),
  cloth: whole(fronts.cloth), steel: whole(fronts.steel), signs: cut(city.signGeometry(fronts.signs)),
  pieces: facadePieces(facades),
};
const missing = Object.keys(LAYERS).filter((name) => !content[name]).concat(Object.keys(content).filter((name) => !LAYERS[name]));
if (missing.length) throw new Error(`Layers without content, or the other way round: ${missing}`);

function ballOf({ position: { array } }) {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < array.length; i++) {
    low[i % 3] = Math.min(low[i % 3], array[i]);
    high[i % 3] = Math.max(high[i % 3], array[i]);
  }
  return [0, 1, 2].map((c) => (low[c] + high[c]) / 2).concat(Math.hypot(...high.map((h, c) => h - low[c])) / 2 + 0.05);
}

// ---- Files ----

// Every version has a folder of its own, and the index names the one to use.
const fresh = OUT;
rmSync(fresh + made, { recursive: true, force: true });
mkdirSync(fresh + made, { recursive: true });
const sizes = { near: 0, far: 0, triangles: { near: 0, far: 0 } };
const zip = promisify(gzip);
/** Zipping takes the longest, so several files are zipped side by side. */
async function save(name, parts) {
  const bytes = encodeParts(parts);
  // Reading it back must give the same shapes.
  const back = decodeParts(bytes);
  parts.forEach(({ columns, index }, i) => {
    for (const [column, { array }] of Object.entries(columns)) {
      const other = back[i].columns[column].array;
      if (other.length !== array.length || array.some((value, k) => Math.abs(value - other[k]) > 0.0025)) throw new Error(`${name}: ${parts[i].layer} ${column} does not survive saving`);
    }
    if (index && index.some((value, k) => value !== back[i].index[k])) throw new Error(`${name}: triangles do not survive saving`);
  });
  const zipped = await zip(bytes, { level: 8 });
  writeFileSync(`${fresh}${made}/${name}.bin`, zipped);
  return zipped.length;
}

const squares = new Map();
for (const [layer, list] of Object.entries(content)) {
  for (const { key, index, columns } of list) {
    if (!columns.position.array.length) continue;
    const { near } = LAYERS[layer];
    if (!squares.has(key)) squares.set(key, { near: [], far: [] });
    squares.get(key)[near ? "near" : "far"].push({ layer, columns, index, ball: ballOf(columns) });
    if (layer !== "pieces") sizes.triangles[near ? "near" : "far"] += (index?.length ?? 0) / 3;
  }
}
const list = [];
const saving = [];
for (const [key, { near, far }] of squares) {
  const [i, j] = key.split(",").map(Number);
  if (near.length) saving.push(save(`${i}_${j}.near`, near).then((size) => (sizes.near += size)));
  if (far.length) saving.push(save(`${i}_${j}.far`, far).then((size) => (sizes.far += size)));
  list.push([i, j, near.length ? 1 : 0, far.length ? 1 : 0]);
}
await Promise.all(saving);
const base = await save("base", [["road", city.roadGeometry(town.rivers)], ["land", city.landGeometry(town.rivers)]].map(([layer, geometry]) => {
  const [{ columns, index }] = whole([geometry]);
  return { layer, columns, index: index instanceof Uint32Array || index instanceof Uint16Array ? index : new Uint32Array(index), ball: ballOf(columns) };
}));

// ---- Things that stand in the street ----

const short = (n) => +n.toFixed(3);
const neat = (value) => JSON.parse(JSON.stringify(value, (_, v) => (typeof v === "number" ? short(v) : v)));
/** Turned and sized copies of one model: the parts of their matrix that are not zero. */
const copies = ({ squares }) => squares.flatMap(({ list }) => list.map(({ matrix: { elements: m }, colour }) => [short(m[0]), short(m[2]), short(m[5]), short(m[12]), short(m[14]), colour ? (typeof colour === "string" ? colour : `#${colour.getHexString()}`) : 0]));
// Nobody walks or stands in a hedge.
const plants = [street.kayutangan.things, street.gardens.things].flatMap((things) => ["hedge", "shrub", "bush", "croton", "agave", "cycad", "chalkboard", "globe", "table"].flatMap((thing) => things[thing] ?? [])).map(({ x, z }) => ({ x, z, radius: 0.4 }));
const planted = new Map();
for (const plant of plants) planted.set(`${Math.floor(plant.x / 4)},${Math.floor(plant.z / 4)}`, [...(planted.get(`${Math.floor(plant.x / 4)},${Math.floor(plant.z / 4)}`) ?? []), plant]);
const inPlants = (x, z, room) => [-1, 0, 1].some((i) => [-1, 0, 1].some((j) => planted.get(`${Math.floor(x / 4) + i},${Math.floor(z / 4) + j}`)?.some((p) => Math.hypot(p.x - x, p.z - z) < room + p.radius)));
const walks = city.planWalks({ blocked: (x, z, room) => town.blocked(x, z, room) || inPlants(x, z, room - 0.15) });
const life = planSpots(town, walks, street.kayutangan.people, street.kayutangan.things, street.gardens.things, [...street.posts, ...plants]);
const text = JSON.stringify({
  things: neat(street.kayutangan.things), gardens: neat(street.gardens.things),
  trees: Object.fromEntries(Object.entries(street.trees).map(([kind, items]) => [kind, copies(items)])),
  lamps: copies(street.lamps), posts: neat(street.posts),
  signs: neat(planSigns(town.blocked, [...town.trees, ...town.lamps, ...street.posts])), walks: neat(walks), ...neat(life), solid: packSolid(town),
});
const packed = await zip(text, { level: 9 });
writeFileSync(`${fresh}${made}/street.bin`, packed);

// ---- Lamplight, seen from above. One pixel covers two metres. ----

const pools = city.planLamplight(town, [...street.kayutangan.things.lamp, ...street.gardens.things.lamp, ...street.gardens.things["ijen-lamp"]]);
// The bulbs over the lanes of the kampung.
for (const { x, z } of alongLanes(7.5)) pools.push({ x, z, radius: 6, colour: "#4d3015" });
const [w, h] = [Math.round((BOUNDS.x1 - BOUNDS.x0) / 2), Math.round((BOUNDS.z1 - BOUNDS.z0) / 2)];
const light = new Float32Array(w * h * 3);
for (const { x, z, radius, colour } of pools) {
  const [px, py, r] = [(x - BOUNDS.x0) / 2, (z - BOUNDS.z0) / 2, radius / 2];
  const rgb = [1, 3, 5].map((at) => parseInt(colour.slice(at, at + 2), 16));
  for (let j = Math.max(0, Math.floor(py - r)); j < Math.min(h, py + r); j++) {
    for (let i = Math.max(0, Math.floor(px - r)); i < Math.min(w, px + r); i++) {
      const t = Math.hypot(i + 0.5 - px, j + 0.5 - py) / r;
      if (t >= 1) continue;
      const strength = t < 0.45 ? 1 - (t / 0.45) * 0.498 : 0.502 * (1 - (t - 0.45) / 0.55);
      for (let c = 0; c < 3; c++) light[(j * w + i) * 3 + c] += rgb[c] * strength;
    }
  }
}
await sharp(Buffer.from(Uint8Array.from(light, (v) => Math.min(255, Math.round(v)))), { raw: { width: w, height: h, channels: 3 } }).webp({ quality: 92 }).toFile(`${fresh}${made}/lamps.webp`);

writeFileSync(`${fresh}index.json`, JSON.stringify({ made, tile: TILE, squares: list }));
// The town before this one stays, for whoever still has the game open.
const olds = readdirSync(OUT).filter((name) => /^[0-9a-f]{10}$/.test(name) && name !== made).sort((a, b) => statSync(OUT + b).mtimeMs - statSync(OUT + a).mtimeMs);
for (const old of olds.slice(1)) rmSync(OUT + old, { recursive: true, force: true });
const mb = (n) => `${(n / 1e6).toFixed(1)} MB`;
console.log(`${list.length} squares in ${((performance.now() - started) / 1000).toFixed(0)} s. Near ${mb(sizes.near)}, ${Math.round(sizes.triangles.near)} triangles. Far ${mb(sizes.far)}, ${Math.round(sizes.triangles.far)} triangles. Ground ${mb(base)}, street ${mb(packed.length)}. ${life.spots.length} spots, ${life.zebras.length} crossings, ${life.market.stalls.length} stalls, ${life.bays.length} bays.`);
