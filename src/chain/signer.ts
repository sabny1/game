// Who signs. A key made here signs by itself; a Google wallet signs through its
// provider, and someone's own wallet asks its owner. Shared with the Node scripts.
import { contract, type Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { NETWORK } from "./network.ts";

export interface Signer {
  address: string;
  signTransaction: contract.SignTransaction;
}
/** Everything that can pay: a bare key, as the scripts use, or a signer. */
export type Payer = Keypair | Signer;

export const isSigner = (payer: Payer): payer is Signer => "signTransaction" in payer;
export const keySigner = (key: Keypair): Signer => ({
  address: key.publicKey(),
  signTransaction: contract.basicNodeSigner(key, NETWORK.passphrase).signTransaction,
});
export const signerOf = (payer: Payer): Signer => (isSigner(payer) ? payer : keySigner(payer));

type Hex = `0x${string}`;

/** For wallets that only sign the fingerprint of a transaction. */
export function hashSigner(address: string, signHash: (hash: Hex) => Promise<Hex>): Signer {
  return {
    address,
    signTransaction: async (xdr) => {
      // Always the testnet, whatever the caller says.
      const tx = TransactionBuilder.fromXDR(xdr, NETWORK.passphrase);
      const hash = Array.from(tx.hash(), (byte) => byte.toString(16).padStart(2, "0")).join("");
      const signature = (await signHash(`0x${hash}`)).replace(/^0x/, "");
      const bytes = signature.match(/../g)?.map((pair) => Number.parseInt(pair, 16)) ?? [];
      // This also checks the signature against the address, so a wrong one stops here.
      tx.addSignature(address, btoa(String.fromCharCode(...bytes)));
      return { signedTxXdr: tx.toXDR(), signerAddress: address };
    },
  };
}
