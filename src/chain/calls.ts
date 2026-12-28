// What every contract of ours has in common: calling it, and putting its refusals
// into words. Shared by the browser and the Node scripts.
import { contract } from "@stellar/stellar-sdk";
import { NETWORK } from "./network.ts";
import { type Payer, signerOf } from "./signer.ts";
import { inTurn } from "./turns.ts";

export interface Receipt<T> {
  hash: string;
  value: T;
}

const ERROR_TEXT: Record<number, string> = {
  // Stellar Asset Contract
  10: "Not enough test USDC for this order.",
  13: "This wallet is not set up for test USDC yet.",
  // Kedai
  101: "This shop does not exist.",
  102: "That item is not on the menu.",
  103: "That order does not exist.",
  104: "Names need 1 to 40 characters.",
  105: "The price must be above zero.",
  106: "The menu is full.",
  107: "The cart is empty.",
  108: "Too many different items in one order.",
  109: "Order between 1 and 20 of each item.",
  110: "The same item was listed twice.",
  111: "Sold out. Someone else got there first.",
  112: "The price went up. Check the new total and try again.",
  113: "The order has already moved on. Refresh to see where it is.",
  114: "That pickup code does not match this order.",
  115: "Too early. The deadline has not passed yet.",
  116: "Too late. The deadline has passed, so the buyer can take a refund.",
  117: "The shop is closed right now.",
  // Toko
  201: "This shop does not exist.",
  202: "That is no longer on the racks.",
  203: "That order does not exist.",
  204: "Names need 1 to 40 characters.",
  205: "The price must be above zero.",
  206: "The racks are full.",
  207: "The bag is empty.",
  208: "One parcel holds 8 different things at most.",
  209: "Order between 1 and 10 of each.",
  210: "The same thing was listed twice.",
  211: "Sold out in that colour and size. Someone else got there first.",
  212: "The price went up. Check the new total and try again.",
  213: "The order has already moved on. Refresh to see where it is.",
  214: "Every colour needs a stock number for every size.",
  215: "Too early. The deadline has not passed yet.",
  216: "Too late. The deadline has passed.",
  217: "The shop is closed right now.",
  218: "A tracking note needs 1 to 40 characters.",
  // Memori
  301: "This wallet has no memory yet.",
  302: "The game tried to save something odd, so nothing was saved.",
  303: "A memory belongs to its player and cannot be given away.",
  // Lemari
  401: "This one is not sold for the game.",
  402: "That price is not allowed.",
  403: "The price changed while you were looking. Check it and try again.",
  404: "This one is already yours.",
  405: "This colour is no longer here.",
  406: "The shop is closed right now.",
  407: "Your wardrobe is full.",
  // Bpkb
  653: "Forty vehicles is the most one player can own.",
  654: "This vehicle is not yours.",
  // Griya
  501: "You already took your first coins.",
  502: "Take your first coins on your phone, then try again.",
  503: "This is not for sale right now.",
  504: "Somebody else just bought this house.",
  505: "The price changed while you were looking. Check it and try again.",
  506: "Not enough OJIR. Missions, rides and races pay.",
  507: "Three houses is the most one player can own.",
  508: "This mission pays nothing.",
  509: "This was paid already.",
  510: "That prize is not right.",
  511: "Ten paid races a day is the most. Come back tomorrow.",
  513: "OJIR stays with whoever earned it.",
  514: "The property office is not open yet.",
  516: "You have this already.",
  517: "Ten paid rides a day is the most. Come back tomorrow.",
  518: "Too soon. Try again in a moment.",
  519: "That stake is not allowed.",
  520: "This was settled already.",
  521: "This is between two other players.",
  522: "That was enough for one day. Come back tomorrow.",
  523: "The answer came too late.",
  // Akte
  601: "This house has no owner yet.",
  602: "Somebody else just bought this house.",
  603: "Three houses is the most one player can own.",
  604: "This house is not yours.",
  605: "Its owner has not allowed that.",
};

/** An error whose message is meant for the person using the app. */
export class ContractError extends Error {
  override name = "ContractError";
}

type Call = (
  args: Record<string, unknown>,
  options?: contract.MethodOptions,
) => Promise<contract.AssembledTransaction<unknown>>;

/** Finds the contract error in the simulator's text and explains it. */
function explainContractError(text: string): string | null {
  const code = /Error\(Contract, #(\d+)\)/.exec(text)?.[1];
  if (!code) return null;
  return ERROR_TEXT[Number(code)] ?? `The contract refused this (error ${code}).`;
}

/** The value a call returns, or a readable error if the contract refused it. */
function resultOf<T>(tx: contract.AssembledTransaction<unknown>): T {
  const failure = tx.simulation && "error" in tx.simulation ? tx.simulation.error : null;
  if (failure) throw new ContractError(explainContractError(failure) ?? failure.split("\n")[0]!);
  return unwrap<T>(tx.result);
}

/** Contract functions that can fail return a Result; the others a plain value. */
function unwrap<T>(result: unknown): T {
  const isResult = result !== null && typeof result === "object" && "unwrap" in result;
  return isResult ? (result as contract.Result<T>).unwrap() : (result as T);
}

/** Turns any failure into a sentence for the person using the app. */
export function describeError(error: unknown): string {
  if (error instanceof ContractError) return error.message;
  // The RPC client sometimes throws plain objects such as { code, message }.
  const message = (error as { message?: unknown } | null)?.message;
  const text = typeof message === "string" ? message : typeof error === "string" ? error : "The Stellar testnet gave no clear answer. Try again.";
  const explained = explainContractError(text);
  if (explained) return explained;
  if (/fetch|network|timeout|ECONN|ENOTFOUND/i.test(text)) {
    return "Cannot reach the Stellar testnet. Check the connection and try again.";
  }
  // The RPC client says this for a wallet nobody has funded, and also when it cannot reach the network.
  if (/^Account not found/.test(text)) return "The Stellar testnet did not find this wallet. Check the connection and try again.";
  return text.split("\n")[0]!.slice(0, 200);
}

/** `read` simulates a call for its answer; `write` signs and sends it. */
export function createCalls(contractId: string, specBase64: string[]) {
  const client = new contract.Client(new contract.Spec(specBase64), {
    contractId,
    rpcUrl: NETWORK.rpcUrl,
    networkPassphrase: NETWORK.passphrase,
  }) as unknown as Record<string, Call>;

  async function read<T>(method: string, args: Record<string, unknown> = {}): Promise<T> {
    const tx = await client[method]!(args);
    return resultOf<T>(tx);
  }

  async function write<T = void>(
    payer: Payer,
    method: string,
    args: Record<string, unknown>,
  ): Promise<Receipt<T>> {
    const { address, signTransaction } = signerOf(payer);
    return inTurn(address, async () => {
      const tx = await client[method]!(args, { publicKey: address, signTransaction });
      // Fail on the simulated result first, before anything is signed.
      resultOf<T>(tx);
      const sent = await tx.signAndSend();
      const hash = sent.sendTransactionResponse?.hash;
      if (!hash) throw new Error("The transaction was not accepted by the network.");
      return { hash, value: unwrap<T>(sent.result) };
    });
  }

  return { read, write };
}
