// The deployed contract for clothes in the game only, as one ready client for the whole app.
import { createLemari } from "../chain/lemari.ts";
import lemariDeployment from "./lemari.json" with { type: "json" };
import spec from "./lemari-spec.json" with { type: "json" };

export { lemariDeployment };
export const lemari = createLemari(lemariDeployment.contractId, spec);
