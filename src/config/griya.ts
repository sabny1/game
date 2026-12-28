// The deployed contracts for coins and for the deeds of houses, as ready clients for the whole app.
import { createAkte } from "../chain/akte.ts";
import { createBpkb } from "../chain/bpkb.ts";
import { createGriya } from "../chain/griya.ts";
import akteSpec from "./akte-spec.json" with { type: "json" };
import bpkbSpec from "./bpkb-spec.json" with { type: "json" };
import griyaDeployment from "./griya.json" with { type: "json" };
import spec from "./griya-spec.json" with { type: "json" };

export { griyaDeployment };
export const griya = createGriya(griyaDeployment.contractId, spec);
export const akte = createAkte(griyaDeployment.akteId, akteSpec);
export const bpkb = createBpkb(griyaDeployment.bpkbId, bpkbSpec);
