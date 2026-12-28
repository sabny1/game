// Checks our claims on testnet from a fresh clone, in one go. No keys, no accounts, no wallet.
//
//   npm run judge     one to two minutes
//
// First it asks the network whether the seven contracts are there and run the code named in
// src/config. Then it plays both sides of real orders with throwaway keys. The records of our own
// runs in docs/proof*.json stay as they are.
import { rpc } from "@stellar/stellar-sdk";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { contractUrl, NETWORK } from "../src/chain/network.ts";
import { DEPLOYMENT_FILE, LEMARI_FILE, MEMORI_FILE, readJson, TOKO_FILE } from "./lib.mjs";

const homes = readJson("src/config/griya.json");
const CONTRACTS = [
  ["Coffee orders", readJson(DEPLOYMENT_FILE)],
  ["Clothes orders", readJson(TOKO_FILE)],
  ["Game-only clothes", readJson(LEMARI_FILE)],
  ["Saved games", readJson(MEMORI_FILE)],
  ["OJIR, houses, stakes", homes],
  ["House deeds", { contractId: homes.akteId, wasmHash: homes.akteWasmHash }],
  ["Vehicle papers", { contractId: homes.bpkbId, wasmHash: homes.bpkbWasmHash }],
];
const RUNS = [
  ["Coffee: pickup, confirm, decline, cancel", "scripts/e2e-testnet.mjs"],
  ["Clothes: received, disputed, cancelled", "scripts/e2e-toko.mjs"],
  ["Game-only clothes: bought", "scripts/e2e-lemari.mjs"],
  ["Saved game: written, read back, erased", "scripts/e2e-memori.mjs"],
];

const server = new rpc.Server(NETWORK.rpcUrl);
async function sameCode([name, { contractId, wasmHash }]) {
  try {
    const live = createHash("sha256").update(await server.getContractWasmByContractId(contractId)).digest("hex");
    return { name, ok: live === wasmHash, note: live === wasmHash ? contractUrl(contractId) : `runs ${live}, not ${wasmHash}` };
  } catch (error) {
    return { name, ok: false, note: String(error?.message ?? error) };
  }
}
const play = ([name, script]) =>
  new Promise((done) => {
    let said = "";
    const child = spawn(process.execPath, [script], { env: { ...process.env, KEEP_PROOF: "1" } });
    for (const pipe of [child.stdout, child.stderr]) pipe.on("data", (text) => (said += text));
    child.on("close", (code) => {
      const links = said.match(/https:\/\/stellar\.expert\/\S+\/tx\/\w+/g) ?? [];
      done({ name, ok: code === 0, note: code === 0 ? `${links.length} transactions, the last: ${links.at(-1)}` : said.trim().split("\n").slice(-12).join("\n") });
    });
  });
const show = ({ name, ok, note }) => (console.log(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(42)} ${note}`), ok);

console.log("The seven contracts on Stellar testnet run the code named in src/config:");
const code = (await Promise.all(CONTRACTS.map(sameCode))).map(show);
console.log("\nReal orders with throwaway keys, one to two minutes:");
const orders = await Promise.all(RUNS.map(async (run) => show(await play(run))));
const good = [...code, ...orders].every(Boolean);
console.log(good ? "\nEverything passed." : "\nSomething failed. Testnet is shared and sometimes busy, so try once more before you judge us by it.");
process.exitCode = good ? 0 : 1;
