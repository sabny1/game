// Everything on wheels, from scripts/blender/{vehicles,motos,riders}.py, made light enough
// for the street. Two steps of detail each, shade baked into the corners, and every corner
// of a wheel knows its axle, so wheels turn without a mesh of their own.
import { Document, Logger, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, prune } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { existsSync, statSync } from "node:fs";
import { Worker } from "node:worker_threads";
import { createShade } from "./shade.mjs";

const FROM = "assets/build/vehicles";
const CARS = ["hatch", "mpv", "suv", "sedan", "angkot", "commuter", "pickup", "truck", "lorry", "bus", "jeep", "coupe", "kelud", "kutilang", "brantas"];
const BIKES = ["roadster", "sport", "cafe", "bobber", "chopper", "naked", "trail", "bebek", "matic", "maxi", "retro"];
const RIDERS = [...BIKES, "matic-ojol", "matic-pillion"];

/** All corners of a file, or of one node in it, as flat lists, one entry per corner. */
export async function read(io, name, only) {
  const document = await io.read(name.endsWith(".glb") ? name : `${FROM}/${name}.glb`);
  const out = { position: [], normal: [], colour: [], finish: [], material: [], index: [] };
  for (const node of document.getRoot().listNodes()) {
    if (only && node.getName() !== only) continue;
    for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
      const material = primitive.getMaterial();
      const kind = material.getName();
      const [red, green, blue] = material.getBaseColorFactor();
      const [position, normal, own] = ["POSITION", "NORMAL", "COLOR_0"].map((key) => primitive.getAttribute(key));
      const start = out.position.length / 3;
      const v = [];
      const y = kind === "paint" ? 4 : /^(headlight|taillight)/.test(kind) ? 2 : 0;
      for (let i = 0; i < position.getCount(); i++) {
        out.position.push(...position.getElement(i, v));
        out.normal.push(...normal.getElement(i, v));
        if (own) out.colour.push(...own.getElement(i, v).slice(0, 3).map((c, k) => c * [red, green, blue][k]));
        else out.colour.push(red, green, blue);
        out.finish.push(material.getRoughnessFactor(), material.getMetallicFactor() * 0.99 + y);
        out.material.push(kind);
      }
      for (const i of primitive.getIndices().getArray()) out.index.push(start + i);
    }
  }
  return out;
}

