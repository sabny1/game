// Runs real clothes orders against the deployed Toko contract and records them.
//
//   npm run e2e:toko       about a minute
//
// It opens its own shop with fresh keys, so anyone can run it. Refunds after a missed
// deadline take two days on chain; those are covered by the contract's own tests.
import { Keypair } from "@stellar/stellar-sdk";
import assert from "node:assert/strict";
import { formatUsdc } from "../src/chain/money.ts";
import { txUrl } from "../src/chain/network.ts";
import { createSealKeys, hashSlip, openSlip, publicPoint, sameBytes, sealSlip, slipContext } from "../src/chain/slip.ts";
import { PARCEL, stockOf } from "../src/chain/toko.ts";
import { prepareWallet, usdcBalance } from "../src/chain/wallet.ts";
import { DEMO_RACKS, loadToko, writeJson } from "./lib.mjs";

const { deployment, toko } = loadToko();
const [seller, buyer, seal] = [Keypair.random(), Keypair.random(), await createSealKeys()];
const proof = { contractId: deployment.contractId, ranAt: new Date().toISOString(), steps: [] };
async function step(name, action) {
  const receipt = await action;
  proof.steps.push({ name, tx: receipt.hash });
  console.log(`${name.padEnd(34)} ${txUrl(receipt.hash)}`);
  return receipt.value;
}
const START = 900_000_000n;
async function expectBalances(spent, earned) {
  const [b, s] = await Promise.all([usdcBalance(buyer.publicKey()), usdcBalance(seller.publicKey())]);
  assert.equal(formatUsdc(b), formatUsdc(START - spent), "buyer balance");
  // One percent of every sale goes to the project.
  assert.equal(formatUsdc(s), formatUsdc(earned - earned / 100n), "seller balance");
}
await Promise.all([prepareWallet(seller, 0n), prepareWallet(buyer, START)]);

const shop = await step("open shop", toko.openShop(seller, "E2E Clothes", await publicPoint(seal.publicKey)));
const [tee] = DEMO_RACKS;
await step("hang the tees", toko.addProduct(seller, shop, tee));
const context = slipContext(deployment.contractId, shop);
const lines = [{ product: 0, colour: 1, size: 2, qty: 1 }, { product: 0, colour: 0, size: 1, qty: 1 }];
const PRICE = tee.price * 2n;
const home = { name: "Contoh Pembeli", phone: "+62 800 0000 0000", street: "Jl. Contoh No. 1", city: "Malang", postcode: "65119", note: "" };

async function place(name) {
  // The buyer reads the seller's key from the chain, never from us.
  const slip = await sealSlip(home, (await toko.getShop(shop)).seal, context);
  const number = await step(`${name}: pay`, toko.place(buyer, shop, lines, PRICE, await hashSlip(slip)));
  return { number, slip };
}
const get = (number) => toko.getOrder(shop, number);

// 1. A parcel from payment to the front door.
const parcel = await place("parcel");
await expectBalances(PRICE, 0n);
const [racks] = await toko.getProducts(shop);
assert.equal(stockOf(racks, lines[0]), stockOf(tee, lines[0]) - 1);
// The seller matches a pasted slip with its order by fingerprint, then opens it.
assert.ok(sameBytes(await hashSlip(parcel.slip), (await get(parcel.number)).slip_hash));
assert.deepEqual(await openSlip(parcel.slip, seal.privateKey, context), home);
await assert.rejects(toko.ship(seller, shop, parcel.number, "X"), /already moved on/);
await step("parcel: packed", toko.pack(seller, shop, parcel.number));
await assert.rejects(toko.cancel(buyer, shop, parcel.number), /already moved on/);
await step("parcel: sent", toko.ship(seller, shop, parcel.number, "TEST 0001"));
assert.equal((await get(parcel.number)).tracking, "TEST 0001");
await assert.rejects(toko.settle(seller, shop, parcel.number), /Too early/);
await expectBalances(PRICE, 0n);
await step("parcel: buyer has it", toko.receive(buyer, shop, parcel.number));
await expectBalances(PRICE, PRICE);

// 2. Nothing arrives: the buyer objects, and the seller gives the money back.
const lost = await place("lost");
await step("lost: packed", toko.pack(seller, shop, lost.number));
await step("lost: sent", toko.ship(seller, shop, lost.number, "TEST 0002"));
await step("lost: buyer objects", toko.dispute(buyer, shop, lost.number));
await assert.rejects(toko.settle(seller, shop, lost.number), /already moved on/);
await step("lost: seller gives back", toko.giveBack(seller, shop, lost.number));
assert.equal((await get(lost.number)).status, PARCEL.Returned);
await expectBalances(PRICE, PRICE);

// 3. The buyer changes their mind before it is packed.
const undone = await place("cancel");
await step("cancel: buyer cancels", toko.cancel(buyer, shop, undone.number));
await expectBalances(PRICE, PRICE);
// Only what never left the shop is back on the racks: one was sold, one got lost.
assert.equal(stockOf((await toko.getProducts(shop))[0], lines[0]), stockOf(tee, lines[0]) - 2);

writeJson("docs/proof-toko.json", proof);
console.log("All checks passed. Transactions saved to docs/proof-toko.json");
