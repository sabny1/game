// Deploys Lemari to the Stellar testnet and prices the demo shop's clothes for the game.
// It sells the products of the Toko contract that is live now, so run it again after deploy:toko.
//
//   stellar contract build --package lemari --optimize
//   npm run deploy:lemari
import { createLemari } from "../src/chain/lemari.ts";
import { deployContract, openKas } from "./deploy.mjs";
import { LEMARI_FILE, LEMARI_SPEC_FILE, loadToko, localKey, USDC_UNIT, writeJson } from "./lib.mjs";

const seller = localKey("toko-seller");
const { deployment, toko } = loadToko();
const kas = await openKas();
const { spec, contractId, wasmHash, deployTx } = await deployContract("lemari", seller, { toko: deployment.contractId, kas });
const lemari = createLemari(contractId, spec);
const { product_count: count } = await toko.getShop(deployment.shopId);
for (let product = 0; product < count; product++) await lemari.setPrice(seller, deployment.shopId, product, USDC_UNIT);

writeJson(LEMARI_SPEC_FILE, spec);
writeJson(LEMARI_FILE, { contractId, tokoId: deployment.contractId, wasmHash, deployTx, kas });
console.log("Prices for the game", await lemari.prices(deployment.shopId));
