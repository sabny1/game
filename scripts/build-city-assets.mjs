// Turns the CC0 scans into the compact files the city loads.
//
//   npm run assets:fetch && npm run assets:city
//
// Everything is simplified, and textures become WebP.
import { execFileSync } from "node:child_process";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
  dedup,
  meshopt,
  prune,
  simplifyPrimitive,
  textureCompress,
  weld,
} from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { createShade, shadeAll, split } from "./shade.mjs";
import { buildVehicles } from "./vehicles.mjs";

const SCANS = "assets/source/polyhaven";
const MODELS = "public/models";
const TEXTURES = "public/textures";
mkdirSync(MODELS, { recursive: true });
mkdirSync(TEXTURES, { recursive: true });

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder });
const size = (path) => `${path} ${(statSync(path).size / 1024).toFixed(0)} KB`;

// ---- Small street models ----

async function buildProp(id, output, ratio, textureSize, drop = []) {
  const document = await io.read(`${SCANS}/${id}/${id}.gltf`);
  for (const node of document.getRoot().listNodes()) {
    if (drop.includes(node.getName())) node.dispose();
  }
  await document.transform(prune(), weld());
  for (const mesh of document.getRoot().listMeshes()) {
    for (const primitive of mesh.listPrimitives()) {
      simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ratio, error: 0.02 });
    }
  }
  await document.transform(
    prune(),
    textureCompress({ encoder: sharp, targetFormat: "webp", quality: 80, resize: [textureSize, textureSize] }),
    meshopt({ encoder: MeshoptEncoder, level: "medium" }),
  );
  await io.write(`${MODELS}/${output}.glb`, document);
  console.log(size(`${MODELS}/${output}.glb`));
}

// ---- Tiling surfaces ----

async function buildSurface(id, output, pixels = 1024) {
  for (const [map, suffix, quality] of [
    ["Diffuse", "colour", 82],
    ["nor_gl", "normal", 88],
    ["arm", "arm", 78],
  ]) {
    const path = `${TEXTURES}/${output}-${suffix}.webp`;
    await sharp(`${SCANS}/${id}/${map}.jpg`).resize(pixels).webp({ quality }).toFile(path);
    console.log(size(path));
  }
}

// ---- Vehicles and people, modelled by scripts/blender ----

/**
 * Rewrites a model as one mesh that needs a single draw call. Colour goes into
 * the vertices. The texture coordinate carries the finish instead:
 *   x = roughness, y = metalness + 2 if it glows, + 4 if it takes the owner's paint
 */
async function buildActors(sources, output, distant) {
  const { Document } = await import("@gltf-transform/core");
  const target = new Document();
  const buffer = target.createBuffer();
  const scene = target.createScene();
  const report = [];
  for (const source of sources) {
    const document = await io.read(source);
    for (const node of document.getRoot().listNodes()) {
      const mesh = node.getMesh();
      if (!mesh) continue;
      const data = { position: [], normal: [], colour: [], finish: [], index: [] };
      for (const primitive of mesh.listPrimitives()) {
        const material = primitive.getMaterial();
        const name = material.getName();
        if (distant?.hide?.test(name)) continue;
        const [red, green, blue] = distant?.paint?.[name] ?? material.getBaseColorFactor();
        const kind = name === "paint" ? 4 : name === "headlight" || name === "taillight" ? 2 : 0;
        const position = primitive.getAttribute("POSITION");
        const normal = primitive.getAttribute("NORMAL");
        const start = data.position.length / 3;
        const v = [];
        for (let i = 0; i < position.getCount(); i++) {
          data.position.push(...position.getElement(i, v));
          data.normal.push(...normal.getElement(i, v));
          data.colour.push(red, green, blue);
          data.finish.push(material.getRoughnessFactor(), material.getMetallicFactor() * 0.99 + kind);
        }
        for (const i of primitive.getIndices().getArray()) data.index.push(start + i);
      }
      const accessor = (type, values) => target.createAccessor().setBuffer(buffer).setType(type).setArray(values);
      const build = (name, simplify) => {
        const primitive = target
          .createPrimitive()
          .setAttribute("POSITION", accessor("VEC3", new Float32Array(data.position)))
          .setAttribute("NORMAL", accessor("VEC3", new Float32Array(data.normal)))
          .setAttribute("COLOR_0", accessor("VEC3", new Float32Array(data.colour)))
          .setAttribute("TEXCOORD_0", accessor("VEC2", new Float32Array(data.finish)))
          .setIndices(accessor("SCALAR", new Uint32Array(data.index)));
        if (simplify) simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ...simplify });
        scene.addChild(target.createNode(name).setMesh(target.createMesh(name).addPrimitive(primitive)));
        report.push(`${name} ${primitive.getIndices().getCount() / 3}`);
      };
      if (!distant?.apart?.test(node.getName())) build(node.getName(), distant?.near);
      if (distant) build(`${node.getName()}-far`, distant.far);
    }
  }
  await target.transform(prune({ keepAttributes: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: "medium", quantizeTexcoord: 14 }));
  await io.write(`${MODELS}/${output}.glb`, target);
  console.log(report.join(", "));
  console.log(size(`${MODELS}/${output}.glb`));
}

