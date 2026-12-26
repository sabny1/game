// Deploys Memori, the saved games, to the Stellar testnet. Existing memories stay in the old contract.
//
//   stellar contract build --package memori --optimize
//   npm run deploy:memori
import { deployContract } from "./deploy.mjs";
import { localKey, MEMORI_FILE, MEMORI_SPEC_FILE, writeJson } from "./lib.mjs";

const { spec, contractId, wasmHash, deployTx } = await deployContract("memori", localKey("memori-deployer"), null);
writeJson(MEMORI_SPEC_FILE, spec);
writeJson(MEMORI_FILE, { contractId, wasmHash, deployTx });
