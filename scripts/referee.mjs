// Hands the referee's key, which signs prizes, to the town's server. It is never shown.
//
//   node scripts/referee.mjs                writes server/.dev.vars for "wrangler dev" on this computer (git ignores it)
//   node scripts/referee.mjs --deployed     gives it to Cloudflare as a secret, once the server is deployed
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { localKey } from "./lib.mjs";

const key = localKey("griya-referee");
if (process.argv.includes("--deployed")) {
  const { status } = spawnSync("npx wrangler secret put REFEREE", { cwd: "server", input: key.secret(), stdio: ["pipe", "inherit", "inherit"], shell: true });
  process.exit(status ?? 1);
}
writeFileSync("server/.dev.vars", `REFEREE=${key.secret()}\n`, { mode: 0o600 });
console.log("Ready for wrangler dev. Referee", key.publicKey());
