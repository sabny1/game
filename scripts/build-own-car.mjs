// The player's own coupe from scripts/blender/cabin.py and helmet from helmet.py, made light enough for the game.
//   node scripts/build-own-car.mjs
// Every part stays a mesh of its own, because doors, wheel, key and levers move.
import { Document, Logger, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, prune } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";
import { createShade } from "./shade.mjs";
import { hubs, lighter, pack, read } from "./vehicles.mjs";

const FROM = "assets/build/own-car/own-car.glb";
const HELMET = "assets/build/own-car/helmet.glb";
const TO = "public/models/own-car.glb";
/** Most triangles for each part, and how far a corner may move. */
const PARTS = {
  body: [24000, 0.008], cabin: [30000, 0.006], "door-r": [4200, 0.006], "door-l": [4200, 0.006],
  pane: [900, 0.004], "pane-r": [500, 0.004], "pane-l": [500, 0.004],
  helmet: [3600, 0.004],
  wheel: [7000, 0.004], key: [600, 0.02], ring: [1400, 0.02], gear: [900, 0.01], pull: [1000, 0.01],
};
/** Built around their own middle; these are not in the way of the light. */
const LOOSE = /helmet|wheel|key|ring|gear|pull/;
const SCALE = 1.6;

await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
const parts = [];
for (const name of Object.keys(PARTS)) parts.push([name, await read(io, name === "helmet" ? HELMET : FROM, name)]);

const solid = [];
for (const [name, data] of parts) if (!LOOSE.test(name) && !name.startsWith("pane")) for (const i of lighter(data, 9000, 0.03)) for (let c = 0; c < 3; c++) solid.push(data.position[i * 3 + c] * SCALE);
const closed = createShade(solid);
const dark = ([x, y, z], [nx, ny, nz]) => closed(x * SCALE, y * SCALE, z * SCALE, nx, ny, nz);

const target = new Document().setLogger(new Logger(Logger.Verbosity.ERROR));
const [buffer, scene] = [target.createBuffer(), target.createScene()];
const accessor = (type, values) => target.createAccessor().setBuffer(buffer).setType(type).setArray(values);
for (const [name, data] of parts) {
  const { hub } = name === "body" ? hubs(data) : { hub: new Float32Array((data.position.length / 3) * 2) };
  const [most, error] = PARTS[name];
  const { p, n, c, f, h, i } = pack(data, hub, lighter(data, most, error), LOOSE.test(name) ? () => 0.35 : dark);
  const primitive = target
    .createPrimitive()
    .setAttribute("POSITION", accessor("VEC3", p))
    .setAttribute("NORMAL", accessor("VEC3", n))
    .setAttribute("COLOR_0", accessor("VEC4", c))
    .setAttribute("TEXCOORD_0", accessor("VEC2", f))
    .setAttribute("_HUB", accessor("VEC2", h))
    .setIndices(accessor("SCALAR", i));
  scene.addChild(target.createNode(name).setMesh(target.createMesh(name).addPrimitive(primitive)));
  console.log(name, data.index.length / 3, "→", i.length / 3);
}
await target.transform(prune({ keepAttributes: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: "medium", quantizeTexcoord: 14, quantizePosition: 16 }));
await io.write(TO, target);
console.log(`${TO} ${(statSync(TO).size / 1024).toFixed(0)} KB`);
// Lighter copies for further away.
execFileSync(process.execPath, ["scripts/lod.mjs", "own-car"], { stdio: "inherit" });
