// The account part of Settings: who you are, your wallet, and the way out.
import { useState } from "react";
import { formatUsdc } from "../chain/money.ts";
import { useShop } from "../shop/store.ts";
import { Cancelled, chooseCharacter, messageOf, NotProven, revealKey, signOut, useAccount } from "./account.ts";
import { MemoryPanel } from "../memory/MemoryPanel.tsx";
import { AgainButton, CHARACTERS } from "./Gate.tsx";
import "./account.css";

const WHO = { guest: "Playing as a guest", google: "Signed in with Google", wallet: "Using your own wallet" };

export function AccountPanel() {
  const { kind, address, character } = useAccount();
  const balance = useShop((s) => s.balance);
  const [copied, setCopied] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const [prove, setProve] = useState(false);
  if (!kind || !address) return null;
  const copy = () =>
    navigator.clipboard.writeText(address).then(
      () => setCopied(true),
      () => setWrong("The browser did not allow copying."),
    );
  const reveal = () => {
    setWrong(null);
    revealKey().catch((error: unknown) => {
      if (error instanceof NotProven) setProve(true);
      else if (!(error instanceof Cancelled)) setWrong(messageOf(error));
    });
  };
  return (
    <div className="account">
      <h3>{WHO[kind]}</h3>
      <dl>
        <dt>Balance</dt>
        <dd>{balance === null ? "…" : `${formatUsdc(balance)} test USDC`}</dd>
        <dt>Wallet</dt>
        <dd>
          <code title={address}>
            {address.slice(0, 5)}…{address.slice(-5)}
          </code>
          <button type="button" onClick={() => void copy()}>
            {copied ? "Copied" : "Copy"}
          </button>
        </dd>
      </dl>
      <fieldset>
        <legend>Character</legend>
        {CHARACTERS.map(({ id, name }) => (
          <label key={id}>
            <input type="radio" name="character" checked={character === id} onChange={() => chooseCharacter(id)} />
            <span>{name}</span>
          </label>
        ))}
      </fieldset>
      <MemoryPanel />
      {kind === "google" && (
        <>
          {prove ? (
            <>
              <p>First, Google has to say it is you. The game opens again after that. Then come back here within five minutes.</p>
              <AgainButton />
            </>
          ) : (
            <button type="button" onClick={reveal}>
              See my private key
            </button>
          )}
          <p>Whoever has this key has your wallet. Never send it to anyone, us included.</p>
        </>
      )}
      {kind === "guest" && <p>This wallet lives in this browser only. Clear the browser and it is gone.</p>}
      {kind === "wallet" && <p>Your private key stays in your own wallet app.</p>}
      {wrong && (
        <p className="wrong" role="alert">
          {wrong}
        </p>
      )}
      <button type="button" onClick={() => void signOut()}>
        Sign out
      </button>
    </div>
  );
}