/** For every pixel the nearest one that belongs to a piece of cloth. Without it the empty space between the pieces shows as specks along the seams. */
function nearestCovered(colours, size) {
  const from = new Int32Array(size * size).fill(-1);
  const covered = (i) => colours[i * 3] + colours[i * 3 + 1] + colours[i * 3 + 2] > 6;
  const queue = [];
  for (let y = 1; y < size - 1; y++)
    for (let x = 1; x < size - 1; x++) {
      const i = y * size + x;
      // The rim itself is already mixed with what is next to it.
      if (!covered(i) || !covered(i - 1) || !covered(i + 1) || !covered(i - size) || !covered(i + size)) continue;
      from[i] = i;
      queue.push(i);
    }
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    const x = i % size;
    for (const next of [x > 0 ? i - 1 : -1, x < size - 1 ? i + 1 : -1, i - size, i + size]) {
      if (next < 0 || next >= from.length || from[next] >= 0) continue;
      from[next] = from[i];
      queue.push(next);
    }
  }
  return from;
}

/**
 * The shirts are knitted shut between the sleeves and the ribs, so a raised arm would
 * pull a wing out of them. Below the armpit every spot becomes either sleeve or body,
 * and the cloth between the two is given to both: together at rest, apart when the arm
 * goes up. The hem keeps to the hips: its share of the leg is written below zero, by
 * which the shader knows it.
 */
function cutSleeves(primitive) {
  const names = ["POSITION", "NORMAL", "TEXCOORD_0", "TEXCOORD_1"];
  const columns = Object.fromEntries(names.map((name) => {
    const from = primitive.getAttribute(name);
    return [name, Array.from({ length: from.getCount() }, (_, i) => from.getElement(i, []))];
  }));
  const { POSITION: p, TEXCOORD_1: w } = columns;
  const index = [...primitive.getIndices().getArray()];
  const count = p.length;
  // Corners in the same place are one spot, whatever their picture says.
  const spots = new Map();
  const parent = [];
  const spot = p.map((at) => {
    const key = at.map((v) => Math.round(v * 5000)).join();
    if (!spots.has(key)) parent.push(spots.size), spots.set(key, spots.size);
    return spots.get(key);
  });
  const root = (i) => (parent[i] === i ? i : (parent[i] = root(parent[i])));
  for (let t = 0; t < index.length; t += 3) for (const k of [1, 2]) parent[root(spot[index[t + k]])] = root(spot[index[t]]);
  // A shirt is a loose piece that reaches from the breast bone to both arms.
  const pieces = new Map();
  for (let i = 0; i < count; i++) {
    const piece = pieces.get(root(spot[i])) ?? { middle: 0, arms: 0 };
    pieces.set(root(spot[i]), piece);
    if (Math.abs(p[i][0]) < 0.07 && p[i][1] > 0.95 && p[i][1] < 1.32) piece.middle++;
    if (w[i][0] > 0.9) piece.arms++;
  }
  const isShirt = (i) => ((piece) => piece.middle > 3 && piece.arms > 7)(pieces.get(root(spot[i])));
  const soft = (a, b, x) => ((x = Math.max(0, Math.min(1, (x - a) / (b - a)))), x * x * (3 - 2 * x));
  const was = w.map(([arm, leg]) => [arm, leg]);
  const shirt = Array.from({ length: count }, (_, i) => isShirt(i));
  // Whoever carries a bag keeps that arm nearly still: all of it moves only a part of the way.
  const full = [-1, 1].map((side) => Math.max(...was.filter((_, i) => shirt[i] && p[i][0] * side > 0).map(([arm]) => arm)));
  const most = (i) => full[Number(p[i][0] > 0)];
  const give = (i, arm) => (w[i] = [arm, -was[i][1] * (1 - arm / most(i))]);
  for (let i = 0; i < count; i++) if (shirt[i]) give(i, was[i][0] + (Number(was[i][0] > most(i) / 2) * most(i) - was[i][0]) * (1 - soft(1.24, 1.33, p[i][1])));
  const copies = [new Map(), new Map()];
  const copy = (i, sleeve) => {
    const arm = sleeve * most(i);
    if (w[i][0] === arm) return i;
    if (!copies[sleeve].has(i)) {
      for (const name of names) columns[name].push([...columns[name][i]]);
      const at = p.length - 1;
      w[at] = [arm, -was[i][1] * (1 - sleeve)];
      copies[sleeve].set(i, at);
    }
    return copies[sleeve].get(i);
  };
  let both = 0;
  for (let t = 0, end = index.length; t < end; t += 3) {
    const corners = index.slice(t, t + 3);
    if (!shirt[corners[0]] || corners.some((i) => p[i][1] > 1.3)) continue;
    const arms = corners.map((i) => w[i][0]);
    if (Math.max(...arms) - Math.min(...arms) < 0.4 * most(corners[0])) continue;
    both++;
    corners.forEach((i, k) => (index[t + k] = copy(i, 0)));
    index.push(...corners.map((i) => copy(i, 1)));
  }
  console.log("  cloth", shirt.filter(Boolean).length, "of", count, "shared", both);
  for (const name of names) primitive.getAttribute(name).setNormalized(false).setArray(new Float32Array(columns[name].flat()));
  primitive.getIndices().setArray(new Uint32Array(index));
}

