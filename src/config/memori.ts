// The deployed memory contract, as one ready client for the whole app.
import { createMemori } from "../chain/memori.ts";
import memoriDeployment from "./memori.json" with { type: "json" };
import spec from "./memori-spec.json" with { type: "json" };

export { memoriDeployment };
export const memori = createMemori(memoriDeployment.contractId, spec);
