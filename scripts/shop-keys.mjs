// Hands the two testnet shop keys on this computer to the server that staffs the shops
// (server/wrangler.shops.jsonc). They go straight to Cloudflare as secrets and are never shown.
//
//   node scripts/shop-keys.mjs
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { localKey } from "./lib.mjs";

const KEYS = { BARISTA_KEY: "merchant", SELLER_KEY: "toko-seller" };
// localKey would make a new key where none is, and that one would own no shop.
for (const name of Object.values(KEYS)) {
  if (existsSync(`.secrets/${name}.json`)) continue;
  console.error(`This computer has no key called ${name}, so it cannot staff the shop.`);
  process.exit(1);
}
const input = JSON.stringify(Object.fromEntries(Object.entries(KEYS).map(([secret, name]) => [secret, localKey(name).secret()])));
const { status } = spawnSync(process.execPath, ["node_modules/wrangler/bin/wrangler.js", "secret", "bulk", "-c", "wrangler.shops.jsonc"], {
  cwd: "server",
  input,
  stdio: ["pipe", "inherit", "inherit"],
});
process.exit(status ?? 1);