/**
 * The townspeople from scripts/blender/students.py. Each has one picture with
 * colour (how much the shirt takes its owner's colour is in the alpha channel)
 * and one with the surface: folds in red and green, roughness in blue.
 * The second texture coordinate says how much a spot swings with arm and leg.
 */
async function buildPeople(names, output, { drape = false, far = { ratio: 0.14, error: 0.03 }, rack = [], level = "medium", label = (name) => name } = {}) {
  const { Document } = await import("@gltf-transform/core");
  const target = new Document();
  const buffer = target.createBuffer();
  const scene = target.createScene();
  const report = [];
  for (const name of names) {
    const file = (kind) => `${ACTORS}/students/${name}-${kind}.png`;
    const raw = { width: 1024, height: 1024 };
    const read = (kind) => sharp(file(kind)).removeAlpha().toColourspace("srgb").resize(1024).raw().toBuffer();
    const [colours, tints, surfaces] = await Promise.all([read("colour"), read("tint"), read("surface")]);
    const from = nearestCovered(colours, 1024);
    const dyed = Buffer.alloc(1024 * 1024 * 4);
    const folds = Buffer.alloc(1024 * 1024 * 3);
    for (let i = 0; i < from.length; i++) {
      const at = from[i] * 3;
      for (let k = 0; k < 3; k++) {
        dyed[i * 4 + k] = colours[at + k];
        folds[i * 3 + k] = surfaces[at + k];
      }
      // WebP forgets the colour where alpha is zero.
      dyed[i * 4 + 3] = 51 + tints[at] * 0.8;
    }
    const colour = await sharp(dyed, { raw: { ...raw, channels: 4 } }).webp({ quality: 84, alphaQuality: 80 }).toBuffer();
    const surface = await sharp(folds, { raw: { ...raw, channels: 3 } }).webp({ quality: 84 }).toBuffer();
    const picture = (kind, image) => target.createTexture(`${name}-${kind}`).setImage(new Uint8Array(image)).setMimeType("image/webp");
    const material = target.createMaterial(name).setBaseColorTexture(picture("colour", colour)).setNormalTexture(picture("surface", surface)).setDoubleSided(true);
    target.createExtension(ALL_EXTENSIONS.find((e) => e.EXTENSION_NAME === "EXT_texture_webp")).setRequired(true);
    const load = async (file) => {
      const source = await io.read(`${ACTORS}/students/${file}.glb`);
      await source.transform(weld());
      return source.getRoot().listMeshes()[0].listPrimitives()[0];
    };
    const build = (label, from, simplify) => {
      const primitive = target.createPrimitive().setMaterial(material);
      const copy = (accessor) => target.createAccessor().setBuffer(buffer).setType(accessor.getType()).setArray(accessor.getArray().slice()).setNormalized(accessor.getNormalized());
      for (const key of ["POSITION", "NORMAL", "TEXCOORD_0", "TEXCOORD_1"]) primitive.setAttribute(key, copy(from.getAttribute(key)));
      primitive.setIndices(copy(from.getIndices()));
      if (simplify) simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ...simplify });
      scene.addChild(target.createNode(label).setMesh(target.createMesh(label).addPrimitive(primitive)));
      report.push(`${label} ${primitive.getIndices().getCount() / 3}`);
    };
    const whole = await load(name);
    if (drape) cutSleeves(whole);
    build(label(name), whole);
    if (far) build(`${name}-far`, whole, far);
    // The same cloth without a person in it, for the hangers.
    if (rack.includes(name)) build(`${name}-rack`, await load(`${name}-rack`), { ratio: 0.5, error: 0.02 });
  }
  await target.transform(prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level, quantizeTexcoord: 14 }));
  await io.write(`${MODELS}/${output}.glb`, target);
  console.log(report.join(", "));
  console.log(size(`${MODELS}/${output}.glb`));
}

