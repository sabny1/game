// Uploads one of our contracts to the testnet and starts it. Used by deploy-*.mjs.
import { contract, hash, Operation, rpc, TransactionBuilder } from "@stellar/stellar-sdk";
import { readFileSync } from "node:fs";
import { NETWORK } from "../src/chain/network.ts";
import { prepareWallet, USDC } from "../src/chain/wallet.ts";
import { localKey } from "./lib.mjs";

/** The project's own wallet, which gets one percent of every sale. Made once, ready to take the token. */
export async function openKas() {
  const kas = localKey("kas");
  await prepareWallet(kas, 0n);
  console.log("Fees go to", kas.publicKey());
  return kas.publicKey();
}

/** How to call a contract, read from its code. */
export const specOf = async (wasm, contractId) =>
  (await contract.Client.fromWasm(wasm, { contractId, rpcUrl: NETWORK.rpcUrl, networkPassphrase: NETWORK.passphrase })).spec.entries.map((entry) => entry.toXDR("base64"));

/** The shops start with the token they accept; `start` is for a contract that wants something else. */
export async function deployContract(name, owner, start) {
  const wasm = readFileSync(`target/wasm32v1-none/release/${name}.wasm`);
  const wasmHash = Buffer.from(hash(wasm)).toString("hex");
  const server = new rpc.Server(NETWORK.rpcUrl);
  const network = { rpcUrl: NETWORK.rpcUrl, networkPassphrase: NETWORK.passphrase };

  console.log("Owner", owner.publicKey());
  await prepareWallet(owner, 0n);

  console.log("Uploading contract", wasmHash);
  const upload = new TransactionBuilder(await server.getAccount(owner.publicKey()), {
    fee: "10000000",
    networkPassphrase: NETWORK.passphrase,
  })
    .addOperation(Operation.uploadContractWasm({ wasm }))
    .setTimeout(60)
    .build();
  const prepared = await server.prepareTransaction(upload);
  prepared.sign(owner);
  const { hash: uploadHash } = await server.sendTransaction(prepared);
  const uploaded = await server.pollTransaction(uploadHash, { attempts: 30 });
  if (uploaded.status !== "SUCCESS") throw new Error(`Upload failed: ${uploadHash}`);

  const tokenId = USDC.contractId(NETWORK.passphrase);
  const deployTx = await contract.Client.deploy(
    { ...(start?.admin ? {} : { token: tokenId }), ...start },
    { wasmHash, ...network, publicKey: owner.publicKey(), ...contract.basicNodeSigner(owner, NETWORK.passphrase) },
  );
  const deployed = await deployTx.signAndSend();
  const contractId = deployed.result.options.contractId;
  console.log("Contract", contractId);
  const spec = await specOf(wasm, contractId);
  return { contractId, tokenId, wasmHash, deployTx: deployed.sendTransactionResponse.hash, spec };
}