/** Numbers the pieces that hang together, corners in the same place counting as one. */
function pieces({ position, index }) {
  const count = position.length / 3;
  const root = Int32Array.from({ length: count }, (_, i) => i);
  const find = (i) => {
    while (root[i] !== i) i = root[i] = root[root[i]];
    return i;
  };
  const places = new Map();
  for (let i = 0; i < count; i++) {
    const key = `${Math.round(position[i * 3] * 1e4)},${Math.round(position[i * 3 + 1] * 1e4)},${Math.round(position[i * 3 + 2] * 1e4)}`;
    if (places.has(key)) root[find(i)] = find(places.get(key));
    else places.set(key, i);
  }
  for (let i = 0; i < index.length; i += 3) {
    root[find(index[i])] = find(index[i + 1]);
    root[find(index[i + 1])] = find(index[i + 2]);
  }
  const groups = new Map();
  for (let i = 0; i < count; i++) {
    const r = find(i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(i);
  }
  return [...groups.values()];
}

/** Finds the tyres: rubber rings that stand on the ground. */
function tyres(data, groups) {
  const found = [];
  for (const group of groups) {
    if (!/rubber|tyre/.test(data.material[group[0]])) continue;
    const box = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
    for (const i of group) {
      for (let c = 0; c < 3; c++) {
        const v = data.position[i * 3 + c];
        box[c * 2] = Math.min(box[c * 2], v);
        box[c * 2 + 1] = Math.max(box[c * 2 + 1], v);
      }
    }
    const [tall, long] = [box[3] - box[2], box[5] - box[4]];
    if (tall < 0.35 || Math.abs(tall - long) > 0.05 || box[2] > 0.05) continue;
    found.push({ x: (box[0] + box[1]) / 2, half: (box[1] - box[0]) / 2, y: (box[2] + box[3]) / 2, z: (box[4] + box[5]) / 2, r: tall / 2 });
  }
  return found;
}

/** For each corner the axle it turns around (z, height), or 0, 0 when it does not turn. */
export function hubs(data) {
  const groups = pieces(data);
  const wheels = tyres(data, groups);
  const hub = new Float32Array((data.position.length / 3) * 2);
  for (const group of groups) {
    const kind = data.material[group[0]];
    for (const w of wheels) {
      let [near, far, wide] = [Infinity, 0, 0];
      let [my, mz] = [0, 0];
      for (const i of group) {
        const [x, y, z] = [data.position[i * 3], data.position[i * 3 + 1] - w.y, data.position[i * 3 + 2] - w.z];
        const d = Math.hypot(y, z);
        near = Math.min(near, d);
        far = Math.max(far, d);
        wide = Math.max(wide, Math.abs(x - w.x));
        my += y / group.length;
        mz += z / group.length;
      }
      if (far > w.r * 1.02 || wide > w.half + 0.075) continue;
      const centred = Math.hypot(my, mz) < w.r * 0.09;
      const spoke = near < w.r * 0.45 && far > w.r * 0.66 && wide < w.half + 0.01;
      const tread = near > w.r * 0.8 && wide < w.half + 0.01;
      const small = far < w.r * (kind === "seal" || kind === "trim" ? 0.55 : 0.3) && kind !== "caliper";
      if (!(centred || spoke || tread || small)) continue;
      for (const i of group) hub.set([w.z, w.y], i * 2);
      break;
    }
  }
  return { hub, wheels };
}

export function lighter(data, triangles, error) {
  const count = data.position.length / 3;
  const [position, more] = [Float32Array.from(data.position), new Float32Array(count * 6)];
  for (let i = 0; i < count; i++) more.set([...data.normal.slice(i * 3, i * 3 + 3), ...data.colour.slice(i * 3, i * 3 + 3).map((v) => Math.sqrt(v))], i * 6);
  const index = Uint32Array.from(data.index);
  if (index.length <= triangles * 3) return index;
  const run = (flags, most) => MeshoptSimplifier.simplifyWithAttributes(index, position, 3, more, 6, [0.35, 0.35, 0.35, 0.8, 0.8, 0.8], null, triangles * 3, most, flags)[0];
  let best = run(["Prune"], error);
  if (best.length > triangles * 3.6) best = run(["Prune", "Permissive"], error * 2);
  return best;
}

/** Keeps the corners that are used, and adds the shade. */
export function pack(data, hub, index, dark) {
  const map = new Map();
  const small = index.map((i) => {
    if (!map.has(i)) map.set(i, map.size);
    return map.get(i);
  });
  const n = map.size;
  const out = { p: new Float32Array(n * 3), n: new Float32Array(n * 3), c: new Float32Array(n * 4), f: new Float32Array(n * 2), h: new Float32Array(n * 2), i: small };
  for (const [from, to] of map) {
    const at = data.position.slice(from * 3, from * 3 + 3);
    const normal = data.normal.slice(from * 3, from * 3 + 3);
    out.p.set(at, to * 3);
    out.n.set(normal, to * 3);
    out.c.set([...data.colour.slice(from * 3, from * 3 + 3), dark(at, normal)], to * 4);
    out.f.set(data.finish.slice(from * 2, from * 2 + 2), to * 2);
    out.h.set(hub.slice(from * 2, from * 2 + 2), to * 2);
  }
  return out;
}

/** One model in both steps of detail. `under` is the bike that a rider sits on. */
export async function prepare({ name, near, far, scale, under }) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const data = await read(io, name);
  const { hub, wheels } = under ? { hub: new Float32Array((data.position.length / 3) * 2), wheels: [] } : hubs(data);
  // Whoever sits on it takes light away as well. Small things are measured blown up.
  const solid = [];
  for (const other of [data, ...(under ? [await read(io, under)] : [])]) for (const i of lighter(other, 9000, 0.05)) for (let c = 0; c < 3; c++) solid.push(other.position[i * 3 + c] * scale);
  const closed = createShade(solid);
  const dark = ([x, y, z], [nx, ny, nz]) => closed(x * scale, y * scale, z * scale, nx, ny, nz);
  const steps = [["", near, 0.012], ["-far", far, 0.09]].map(([suffix, triangles, error]) => [name + suffix, pack(data, hub, lighter(data, triangles, error), dark)]);
  const reach = [0, 0];
  for (let i = 0; i < data.position.length; i += 3) for (const [k, c] of [[0, 0], [1, 2]]) reach[k] = Math.max(reach[k], Math.abs(data.position[i + c]));
  const note = `${steps.map(([n, s]) => `${n} ${s.i.length / 3}`).join(", ")} | half ${reach.map((v) => v.toFixed(2)).join(" x ")} | ${wheels.map((w) => `${w.x.toFixed(2)}/${w.z.toFixed(2)} r${w.r.toFixed(3)}`).join(" ")}`;
  return { steps, note };
}

/** Five at a time, each on its own processor core. */
export async function buildVehicles(io, output) {
  const work = [
    ...CARS.map((name) => ({ name, near: name === "coupe" ? 26000 : /^(kelud|kutilang|brantas)$/.test(name) ? 15000 : 11000, far: 1700, scale: 1.6 })),
    ...BIKES.map((name) => ({ name, near: name === "roadster" ? 20000 : 11000, far: 1300, scale: 2.6 })),
    ...RIDERS.map((name) => ({ name: `rider-${name}`, near: 5200, far: 700, scale: 2.6, under: name.split("-")[0] })),
  ].filter(({ name }) => existsSync(`${FROM}/${name}.glb`) || console.log(`missing ${name}`));
  const results = [];
  let next = 0;
  await Promise.all(Array.from({ length: 5 }, async () => {
    while (next < work.length) {
      const k = next++;
      results[k] = await new Promise((done, fail) => {
        const worker = new Worker(new URL("./vehicles.worker.mjs", import.meta.url), { workerData: work[k] });
        worker.once("message", done);
        worker.once("error", fail);
      });
    }
  }));
  const target = new Document().setLogger(new Logger(Logger.Verbosity.ERROR));
  const buffer = target.createBuffer();
  const scene = target.createScene();
  const accessor = (type, values) => target.createAccessor().setBuffer(buffer).setType(type).setArray(values);
  for (const { steps, note } of results) {
    console.log(note);
    for (const [name, { p, n, c, f, h, i }] of steps) {
      const primitive = target
        .createPrimitive()
        .setAttribute("POSITION", accessor("VEC3", p))
        .setAttribute("NORMAL", accessor("VEC3", n))
        .setAttribute("COLOR_0", accessor("VEC4", c))
        .setAttribute("TEXCOORD_0", accessor("VEC2", f))
        .setAttribute("_HUB", accessor("VEC2", h))
        .setIndices(accessor("SCALAR", i));
      scene.addChild(target.createNode(name).setMesh(target.createMesh(name).addPrimitive(primitive)));
    }
  }
  await target.transform(prune({ keepAttributes: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: "medium", quantizeTexcoord: 14 }));
  await io.write(output, target);
  console.log(`${output} ${(statSync(output).size / 1024).toFixed(0)} KB`);
}
