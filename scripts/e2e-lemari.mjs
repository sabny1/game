// Buys real game-only clothes on the deployed Lemari contract, and records it.
//
//   npm run e2e:lemari     under a minute
//
// It uses fresh wallets, so anyone can run it.
import { Keypair } from "@stellar/stellar-sdk";
import assert from "node:assert/strict";
import { txUrl } from "../src/chain/network.ts";
import { prepareWallet, usdcBalance } from "../src/chain/wallet.ts";
import { loadLemari, loadToko, USDC_UNIT, writeJson } from "./lib.mjs";

const { deployment, lemari } = loadLemari();
const { deployment: racks, toko } = loadToko();
assert.equal(deployment.tokoId, racks.contractId, "Lemari sells the racks that are live now");
const shop = racks.shopId;
const { owner: seller, order_count: orders } = await toko.getShop(shop);
const player = Keypair.random();
const me = player.publicKey();
await prepareWallet(player, 5n * USDC_UNIT);
const [mine, theirs] = await Promise.all([usdcBalance(me), usdcBalance(seller)]);
const [price] = await lemari.prices(shop);
assert.ok(price > 0n);
assert.deepEqual(await lemari.piecesOf(me), []);

const piece = { shop, product: 0, colour: 1 };
const { hash } = await lemari.buy(player, piece, price);
console.log("bought for the game  ", txUrl(hash));
assert.deepEqual(await lemari.piecesOf(me), [piece]);
assert.equal(await usdcBalance(me), mine - price);
assert.ok((await usdcBalance(seller)) >= theirs + price - price / 100n, "the seller has the money at once");
assert.equal((await toko.getShop(shop)).order_count, orders, "no parcel was made");

await assert.rejects(lemari.buy(player, piece, price), /already yours/i);
await assert.rejects(lemari.buy(player, { ...piece, colour: 0 }, price - 1n), /price/i);
await assert.rejects(lemari.setPrice(player, shop, 0, 1n));
console.log("paying twice, an old price and a stranger's price were refused before anything was sent");

writeJson("docs/proof-lemari.json", { contractId: deployment.contractId, ranAt: new Date().toISOString(), player: me, seller, price: String(price), piece, tx: hash });
console.log("All checks passed.");
