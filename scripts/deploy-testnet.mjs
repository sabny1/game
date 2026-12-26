// Deploys Kedai to the Stellar testnet and opens the city's coffee shop.
//
//   stellar contract build --optimize
//   npm run deploy:testnet
import { mkdirSync } from "node:fs";
import { createKedai } from "../src/chain/kedai.ts";
import { deployContract } from "./deploy.mjs";
import { DEMO_MENU, DEPLOYMENT_FILE, localKey, SPEC_FILE, writeJson } from "./lib.mjs";

const merchant = localKey("merchant");
const { contractId, tokenId, wasmHash, deployTx, spec } = await deployContract("kedai", merchant);

const kedai = createKedai(contractId, spec);
const { value: shopId } = await kedai.openShop(merchant, "Kedai Mampir");
for (const item of DEMO_MENU) await kedai.addItem(merchant, shopId, item);

mkdirSync("src/config", { recursive: true });
writeJson(SPEC_FILE, spec);
writeJson(DEPLOYMENT_FILE, {
  contractId,
  tokenId,
  shopId,
  wasmHash,
  deployTx,
});
console.log("Shop", shopId, "is open with", (await kedai.getMenu(shopId)).length, "items");
