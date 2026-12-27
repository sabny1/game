// Proves to the town's server that a phone number is this player's: number.ts says how. The
// browser's own key can only answer the phone. It cannot pay for anything.
import { Account, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { useAccount } from "../account/account.ts";
import { NETWORK } from "../chain/network.ts";
import type { Signer } from "../chain/signer.ts";
import { answerTo, fromHex, GRANT, GRANT_LASTS, type Proof, toHex } from "./number.ts";

interface Kept {
  seed: string;
  until: number;
  grant: string;
}
const slotOf = (address: string) => `ngalamverse.number.${address}`;
export function parseKept(text: string | null, now: number): Kept | null {
  try {
    const { seed, until, grant } = (JSON.parse(text ?? "null") ?? {}) as Partial<Kept>;
    const good = /^[0-9a-f]{64}$/.test(seed ?? "") && /^[0-9a-f]{128}$/.test(grant ?? "") && Number.isSafeInteger(until);
    // A day before it runs out it is made anew.
    return good && until! - 86_400 > now / 1000 ? { seed: seed!, until: until!, grant: grant! } : null;
  } catch {
    return null;
  }
}
const read = (address: string) => {
  try {
    return parseKept(localStorage.getItem(slotOf(address)), Date.now());
  } catch {
    return null;
  }
};

/** The wallet signs for a key of this browser. Its transaction is one that no network takes. */
export async function makeGrant(signer: Signer, key: Keypair, now: number): Promise<Kept> {
  const until = Math.floor(now / 1000) + GRANT_LASTS;
  const tx = new TransactionBuilder(new Account(signer.address, "-1"), { fee: "100", networkPassphrase: NETWORK.passphrase, timebounds: { minTime: 0, maxTime: until } })
    .addOperation(Operation.manageData({ name: GRANT, value: Uint8Array.from(key.rawPublicKey()) }))
    .build();
  const { signedTxXdr } = await signer.signTransaction(tx.toXDR(), { networkPassphrase: NETWORK.passphrase, address: signer.address });
  const signed = TransactionBuilder.fromXDR(signedTxXdr, NETWORK.passphrase);
  const signature = signed.signatures[0]?.signature.value;
  if (!signature) throw new Error("The wallet did not sign.");
  return { seed: toHex(key.rawSecretKey()), until, grant: toHex(signature) };
}
export function proofOf(who: string, { seed, until, grant }: Kept, nonce: string): Proof {
  const key = Keypair.fromRawEd25519Seed(fromHex(seed));
  return { who, key: toHex(key.rawPublicKey()), until, grant, sign: toHex(key.sign(answerTo(nonce))) };
}

/** Null where there is no number: for guests, and for a wallet that would have to ask first unless `ask`. */
export async function prove(nonce: string, ask: boolean): Promise<Proof | null> {
  const { kind, signer, address } = useAccount.getState();
  if (!signer || !address || kind === "guest") return null;
  let kept = read(address);
  if (!kept) {
    if (kind === "wallet" && !ask) return null;
    kept = await makeGrant(signer, Keypair.random(), Date.now());
    try {
      localStorage.setItem(slotOf(address), JSON.stringify(kept));
    } catch {
      // Private windows may refuse; then the wallet is asked again next time.
    }
  }
  return proofOf(address, kept, nonce);
}
/** The server did not take it. */
export function forgetProof() {
  const { address } = useAccount.getState();
  if (address) localStorage.removeItem(slotOf(address));
}