const ACTORS = "assets/build";
const WARDROBE = ["boxy", "overshirt", "sweater", "baggy"];
const PEOPLE = ["raka", "bima", "dito", "nadia", "sari", "kiki", "slamet", "yati", "joko", "putri", "eko", "rangga", "dewi", "ahmad", "lina", "tono", "wati", "yusuf"];
/** Shade in the folds of every facade piece, as if the same piece stood at both sides of it. */
async function shadeKit(document) {
  const buffer = document.getRoot().listBuffers()[0];
  for (const node of document.getRoot().listNodes()) {
    if (!node.getMesh()) continue;
    const lists = node.getMesh().listPrimitives().map((primitive) => {
      const [position, normal, index] = [primitive.getAttribute("POSITION"), primitive.getAttribute("NORMAL"), primitive.getIndices().getArray()];
      const corners = [...index].flatMap((i) => [...position.getElement(i, []), ...normal.getElement(i, [])]);
      return { primitive, corners: primitive.getMaterial().getName() === "plaster" ? split(corners, 6, 1.1) : corners };
    });
    const solid = [];
    for (const { corners } of lists) for (const aside of [-3, 0, 3]) for (let i = 0; i < corners.length; i += 6) solid.push(corners[i] + aside, corners[i + 1] + 50, corners[i + 2]);
    const closed = createShade(solid);
    for (const { primitive, corners } of lists) {
      const count = corners.length / 6;
      const pick = (from) => new Float32Array(Array.from({ length: count }, (_, i) => corners.slice(i * 6 + from, i * 6 + from + 3)).flat());
      const shut = Float32Array.from({ length: count }, (_, i) => closed(corners[i * 6], corners[i * 6 + 1] + 50, corners[i * 6 + 2], ...corners.slice(i * 6 + 3, i * 6 + 6)));
      const attribute = (type, values) => document.createAccessor().setBuffer(buffer).setType(type).setArray(values);
      primitive.setAttribute("POSITION", attribute("VEC3", pick(0))).setAttribute("NORMAL", attribute("VEC3", pick(3))).setAttribute("_SHUT", attribute("SCALAR", shut)).setIndices(attribute("SCALAR", Uint32Array.from({ length: count }, (_, i) => i)));
    }
  }
  await document.transform(weld());
}

/** Landmarks, palms and facades from scripts/blender/malang.py, and the buildings you can enter: home.py, cafe.py and distro.py. */
const ROOMS = /home|cafe|distro/;
/** What is behind the front doors of the houses for sale, from interiors.py. */
async function buildInteriors() {
  for (const name of ["house-small", "house-family", "house-tall"]) {
    const document = await io.read(`${ACTORS}/interiors/${name}.glb`);
    await document.transform(dedup(), weld());
    for (const mesh of document.getRoot().listMeshes()) {
      for (const primitive of mesh.listPrimitives()) simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ratio: 0.5, error: 0.0004 });
    }
    await document.transform(prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
    await io.write(`${MODELS}/${name}.glb`, document);
    console.log(size(`${MODELS}/${name}.glb`));
  }
}
async function buildLandmarks() {
  for (const [source, output] of [["landmarks", "malang"], ["facades", "facades"], ["home", "home"], ["cafe", "cafe"], ["distro", "distro"]]) {
    const document = await io.read(`${ACTORS}/${ROOMS.test(source) ? source : "malang"}/${source}.glb`);
    await document.transform(dedup(), weld());
    // Cups, chairs and leaves are modelled finer than anyone can see in the game.
    if (ROOMS.test(source)) {
      for (const mesh of document.getRoot().listMeshes()) {
        for (const primitive of mesh.listPrimitives()) simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ratio: 0.5, error: 0.0004 });
      }
    }
    if (source === "facades") await shadeKit(document);
    await document.transform(prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
    await io.write(`${MODELS}/${output}.glb`, document);
    console.log(size(`${MODELS}/${output}.glb`));
  }
}

