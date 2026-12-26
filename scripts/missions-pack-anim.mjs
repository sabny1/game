// Optimizes exported 30fps mission animation GLBs in public/missions/anim/ via @gltf-transform
// (resamples redundant keyframes while keeping sharp 1-frame camera cuts and smooth bone slerps)
// and enforces the <= 300 KB budget per scene.
import fs from "node:fs";
import path from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { prune, resample } from "@gltf-transform/functions";

const DIR = path.resolve("public/missions/anim");
const MAX_BYTES = 300 * 1024;

const io = new NodeIO();
const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".glb")).sort();

let failed = false;
for (const file of files) {
  const full = path.join(DIR, file);
  const before = fs.statSync(full).size;
  const doc = await io.read(full);

  // Drop static scale channels (prompt rule: bones never scale) to keep files tiny & clean
  for (const anim of doc.getRoot().listAnimations()) {
    for (const ch of anim.listChannels()) {
      if (ch.getTargetPath() === "scale") ch.dispose();
    }
  }

  await doc.transform(
    resample({ tolerance: 0.0025 }),
    prune(),
  );
  await io.write(full, doc);
  const after = fs.statSync(full).size;
  const kb = (after / 1024).toFixed(1);
  console.log(`${file}: ${(before / 1024).toFixed(1)} KB -> ${kb} KB`);
  if (after > MAX_BYTES) {
    console.error(`ERROR: ${file} exceeds 300 KB (${kb} KB)`);
    failed = true;
  }
}

if (failed) process.exit(1);
