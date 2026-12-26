// Wallets people already have, through Stellar Wallets Kit. Loaded only when asked for.
import { StellarWalletsKit } from "@creit.tech/stellar-wallets-kit/sdk";
import { AlbedoModule } from "@creit.tech/stellar-wallets-kit/modules/albedo";
import { FreighterModule } from "@creit.tech/stellar-wallets-kit/modules/freighter";
import { HanaModule } from "@creit.tech/stellar-wallets-kit/modules/hana";
import { LobstrModule } from "@creit.tech/stellar-wallets-kit/modules/lobstr";
import { RabetModule } from "@creit.tech/stellar-wallets-kit/modules/rabet";
import { xBullModule } from "@creit.tech/stellar-wallets-kit/modules/xbull";
import { type Networks, SwkAppLightTheme } from "@creit.tech/stellar-wallets-kit/types";
import { NETWORK } from "../chain/network.ts";
import type { Signer } from "../chain/signer.ts";

const network = NETWORK.passphrase as Networks;
StellarWalletsKit.init({
  network,
  modules: [new FreighterModule(), new AlbedoModule(), new xBullModule(), new LobstrModule(), new HanaModule(), new RabetModule()],
  theme: { ...SwkAppLightTheme, primary: "#0b5a4c", "font-family": "'Overpass Variable', system-ui, sans-serif" },
});

export async function signWith(app: string, address: string, xdr: string) {
  StellarWalletsKit.setWallet(app);
  // Without this check a wallet on the main network gives a puzzling refusal.
  const at = await StellarWalletsKit.getNetwork().catch(() => null);
  if (at && at.networkPassphrase !== NETWORK.passphrase) throw new Error("Switch your wallet to the Stellar testnet, then try again.");
  return StellarWalletsKit.signTransaction(xdr, { address, networkPassphrase: NETWORK.passphrase });
}

/** Lets the player pick a wallet app. Null when they close the window. */
export async function pickWallet(): Promise<{ app: string; signer: Signer } | null> {
  let address: string;
  try {
    ({ address } = await StellarWalletsKit.authModal());
  } catch (error) {
    if ((error as { code?: number } | null)?.code === -1) return null;
    throw error;
  }
  const app = StellarWalletsKit.selectedModule.productId;
  return { app, signer: { address, signTransaction: (xdr) => signWith(app, address, xdr) } };
}
