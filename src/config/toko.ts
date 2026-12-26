// The deployed clothes contract, as one ready client for the whole app.
import { createToko } from "../chain/toko.ts";
import tokoDeployment from "./toko.json" with { type: "json" };
import spec from "./toko-spec.json" with { type: "json" };

export { tokoDeployment };
export const toko = createToko(tokoDeployment.contractId, spec);
