// Houses and vehicles for phones: without their fullest shape, which a phone's small screen only
// shows from close by. An iPhone shuts a page that unpacks all of it at once.
//   node scripts/phone-models.mjs   (after scripts/lod.mjs)
import { Logger, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import { statSync } from "node:fs";

await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });

for (const name of ["places", "kampung", "vehicles"]) {
  const doc = (await io.read(`public/models/${name}.glb`)).setLogger(new Logger(Logger.Verbosity.ERROR));
  const root = doc.getRoot();
  const buffer = root.listBuffers()[0];
  const groups = new Map();
  for (const mesh of root.listMeshes()) for (const part of mesh.listPrimitives()) {
    const { of, lod } = part.getExtras();
    // Such as "-far", drawn for the distance and light already.
    if (!of) continue;
    groups.set(of, Object.assign(groups.get(of) ?? [], { [lod]: part }));
  }
  if (![...groups.values()].some((copies) => copies.length > 1)) throw new Error(`${name} has no lighter copies yet: run scripts/lod.mjs first`);
  let [before, after] = [0, 0];
  for (const [of, [full, ...lighter]] of groups) {
    // Only the corners these copies still use, in the order they use them.
    const place = new Map();
    for (const part of lighter) {
      const index = part.getIndices().getArray().map((corner) => {
        if (!place.has(corner)) place.set(corner, place.size);
        return place.get(corner);
      });
      part.setIndices(doc.createAccessor().setBuffer(buffer).setType("SCALAR").setArray(index));
    }
    const corners = [...place.keys()];
    for (const key of full.listSemantics()) {
      const from = full.getAttribute(key);
      const [size, all] = [from.getElementSize(), from.getArray()];
      const few = new all.constructor(corners.length * size);
      corners.forEach((corner, i) => few.set(all.subarray(corner * size, (corner + 1) * size), i * size));
      const own = doc.createAccessor().setBuffer(buffer).setType(from.getType()).setNormalized(from.getNormalized()).setArray(few);
      for (const part of lighter) part.setAttribute(key, own);
    }
    before += full.getAttribute("POSITION").getCount();
    after += corners.length;
    if (lighter.length === 1) {
      // Known by its name, so the light one takes the place of the full one.
      full.setIndices(lighter[0].getIndices());
      for (const key of full.listSemantics()) full.setAttribute(key, lighter[0].getAttribute(key));
      lighter[0].dispose();
      continue;
    }
    lighter.forEach((part, lod) => part.setExtras({ of, lod }));
    full.dispose();
  }
  for (const mesh of root.listMeshes()) if (!mesh.listPrimitives().length) mesh.dispose();
  for (const node of root.listNodes()) if (node.getName().includes("~") && !node.getMesh()) node.dispose();
  for (const accessor of root.listAccessors()) if (accessor.listParents().every((parent) => parent === root)) accessor.dispose();
  const path = `public/models/${name}-phone.glb`;
  await io.write(path, doc);
  const mb = (file) => (statSync(file).size / 1e6).toFixed(1);
  console.log(name, `corners ${Math.round(before / 1000)}k → ${Math.round(after / 1000)}k, ${mb(`public/models/${name}.glb`)} → ${mb(path)} MB`);
}
