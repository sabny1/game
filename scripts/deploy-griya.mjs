// Deploys Griya, the coins and the property office, and Akte, the deeds, to the Stellar testnet,
// and lists every house. The referee is the game server: its key is made here once and stays in .secrets.
//
//   stellar contract build --package griya --optimize
//   stellar contract build --package akte --optimize
//   node scripts/deploy-griya.mjs
import { createAkte } from "../src/chain/akte.ts";
import { createGriya } from "../src/chain/griya.ts";
import { PARTS } from "../src/game/car-parts.ts";
import { SALE } from "../src/game/fleet.ts";
import { HOMES } from "../src/online/homes.ts";
import { coins, REWARDS } from "../src/online/rewards.ts";
import { deployContract, openKas } from "./deploy.mjs";
import { localKey, writeJson } from "./lib.mjs";

const admin = localKey("griya-office");
const referee = localKey("griya-referee");
const kas = await openKas();
const { spec, contractId, wasmHash, deployTx } = await deployContract("griya", admin, { admin: admin.publicKey(), referee: referee.rawPublicKey(), kas });
const deeds = await deployContract("akte", admin, { admin: admin.publicKey(), office: contractId });
const [griya, akte] = [createGriya(contractId, spec), createAkte(deeds.contractId, deeds.spec)];
await griya.setAkte(admin, deeds.contractId);
await griya.setRewards(admin, REWARDS.map(coins));
await griya.setParts(admin, new Map([...PARTS.map(({ id, price }) => [id, coins(price)]), ...SALE.map(({ part, price }) => [part, coins(price)])]));
await griya.setPrices(admin, new Map(HOMES.map(({ id, price }) => [id, coins(price)])));
const FEW = 25;
for (let i = 0; i < HOMES.length; i += FEW)
  await akte.setPlans(admin, new Map(HOMES.slice(i, i + FEW).map(({ id, title, land, built, floors }) => [id, { title, land, built, floors }])));

writeJson("src/config/griya-spec.json", spec);
writeJson("src/config/akte-spec.json", deeds.spec);
writeJson("src/config/griya.json", {
  contractId, akteId: deeds.contractId, referee: referee.publicKey(), kas,
  wasmHash, deployTx, akteWasmHash: deeds.wasmHash, akteDeployTx: deeds.deployTx,
});
console.log("Houses for sale", (await griya.prices()).size, "Missions that pay", (await griya.rewards()).length);
