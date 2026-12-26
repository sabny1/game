// Packs what scripts/walls.py made for the game.
import { readFileSync, statSync } from "node:fs";
import sharp from "sharp";

const SIZE = 2048;
for (const [from, to, quality] of [["coat", "wall-coat", 84], ["relief", "wall-normal", 84]]) {
  const file = `public/textures/${to}.webp`;
  await sharp(readFileSync(`assets/build/walls/${from}.raw`), { raw: { width: SIZE, height: SIZE, channels: 3 } }).webp({ quality }).toFile(file);
  console.log(file, Math.round(statSync(file).size / 1024), "KB");
}
