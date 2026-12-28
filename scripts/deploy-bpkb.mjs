// Deploys Bpkb, the papers of motorbikes and cars, to the Stellar testnet, and tells Griya, which
// sells the vehicles, to make them out. Once only: afterwards the papers belong to players.
//
//   stellar contract build --package bpkb --optimize
//   stellar contract build --package griya --optimize
//   node scripts/upgrade-griya.mjs
//   node scripts/deploy-bpkb.mjs
import { createAkte } from "../src/chain/akte.ts";
import { createBpkb } from "../src/chain/bpkb.ts";
import { createGriya } from "../src/chain/griya.ts";
import { SALE } from "../src/game/fleet.ts";
import { homeOf, VILLA } from "../src/online/homes.ts";
import { figuresOf } from "../src/showroom/sale.ts";
import { deployContract } from "./deploy.mjs";
import { localKey, readJson, writeJson } from "./lib.mjs";

const admin = localKey("griya-office");
const known = readJson("src/config/griya.json");
const { spec, contractId, wasmHash, deployTx } = await deployContract("bpkb", admin, { admin: admin.publicKey(), office: known.contractId });
writeJson("src/config/bpkb-spec.json", spec);
writeJson("src/config/griya.json", { ...known, bpkbId: contractId, bpkbWasmHash: wasmHash, bpkbDeployTx: deployTx });
await createBpkb(contractId, spec).setModels(admin, new Map(SALE.map(({ id, part, name, kind }) => {
  const { power, top } = figuresOf(id);
  return [part, { title: name, car: kind === "car", power, top }];
})));
await createGriya(known.contractId, readJson("src/config/griya-spec.json")).setBpkb(admin, contractId);
// The villa is no house of the property office, but it has a deed like the others.
const { title, land, built, floors } = homeOf(VILLA);
await createAkte(known.akteId, readJson("src/config/akte-spec.json")).setPlans(admin, new Map([[VILLA, { title, land, built, floors }]]));
console.log("Papers for", SALE.length, "vehicles at", contractId);
process.exit(0);
