// Sign-in with Google through Privy, which also makes and keeps the Stellar wallet.
// Loaded only for people who use it. The private key never reaches this page: it is
// shown in a window from another address, and the hooks that hand out keys are not used.
import { PrivyProvider, useLoginWithOAuth, usePrivy } from "@privy-io/react-auth";
import { useCreateWallet, useExportWallet, useSignRawHash } from "@privy-io/react-auth/extended-chains";
import { Component, type ReactNode, useEffect, useRef } from "react";
import { hashSigner } from "../chain/signer.ts";
import { PRIVY_APP_ID } from "../config/account.ts";
import { enter, google, googleFailed, googleProved, isBackFromGoogle, messageOf, useAccount } from "./account.ts";

/** A wrong App ID or a blocked script must not take the game down with it. */
class Guard extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  override componentDidCatch(error: unknown) {
    googleFailed(`Google sign-in could not start. ${messageOf(error)}`);
  }
  override render() {
    return this.state.broken ? null : this.props.children;
  }
}

function Bridge() {
  const { ready, authenticated, user, logout } = usePrivy();
  const { initOAuth, state } = useLoginWithOAuth({
    // Also called for a sign-in that this browser still remembered, which proves nothing.
    onComplete: ({ wasAlreadyAuthenticated }) => {
      if (!wasAlreadyAuthenticated) googleProved();
    },
  });
  const { createWallet } = useCreateWallet();
  const { signRawHash } = useSignRawHash();
  const { exportWallet } = useExportWallet();
  const busy = useAccount((s) => s.busy);
  const signer = useAccount((s) => s.signer);
  const kind = useAccount((s) => s.kind);
  const working = useRef(false);
  const cameBack = useRef(isBackFromGoogle());

  // The signer outlives this render, so it always asks the latest of these.
  const latest = useRef({ signRawHash, exportWallet, logout });
  latest.current = { signRawHash, exportWallet, logout };

  const failed = state.status === "error" ? messageOf(state.error) : null;
  useEffect(() => {
    if (failed) {
      cameBack.current = false;
      googleFailed(failed);
    }
  }, [failed]);

  const wanted = busy === "google" || (kind === "google" && !signer);
  useEffect(() => {
    if (!ready || !wanted || working.current || failed) return;
    if (!authenticated) {
      // Back from Google: the answer is still being checked.
      if (cameBack.current) return;
      // The visit before this one signed in, but that has run out.
      if (busy !== "google") return googleFailed("Please sign in with Google again.");
      working.current = true;
      void initOAuth({ provider: "google" })
        .catch((error: unknown) => googleFailed(messageOf(error)))
        .finally(() => (working.current = false));
      return;
    }
    if (!user) return;
    working.current = true;
    cameBack.current = false;
    void (async () => {
      try {
        const made = user.linkedAccounts.find((a) => a.type === "wallet" && (a.chainType as string) === "stellar" && a.walletClientType === "privy");
        const address = made && "address" in made ? made.address : (await createWallet({ chainType: "stellar" })).wallet.address;
        const sign = async (hash: `0x${string}`) => (await latest.current.signRawHash({ address, chainType: "stellar", hash })).signature;
        google.reveal = () => latest.current.exportWallet({ address });
        google.leave = () => latest.current.logout();
        enter("google", hashSigner(address, sign));
      } catch (error) {
        googleFailed(messageOf(error));
      } finally {
        working.current = false;
      }
    })();
  }, [ready, wanted, authenticated, user, busy, failed, initOAuth, createWallet]);

  return null;
}

export default function Google() {
  return (
    <Guard>
      <PrivyProvider
        appId={PRIVY_APP_ID}
        config={{
          loginMethods: ["google"],
          appearance: { theme: "light", accentColor: "#0b5a4c" },
          // Payments ask for the PIN of the game instead of a window about transactions.
          embeddedWallets: { showWalletUIs: false, ethereum: { createOnLogin: "off" }, solana: { createOnLogin: "off" } },
        }}
      >
        <Bridge />
      </PrivyProvider>
    </Guard>
  );
}