/**
 * The real houses around the Tugu and along Kayutangan, from ring.py and row.py. Their many
 * paints move into the vertices, so each piece of town takes three draw calls at most:
 * walls, roofs, and whatever shines. Alpha says how: 1 is dark glass, 0 is a lamp.
 */
async function buildPlaces(files, out) {
  const target = new Document();
  const buffer = target.createBuffer();
  const scene = target.createScene();
  const kinds = ["wall", "roof", "shine", "small", "fresh", "small-fresh"];
  const materials = Object.fromEntries(kinds.map((name) => [name, target.createMaterial(name)]));
  let seed = 7;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const nodes = [];
  /** Corners of everything, to see what shades what. */
  const solid = [];
  for (const file of files) {
    const source = await io.read(`${ACTORS}/ring/${file}.glb`);
    for (const node of source.getRoot().listNodes()) {
      if (!node.getMesh()) continue;
      // Ten numbers for every corner: place, direction and colour.
      const parts = {};
      for (const primitive of node.getMesh().listPrimitives()) {
        const material = primitive.getMaterial();
        const name = material.getName();
        const kind = name.startsWith("roof") ? "roof" : /^(glass|room|bulb)/.test(name) ? "shine" : "wall";
        const [r, g, b] = material.getBaseColorFactor();
        const [position, normal, index] = [primitive.getAttribute("POSITION").getArray(), primitive.getAttribute("NORMAL").getArray(), primitive.getIndices().getArray()];
        const plain = name === "bulb" ? 0 : name.startsWith("room") ? 0.12 : name === "glass-shop" ? 0.45 : 1;
        for (let i = 0; i < index.length; i += 3) {
          // Somebody is home behind a few of the windows. Each window is two triangles.
          const alpha = name === "glass" || name === "glass-blue" ? (i % 6 ? parts.last : (parts.last = chance() < 0.3 ? 0.5 : 1)) : plain;
          const corners = [0, 1, 2].map((k) => [...position.subarray(index[i + k] * 3, index[i + k] * 3 + 3), ...normal.subarray(index[i + k] * 3, index[i + k] * 3 + 3), r, g, b, alpha]);
          for (const corner of corners) solid.push(corner[0], corner[1], corner[2]);
          const long = Math.max(...corners.map((c, k) => Math.hypot(...[0, 1, 2].map((d) => c[d] - corners[(k + 1) % 3][d]))));
          // Pipes, sills and slats: too small to see from the far end of the street.
          const small = kind === "wall" && long < 0.7;
          const list = (parts[small ? "small" : kind] ??= []);
          for (const corner of corners) list.push(...corner);
        }
      }
      delete parts.last;
      // Along the avenue walls are kept in good paint; the old row on Slamet Riyadi is not.
      if (file === "avenue" && !["avenue-old", "avenue-site"].includes(node.getName())) {
        for (const [from, to] of [["wall", "fresh"], ["small", "small-fresh"]]) if (parts[from]) [parts[to], parts[from]] = [parts[from], undefined];
      }
      nodes.push([node.getName(), parts]);
    }
  }
  for (const [name, parts] of nodes) for (const kind of ["wall", "fresh"]) if (parts[kind]) parts[kind] = split(parts[kind], 10, name === "stadium" ? 5 : 2.3);
  const every = nodes.flatMap(([, parts]) => kinds.flatMap((kind) => parts[kind] ? [parts[kind]] : []));
  const spots = new Float32Array(every.reduce((sum, list) => sum + (list.length / 10) * 6, 0));
  let at = 0;
  for (const list of every) for (let i = 0; i < list.length; i += 10) for (let k = 0; k < 6; k++) spots[at++] = list[i + k];
  const closed = await shadeAll(solid, spots);
  at = 0;
  for (const [name, parts] of nodes) {
    const mesh = target.createMesh(name);
    for (const kind of kinds) {
      if (!parts[kind]) continue;
      const list = parts[kind];
      const count = list.length / 10;
      const [position, normal, colour, shut] = [new Float32Array(count * 3), new Float32Array(count * 3), new Float32Array(count * 4), new Float32Array(count)];
      for (let i = 0; i < count; i++) {
        const c = list.slice(i * 10, i * 10 + 10);
        position.set(c.slice(0, 3), i * 3);
        normal.set(c.slice(3, 6), i * 3);
        shut[i] = closed[at++] * (kind === "shine" && c[9] !== 0.12 ? 0 : 1);
        // Rooms are lit by their own lamps, so their corners get dark in the paint itself.
        const dim = kind === "shine" ? 1 - shut[i] * 0.55 : 1;
        colour.set([c[6] * dim, c[7] * dim, c[8] * dim, c[9]], i * 4);
      }
      const attribute = (type, values) => target.createAccessor().setBuffer(buffer).setType(type).setArray(values);
      mesh.addPrimitive(
        target.createPrimitive().setMaterial(materials[kind]).setIndices(attribute("SCALAR", Uint32Array.from({ length: count }, (_, i) => i)))
          .setAttribute("POSITION", attribute("VEC3", position)).setAttribute("NORMAL", attribute("VEC3", normal)).setAttribute("COLOR_0", attribute("VEC4", colour))
          .setAttribute("_SHUT", attribute("SCALAR", shut)),
      );
    }
    console.log(name, mesh.listPrimitives().map((p) => `${p.getMaterial().getName()} ${p.getIndices().getCount() / 3}`).join(", "));
    scene.addChild(target.createNode(name).setMesh(mesh));
  }
  await target.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: "medium", quantizePosition: 16, quantizeGeneric: 8 }));
  await io.write(`${MODELS}/${out}.glb`, target);
  console.log(size(`${MODELS}/${out}.glb`));
}

