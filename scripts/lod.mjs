// Gives every mesh of a model lighter copies for further away. They use the same corners, only
// fewer triangles, so the file hardly grows. No edge moves further than `errors` says, in metres:
// less than a dot on the screen at the distance where the copy takes over (src/game/lod.ts).
//   node scripts/lod.mjs            (after build-places.sh, build-kampung.sh or build-own-car.mjs)
import { Logger, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { statSync } from "node:fs";

const FILES = { places: [0.06, 0.22], kampung: [0.06, 0.22], "own-car": [0.009], vehicles: [0.012] };
/** Paint, chrome and lamps meet on the same smooth panel, so on these no colour may creep over its border. */
const PAINTED = new Set(["own-car", "vehicles"]);
/** How much a wrong colour, facing or shade weighs, in metres. */
const WEIGHTS = { NORMAL: 0.35, COLOR_0: 0.5, _SHUT: 0.25, TEXCOORD_0: 0.02, _HUB: 1 };

await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });

function floats(accessor) {
  const size = accessor.getElementSize();
  const out = new Float32Array(accessor.getCount() * size);
  const one = [];
  for (let i = 0; i < accessor.getCount(); i++) out.set(accessor.getElement(i, one).slice(0, size), i * size);
  return out;
}

/** Marks corners where two paints or two materials meet: 2 lets them slide along that line, not off it. */
function bordersOf(position, looks) {
  const marks = new Uint8Array(position.length / 3);
  const seen = new Map();
  for (let i = 0; i < marks.length; i++) {
    const at = [0, 1, 2].map((c) => Math.round(position[i * 3 + c] * 1e4)).join();
    const look = looks.map(({ size, values }) => Array.from({ length: Math.min(3, size) }, (_, c) => Math.round(values[i * size + c] * 50)).join()).join();
    const there = seen.get(at);
    if (!there) seen.set(at, { look, all: [i], border: false });
    else {
      there.all.push(i);
      there.border ||= there.look !== look;
    }
  }
  for (const { all, border } of seen.values()) if (border) for (const i of all) marks[i] = 2;
  return marks;
}

for (const [name, errors] of Object.entries(FILES)) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  const path = `public/models/${name}.glb`;
  const before = statSync(path).size;
  const doc = (await io.read(path)).setLogger(new Logger(Logger.Verbosity.ERROR));
  const root = doc.getRoot();
  const scene = root.listScenes()[0];
  // From an earlier run.
  for (const node of root.listNodes()) if (node.getName().includes("~")) {
    for (const part of node.getMesh()?.listPrimitives() ?? []) part.getIndices()?.dispose(), part.dispose();
    node.getMesh()?.dispose();
    node.dispose();
  }
  const buffer = root.listBuffers()[0];
  const sums = [0, ...errors.map(() => 0)];
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    // Some models already have a far version of their own.
    if (!mesh || node.getName().endsWith("-far")) continue;
    const scale = node.getWorldScale();
    mesh.listPrimitives().forEach((part, k) => {
      part.setExtras({ ...part.getExtras(), of: `${node.getName()}/${k}`, lod: 0 });
      const position = floats(part.getAttribute("POSITION")).map((v, i) => v * scale[i % 3]);
      const count = position.length / 3;
      const others = Object.entries(WEIGHTS).filter(([key]) => part.getAttribute(key)).map(([key, weight]) => ({ key, weight, size: part.getAttribute(key).getElementSize(), values: floats(part.getAttribute(key)) }));
      const stride = others.reduce((sum, { size }) => sum + size, 0);
      const mixed = new Float32Array(count * stride);
      let at = 0;
      for (const { size, values } of others) {
        for (let i = 0; i < count; i++) for (let c = 0; c < size; c++) mixed[i * stride + at + c] = values[i * size + c];
        at += size;
      }
      const borders = PAINTED.has(name) ? bordersOf(position, others.filter(({ key }) => /COLOR|TEXCOORD/.test(key))) : null;
      let index = Uint32Array.from(part.getIndices().getArray());
      sums[0] += index.length / 3;
      errors.forEach((error, l) => {
        const weights = others.flatMap(({ size, weight, key }) => Array.from({ length: size }, (_, c) => (PAINTED.has(name) && c < 3 && /COLOR|TEXCOORD/.test(key) ? 1 : weight * error * 6)));
        const [less] = MeshoptSimplifier.simplifyWithAttributes(index, position, 3, mixed, stride, weights, borders, 0, error, ["ErrorAbsolute", "Prune", "Permissive"]);
        sums[l + 1] += less.length / 3;
        index = less;
        // A copy with nothing left is one that is too small to see from there.
        const own = doc.createAccessor().setBuffer(buffer).setType("SCALAR").setArray(less.length ? Uint32Array.from(less) : new Uint32Array(3));
        const light = doc.createPrimitive().setIndices(own).setMaterial(part.getMaterial()).setExtras({ of: `${node.getName()}/${k}`, lod: l + 1 });
        for (const key of part.listSemantics()) light.setAttribute(key, part.getAttribute(key));
        scene.addChild(doc.createNode(`${node.getName()}~${l + 1}-${k}`).setMatrix(node.getWorldMatrix()).setMesh(doc.createMesh(`${node.getName()}~${l + 1}-${k}`).addPrimitive(light)));
      });
    });
  }
  await io.write(path, doc);
  console.log(name, sums.map((n) => `${Math.round(n / 1000)}k`).join(" → "), `${(before / 1e6).toFixed(1)} → ${(statSync(path).size / 1e6).toFixed(1)} MB`);
}
