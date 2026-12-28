// Puts new code into the Griya contract that is already on the Stellar testnet. Coins, houses and
// vehicles stay with their players, and the shelves are filled again from the game's own lists.
//
//   stellar contract build --package griya --optimize
//   node scripts/upgrade-griya.mjs
import { hash, Operation, rpc, TransactionBuilder } from "@stellar/stellar-sdk";
import { readFileSync } from "node:fs";
import { createGriya } from "../src/chain/griya.ts";
import { NETWORK } from "../src/chain/network.ts";
import { PARTS } from "../src/game/car-parts.ts";
import { SALE } from "../src/game/fleet.ts";
import { HOMES } from "../src/online/homes.ts";
import { coins } from "../src/online/rewards.ts";
import { specOf } from "./deploy.mjs";
import { localKey, readJson, writeJson } from "./lib.mjs";

const admin = localKey("griya-office");
const known = readJson("src/config/griya.json");
const wasm = readFileSync("target/wasm32v1-none/release/griya.wasm");
const server = new rpc.Server(NETWORK.rpcUrl);
const upload = await server.prepareTransaction(
  new TransactionBuilder(await server.getAccount(admin.publicKey()), { fee: "10000000", networkPassphrase: NETWORK.passphrase }).addOperation(Operation.uploadContractWasm({ wasm })).setTimeout(60).build(),
);
upload.sign(admin);
const { hash: sent } = await server.sendTransaction(upload);
if ((await server.pollTransaction(sent, { attempts: 30 })).status !== "SUCCESS") throw new Error(`Upload failed: ${sent}`);

const wasmHash = hash(wasm);
await createGriya(known.contractId, readJson("src/config/griya-spec.json")).upgrade(admin, wasmHash);
const spec = await specOf(wasm, known.contractId);
const griya = createGriya(known.contractId, spec);
await griya.setParts(admin, new Map([...PARTS.map(({ id, price }) => [id, coins(price)]), ...SALE.map(({ part, price }) => [part, coins(price)])]));
await griya.setPrices(admin, new Map(HOMES.map(({ id, price }) => [id, coins(price)])));
writeJson("src/config/griya-spec.json", spec);
writeJson("src/config/griya.json", { ...known, wasmHash: Buffer.from(wasmHash).toString("hex") });
console.log("Upgraded", known.contractId, "with", (await griya.parts()).size, "things on the shelves");
process.exit(0);