/** A model that keeps its materials by name, for a scene that knows what to do with them. */
async function buildNamed(from, to, simplify, only, lighter) {
  const document = await io.read(`${ACTORS}/${from}`);
  if (only) for (const node of document.getRoot().listNodes()) if (!only.test(node.getName())) node.dispose();
  await document.transform(dedup(), weld());
  for (const mesh of document.getRoot().listMeshes()) for (const primitive of mesh.listPrimitives()) simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ...(typeof simplify === "function" ? simplify(mesh.getName()) : simplify) });
  // The same again with fewer corners, under another name, for things that stand about by the hundred.
  if (lighter)
    for (const node of document.getRoot().listNodes().filter((node) => node.getMesh() && lighter.of.test(node.getName()))) {
      const mesh = document.createMesh(`${node.getName()}-${lighter.name}`);
      for (const primitive of node.getMesh().listPrimitives()) {
        const copy = primitive.clone().setIndices(primitive.getIndices().clone());
        simplifyPrimitive(copy, { simplifier: MeshoptSimplifier, ratio: lighter.ratio, error: lighter.error });
        mesh.addPrimitive(copy);
      }
      document.getRoot().listScenes()[0].addChild(document.createNode(mesh.getName()).setMesh(mesh));
    }
  await document.transform(prune({ keepAttributes: true }), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  await io.write(`${MODELS}/${to}`, document);
  const triangles = (mesh) => mesh.listPrimitives().reduce((sum, p) => sum + p.getIndices().getCount() / 3, 0);
  console.log(size(`${MODELS}/${to}`), document.getRoot().listMeshes().map((m) => `${m.getName()} ${triangles(m)}`).join(", "));
}

/** The museum, from scripts/blender/museum.py. Loaded only on the way there. */
async function buildMuseum() {
  const plan = { walls: [], boxes: [], panes: [] };
  await Promise.all(
    ["yard", "floor1", "floor2", "floor3"].map(async (piece) => {
      const document = await io.read(`${ACTORS}/museum/${piece}.glb`);
      await document.transform(dedup(), weld());
      for (const mesh of document.getRoot().listMeshes())
        for (const primitive of mesh.listPrimitives()) simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ratio: 0.25, error: 0.0003 });
      await document.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
      await io.write(`${MODELS}/museum-${piece}.glb`, document);
      console.log(size(`${MODELS}/museum-${piece}.glb`));
      const part = JSON.parse(readFileSync(`${ACTORS}/museum/${piece}.json`, "utf8"));
      for (const key of Object.keys(plan)) plan[key].push(...part[key]);
    }),
  );
  // Walls and boxes to walk around, as the model has them.
  writeFileSync("src/game/museum-plan.json", JSON.stringify(plan));
}

