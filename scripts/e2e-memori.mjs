// Saves and reads real memories on the deployed Memori contract, and records them.
//
//   npm run e2e:memori     under a minute
//
// It uses fresh wallets, so anyone can run it.
import { Keypair } from "@stellar/stellar-sdk";
import assert from "node:assert/strict";
import { createMemori, MAN, WOMAN } from "../src/chain/memori.ts";
import { txUrl } from "../src/chain/network.ts";
import { prepareWallet } from "../src/chain/wallet.ts";
import { MEMORI_FILE, MEMORI_SPEC_FILE, readJson, writeJson } from "./lib.mjs";

const { contractId } = readJson(MEMORI_FILE);
/** As a browser would that has never seen this player. */
const elsewhere = () => createMemori(contractId, readJson(MEMORI_SPEC_FILE));
const memori = elsewhere();
const [player, stranger] = [Keypair.random(), Keypair.random()];
const proof = { contractId, ranAt: new Date().toISOString(), player: player.publicKey(), steps: [] };
async function step(name, action) {
  const receipt = await action;
  proof.steps.push({ name, tx: receipt.hash });
  console.log(`${name.padEnd(28)} ${txUrl(receipt.hash)}`);
  return receipt.value;
}
await Promise.all([prepareWallet(player, 0n), prepareWallet(stranger, 0n)]);
const me = player.publicKey();
assert.equal(await memori.memoryOf(me), null, "a new wallet has no memory");

const size = { name: "L", around: 118, length: 72 };
const first = { character: WOMAN, clothes: [{ kind: 0, rgb: 0xe5dcc6, size }], worn: [0], places: 0b101, missions: 0 };
const token = await step("first save makes the NFT", memori.save(player, first));
assert.deepEqual(await elsewhere().memoryOf(me), first);

const later = { ...first, character: MAN, clothes: [...first.clothes, { kind: 3, rgb: 0x4b5320, size }], worn: [0, 1], places: 0b111 };
assert.equal(await step("second save changes it", memori.save(player, later)), token);
assert.deepEqual(await elsewhere().memoryOf(me), later);
assert.equal(await memori.ownerOf(token), me);

await assert.rejects(memori.transfer(player, stranger.publicKey(), token), /belongs to its player/);
console.log("giving it away                refused before anything was sent");

const uri = await memori.tokenUri(token);
const metadata = JSON.parse(Buffer.from(uri.split(",")[1], "base64").toString());
assert.equal(metadata.name, `Mampir Memory #${token}`);
assert.match(Buffer.from(metadata.image.split(",")[1], "base64").toString(), /^<svg .*#4b5320.*<\/svg>$/);

// A second wallet, to show that forgetting works and touches nobody else.
await step("a stranger saves", memori.save(stranger, first));
await step("the stranger forgets", memori.forget(stranger));
assert.equal(await memori.memoryOf(stranger.publicKey()), null);
assert.deepEqual(await memori.memoryOf(me), later);

writeJson("docs/proof-memori.json", { ...proof, token });
console.log("All checks passed. Token", token);
