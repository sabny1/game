// Packs the twigs that scripts/blender/twigs.py drew into two pictures without a see-through
// channel: one with colour, bled over the edges of the leaves so no dark rim shows, and
// one with the outline in green and the direction of each leaf in red and blue.
import { mkdirSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { meshopt, prune, weld } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";

const IN = "assets/build/foliage";
const what = process.argv[2] ?? "leaves";
if (what === "models") await models();
else if (what === "bark") await bark();
else await sheet(what);

/** The bushes and trees, packed small. */
async function models() {
  await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
  for (const name of ["foliage", "trees"]) {
    const document = await io.read(`${IN}/${name}.glb`);
    for (const material of document.getRoot().listMaterials()) material.setBaseColorTexture(null);
    await document.transform(prune({ keepAttributes: true }), weld(), meshopt({ encoder: MeshoptEncoder, level: "medium" }));
    await io.write(`public/models/${name}.glb`, document);
  }
}

/** Bark: a CC0 scan from Poly Haven for the old trees; the royal palm's ringed grey is ours. */
async function bark() {
  const scan = "assets/source/polyhaven/island_tree_01/textures/island_tree_01";
  // The branches' picture repeats without a seam; the trunk's does not. Old street trees
  // here are paler and greyer than the scan.
  const pale = sharp(`${scan}_branches_diff_1k.jpg`).resize(1024, 1024).modulate({ brightness: 1.25, saturation: 0.7 });
  await pale.clone().webp({ quality: 78 }).toFile("public/textures/bark-colour.webp");
  await pale.png().toFile(`${IN}/bark-colour.png`);
  await sharp(`${scan}_branches_nor_gl_1k.jpg`).resize(512, 512).webp({ quality: 80 }).toFile("public/textures/bark-normal.webp");
  const [w, h] = [256, 512];
  const wave = (x, y, a, b, c) => Math.sin((x / w) * 2 * Math.PI * a + (y / h) * 2 * Math.PI * b + c);
  const out = Buffer.alloc(w * h * 3);
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rings = Array.from({ length: 9 }, (_, k) => (k + 0.25 + random() * 0.5) / 9);
  const spots = Array.from({ length: 70 }, () => [random() * w, random() * h, 4 + random() * 16, random() < 0.5 ? 16 : -20]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = 150 + 9 * wave(x, y, 1, 2, 0.4) + 6 * wave(x, y, 3, -1, 2) + (random() - 0.5) * 16 + 5 * wave(x, y, 17, 0, 0);
      const at = y / h + 0.004 * wave(x, y, 2, 0, 1);
      for (const ring of rings) v -= 34 * Math.exp(-(((at - ring) * 190) ** 2)) - 9 * Math.exp(-(((at - ring - 0.012) * 90) ** 2));
      for (const [sx, sy, r, much] of spots) {
        const [dx, dy] = [Math.min(Math.abs(x - sx), w - Math.abs(x - sx)), Math.min(Math.abs(y - sy), h - Math.abs(y - sy))];
        const d = Math.hypot(dx, dy) / r;
        if (d < 1) v += much * (1 - d * d);
      }
      const i = (y * w + x) * 3;
      out[i] = v;
      out[i + 1] = v * 0.985;
      out[i + 2] = v * 0.93;
    }
  }
  const palm = sharp(out, { raw: { width: w, height: h, channels: 3 } });
  await palm.clone().webp({ quality: 80 }).toFile("public/textures/palm-colour.webp");
  await palm.png().toFile(`${IN}/palm-colour.png`);
}

async function sheet(bough) {
  const SIZE = 1024;
  const raw = (file) => sharp(file).resize(SIZE, SIZE, { kernel: "lanczos3" }).ensureAlpha().raw().toBuffer();
  const [colour, facing] = await Promise.all([raw(`${IN}/${bough}-drawn.png`), raw(`${IN}/${bough}-facing.png`)]);
  const count = SIZE * SIZE;
  let rgb = new Float32Array(count * 3);
  let filled = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    if (colour[i * 4 + 3] < 128) continue;
    filled[i] = 1;
    for (let k = 0; k < 3; k++) rgb[i * 3 + k] = colour[i * 4 + k];
  }
  const own = filled.slice();
  // Smaller copies of the picture blend in what lies between the leaves, so bleed far.
  for (let round = 0; round < 40; round++) {
    const next = filled.slice();
    const out = rgb.slice();
    for (let i = 0; i < count; i++) {
      if (filled[i]) continue;
      let n = 0;
      const sum = [0, 0, 0];
      for (const j of [i - 1, i + 1, i - SIZE, i + SIZE, i - SIZE - 1, i + SIZE + 1]) {
        if (j < 0 || j >= count || !filled[j]) continue;
        n++;
        for (let k = 0; k < 3; k++) sum[k] += rgb[j * 3 + k];
      }
      if (!n) continue;
      next[i] = 1;
      for (let k = 0; k < 3; k++) out[i * 3 + k] = sum[k] / n;
    }
    rgb = out;
    filled = next;
  }
  const mean = [0, 0, 0];
  let leaves = 0;
  for (let i = 0; i < count; i++) if (own[i]) for (let k = (leaves++, 0); k < 3; k++) mean[k] += rgb[i * 3 + k];
  const pictured = Buffer.alloc(count * 3);
  const skin = Buffer.alloc(count * 3);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) pictured[i * 3 + k] = filled[i] ? rgb[i * 3 + k] : mean[k] / leaves;
    skin[i * 3] = own[i] ? facing[i * 4] : 128;
    skin[i * 3 + 1] = colour[i * 4 + 3];
    skin[i * 3 + 2] = own[i] ? facing[i * 4 + 1] : 128;
  }
  mkdirSync("public/textures", { recursive: true });
  const picture = (data) => sharp(data, { raw: { width: SIZE, height: SIZE, channels: 3 } });
  await Promise.all([
    picture(pictured).png().toFile(`${IN}/${bough}-colour.png`), picture(skin).png().toFile(`${IN}/${bough}-skin.png`),
    picture(pictured).webp({ quality: 82 }).toFile(`public/textures/${bough}-colour.webp`), picture(skin).webp({ quality: 88, smartSubsample: true }).toFile(`public/textures/${bough}-skin.webp`),
  ]);
  console.log("leaves cover", (leaves / count).toFixed(2), "mean", mean.map((v) => Math.round(v / leaves)));
}