const jobs = {
  museum: buildMuseum,
  malang: buildLandmarks,
  interiors: buildInteriors,
  places: () => buildPlaces(["ring", "row", "avenue"], "places"),
  // From scripts/blender/workshop.py, for the missions.
  workshop: () => buildNamed("workshop/workshop.glb", "workshop.glb", { ratio: 0.45, error: 0.0004 }),
  kampung: () => buildPlaces(["kampung"], "kampung"),
  actors: async () => {
    await buildVehicles(io, `${MODELS}/vehicles.glb`);
    execFileSync(process.execPath, ["scripts/lod.mjs", "vehicles"], { stdio: "inherit" });
  },
  kayutangan: () => buildActors([`${ACTORS}/kayutangan/kayutangan.glb`], "kayutangan", { near: { ratio: 1, error: 0.0001 }, far: { ratio: 0.16, error: 0.03 } }),
  gardens: () => buildActors([`${ACTORS}/gardens/gardens.glb`], "gardens", { near: { ratio: 1, error: 0.0001 }, far: { ratio: 0.2, error: 0.03 } }),
  station: () =>
    Promise.all([
      buildActors([`${ACTORS}/station/station.glb`], "station", { near: { ratio: 1, error: 0.0001 }, far: { ratio: 0.1, error: 0.04 }, apart: /petrol|battery|fridge/, hide: /^ceiling$/, paint: { "roof-core": [0.5, 0.495, 0.475] } }),
      buildNamed("station/station.glb", "station-near.glb", { ratio: 0.6, error: 0.0002 }, /petrol|battery|fridge/),
    ]),
  goods: () => buildNamed("goods/goods.glb", "goods.glb", (name) => (/^(tempe|cassava|rings|peanuts|noodles)-fill/.test(name) ? { ratio: 0.16, error: 0.02 } : { ratio: 0.5, error: 0.002 }), null, { of: /^[a-z]+$/, name: "shelf", ratio: 0.16, error: 0.02 }),
  life: () => buildActors([`${ACTORS}/life/life.glb`], "life", { near: { ratio: 1, error: 0.0001 }, far: { ratio: 0.2, error: 0.03 } }),
  townsfolk: () => buildPeople(PEOPLE, "townsfolk", { drape: true }),
  people: () => Promise.all([jobs.townsfolk(), buildPeople(["barista"], "cast"), buildPeople(["self", "own-top", "own-bottom"], "player", { far: null }), buildPeople(WARDROBE, "wardrobe", { far: null, rack: WARDROBE })]),
  // The two you can choose, from scripts/blender/mains.py, with the same three pieces as player.glb.
  mains: () => Promise.all(["man", "woman"].map((who) => buildPeople([`${who}-self`, `${who}-top`, `${who}-bottom`], `player-${who}`, { far: null, label: (name) => ({ self: "self", top: "own-top", bottom: "own-bottom" })[name.split("-")[1]] }))),
  // Their pictures on the choice screen.
  cards: () =>
    Promise.all(
      ["man", "woman"].map((who) => sharp(`${ACTORS}/students/${who}-card.png`).extract({ left: 45, top: 100, width: 630, height: 840 }).resize(480, 640).modulate({ brightness: 1.18 }).webp({ quality: 86, alphaQuality: 90 }).toFile(`public/characters/${who}.webp`)),
    ),
  props: () => buildProp("street_lamp_01", "street-lamp", 0.035, 512),
  surfaces: () =>
    Promise.all([
      buildSurface("asphalt_02", "asphalt"),
      buildSurface("concrete_pavers", "pavers"),
      buildSurface("white_plaster_02", "plaster"),
      buildSurface("worn_plaster_wall", "worn"),
      buildSurface("concrete_wall_008", "concrete", 512),
      buildSurface("painted_metal_shutter", "metal", 512),
    ]),
};
if (!existsSync(SCANS)) throw new Error("Run npm run assets:fetch first.");
for (const name of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(jobs)) await jobs[name]();
