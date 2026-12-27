// Deploys Toko to the Stellar testnet and opens the city's clothes shop.
//
//   stellar contract build --package toko --optimize
//   npm run deploy:toko
import { createToko } from "../src/chain/toko.ts";
import { deployContract, openKas } from "./deploy.mjs";
import { DEMO_RACKS, localKey, sealKeys, SHOP_NAME, TOKO_FILE, TOKO_SPEC_FILE, writeJson } from "./lib.mjs";

const seller = localKey("toko-seller");
const kas = await openKas();
const { spec, ...deployment } = await deployContract("toko", seller, { kas });
const toko = createToko(deployment.contractId, spec);
const { publicPoint: seal } = await sealKeys("toko-seal");
const { value: shopId } = await toko.openShop(seller, SHOP_NAME, seal);
for (const product of DEMO_RACKS) await toko.addProduct(seller, shopId, product);

writeJson(TOKO_SPEC_FILE, spec);
writeJson(TOKO_FILE, { ...deployment, shopId, kas });
console.log("Shop", shopId, "is open with", (await toko.getProducts(shopId)).length, "products");
