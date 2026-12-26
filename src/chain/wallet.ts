// Test wallets. Keys made here only ever hold valueless testnet assets.
import {
  Asset,
  BASE_FEE,
  Operation,
  rpc,
  TransactionBuilder,
  type Transaction,
} from "@stellar/stellar-sdk";
import { formatUsdc } from "./money.ts";
import { NETWORK } from "./network.ts";
import { type Payer, type Signer, signerOf } from "./signer.ts";
import { inTurn } from "./turns.ts";

export const USDC = new Asset("USDC", NETWORK.usdcIssuer);
const server = new rpc.Server(NETWORK.rpcUrl);

/** Most test XLM we are willing to swap when filling a wallet. */
const MAX_XLM_SPENT = "5000";

async function submit(tx: Transaction): Promise<string> {
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") throw new Error("The testnet refused the transaction.");
  const done = await server.pollTransaction(sent.hash, { attempts: 30 });
  if (done.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    throw new Error("The testnet transaction did not go through.");
  }
  return sent.hash;
}

/** Test USDC held by an account. An account without a trustline holds zero. */
export async function usdcBalance(publicKey: string): Promise<bigint> {
  try {
    const { balanceEntry } = await server.getAssetBalance(publicKey, USDC, NETWORK.passphrase);
    return BigInt(balanceEntry?.amount ?? 0);
  } catch (error) {
    if (/not found|trustline/i.test(String(error))) return 0n;
    throw error;
  }
}

async function accountExists(publicKey: string): Promise<boolean> {
  try {
    await server.getAccount(publicKey);
    return true;
  } catch (error) {
    if (/not found/i.test(String(error))) return false;
    throw error;
  }
}

/**
 * Gets a wallet ready to use: Friendbot creates it with test XLM, then it swaps
 * some of that for test USDC on the testnet exchange. Safe to run again.
 */
export async function prepareWallet(wallet: Payer, usdc: bigint): Promise<string> {
  const signer = signerOf(wallet);
  return inTurn(signer.address, () => fill(signer, usdc));
}
async function fill({ address, signTransaction }: Signer, usdc: bigint): Promise<string> {
  if (!(await accountExists(address))) {
    await server.fundAddress(address, NETWORK.friendbotUrl);
  }
  const builder = new TransactionBuilder(await server.getAccount(address), {
    fee: String(Number(BASE_FEE) * 100),
    networkPassphrase: NETWORK.passphrase,
  }).addOperation(Operation.changeTrust({ asset: USDC }));
  if (usdc > 0n) {
    builder.addOperation(
      Operation.pathPaymentStrictReceive({
        sendAsset: Asset.native(),
        sendMax: MAX_XLM_SPENT,
        destination: address,
        destAsset: USDC,
        destAmount: formatUsdc(usdc),
      }),
    );
  }
  // Long enough for someone to read what their own wallet app asks.
  const tx = builder.setTimeout(300).build();
  const { signedTxXdr } = await signTransaction(tx.toXDR(), { address, networkPassphrase: NETWORK.passphrase });
  return submit(TransactionBuilder.fromXDR(signedTxXdr, NETWORK.passphrase) as Transaction);
}
