// Downloads the CC0 scans listed in assets/polyhaven.json (about 206 MB).
//
//   npm run assets:fetch
//
// Only needed to rebuild public/. Files are checked against their MD5 and kept
// out of git; the game ships the compressed versions.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const TARGET = "assets/source/polyhaven";
const manifest = JSON.parse(readFileSync("assets/polyhaven.json", "utf8"));
const md5 = (data) => createHash("md5").update(data).digest("hex");

async function fetchFile(asset, file) {
  const path = join(TARGET, asset, file.path);
  if (existsSync(path) && md5(readFileSync(path)) === file.md5) return;
  const response = await fetch(file.url, { headers: { "User-Agent": "asset-fetch/1.0" } });
  if (!response.ok) throw new Error(`${file.url}: HTTP ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (md5(data) !== file.md5) throw new Error(`${file.url}: checksum does not match`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
}

const queue = manifest.assets.flatMap(({ id, files }) => files.map((file) => [id, file]));
const count = queue.length;
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await fetchFile(...next);
  }),
);
console.log(`${count} files ready in ${TARGET}`);
