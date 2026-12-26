// The deployed contract, as one ready client for the whole app.
import { createKedai } from "../chain/kedai.ts";
import deployment from "./deployment.json" with { type: "json" };
import spec from "./kedai-spec.json" with { type: "json" };

export { deployment };
export const kedai = createKedai(deployment.contractId, spec);
