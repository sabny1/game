// Runs real orders against the deployed contract and records the transactions.
//
//   npm run e2e:testnet              pickup, confirm and reject (about a minute)
//   npm run e2e:testnet -- refund    also waits 30 minutes for a missed deadline
//
// It opens its own shop with fresh keys, so anyone can run it.
import { Keypair } from "@stellar/stellar-sdk";
import assert from "node:assert/strict";
import { STATUS } from "../src/chain/kedai.ts";
import { formatUsdc } from "../src/chain/money.ts";
import { txUrl } from "../src/chain/network.ts";
import { createPickupCode, hashPickupCode, pickupCodeBytes } from "../src/chain/pickup-code.ts";
import { prepareWallet, usdcBalance } from "../src/chain/wallet.ts";
import { DEMO_MENU, loadKedai, sleep, writeJson } from "./lib.mjs";

const { deployment, kedai } = loadKedai();
const merchant = Keypair.random();
const buyer = Keypair.random();
const proof = { contractId: deployment.contractId, ranAt: new Date().toISOString(), steps: [] };

async function step(name, action) {
  const receipt = await action;
  proof.steps.push({ name, tx: receipt.hash });
  console.log(`${name.padEnd(34)} ${txUrl(receipt.hash)}`);
  return receipt.value;
}

/** Checks buyer and merchant balances against what has been spent so far. */
async function expectBalances(spent, earned) {
  const [b, m] = await Promise.all([
    usdcBalance(buyer.publicKey()),
    usdcBalance(merchant.publicKey()),
  ]);
  assert.equal(formatUsdc(b), formatUsdc(START - spent), "buyer balance");
  // One percent of every sale goes to the project.
  assert.equal(formatUsdc(m), formatUsdc(earned - earned / 100n), "merchant balance");
}

const START = 500_000_000n;
await Promise.all([prepareWallet(merchant, 0n), prepareWallet(buyer, START)]);
await expectBalances(0n, 0n);

const shop = await step("open shop", kedai.openShop(merchant, "E2E Shop"));
await step("add latte", kedai.addItem(merchant, shop, DEMO_MENU[0]));
await step("add americano", kedai.addItem(merchant, shop, DEMO_MENU[1]));
const PRICE = DEMO_MENU[0].price * 2n + DEMO_MENU[1].price;
const lines = [{ item: 0, qty: 2 }, { item: 1, qty: 1 }];

async function place(name) {
  const code = createPickupCode();
  const number = await step(
    `${name}: place`,
    kedai.place(buyer, shop, lines, PRICE, await hashPickupCode(code)),
  );
  return { number, code };
}
const status = async (number) => (await kedai.getOrder(shop, number)).status;

// 1. The pickup code pays the merchant, and only the right code does.
const pickup = await place("pickup");
await expectBalances(PRICE, 0n);
await step("pickup: accept", kedai.accept(merchant, shop, pickup.number));
await step("pickup: ready", kedai.ready(merchant, shop, pickup.number));
await assert.rejects(
  kedai.complete(merchant, shop, pickup.number, pickupCodeBytes(createPickupCode())),
  /does not match/,
);
await step(
  "pickup: complete with code",
  kedai.complete(merchant, shop, pickup.number, pickupCodeBytes(pickup.code)),
);
assert.equal(await status(pickup.number), STATUS.Completed);
await expectBalances(PRICE, PRICE);

// An order the buyer cannot afford fails before any money or stock moves.
await assert.rejects(
  kedai.place(buyer, shop, [{ item: 0, qty: 20 }], 10n ** 12n, await hashPickupCode("X")),
  /Not enough test USDC/,
);
await expectBalances(PRICE, PRICE);

// 2. The buyer can release the payment without the code.
const confirmed = await place("confirm");
await step("confirm: accept", kedai.accept(merchant, shop, confirmed.number));
await step("confirm: ready", kedai.ready(merchant, shop, confirmed.number));
await step("confirm: buyer confirms", kedai.confirm(buyer, shop, confirmed.number));
await expectBalances(PRICE * 2n, PRICE * 2n);

// 3. A declined order goes straight back to the buyer, and so does the stock.
const declined = await place("reject");
await step("reject: merchant declines", kedai.reject(merchant, shop, declined.number));
assert.equal(await status(declined.number), STATUS.Rejected);
await expectBalances(PRICE * 2n, PRICE * 2n);
const menu = await kedai.getMenu(shop);
assert.equal(menu[0].stock, DEMO_MENU[0].stock - 4);

// 4. The buyer can change their mind until the merchant accepts.
const cancelled = await place("cancel");
await step("cancel: buyer cancels", kedai.cancel(buyer, shop, cancelled.number));
assert.equal(await status(cancelled.number), STATUS.Refunded);
await expectBalances(PRICE * 2n, PRICE * 2n);

// 5. A merchant who never answers cannot keep the money.
if (process.argv.includes("refund")) {
  const ignored = await place("refund");
  await assert.rejects(kedai.refund(buyer, shop, ignored.number), /Too early/);
  const { deadline } = await kedai.getOrder(shop, ignored.number);
  const wait = Number(deadline) * 1000 - Date.now() + 15_000;
  console.log(`waiting ${Math.round(wait / 60_000)} minutes for the deadline`);
  await sleep(wait);
  await step("refund: after missed deadline", kedai.refund(buyer, shop, ignored.number));
  assert.equal(await status(ignored.number), STATUS.Refunded);
  await expectBalances(PRICE * 2n, PRICE * 2n);
}

const file = process.argv.includes("refund") ? "docs/proof-refund.json" : "docs/proof.json";
writeJson(file, proof);
console.log(`All checks passed. Transactions saved to ${file}`);
