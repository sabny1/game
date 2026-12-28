// What stands between the loading screen and the game: signing in, a PIN, a character.
import { lazy, Suspense, useEffect, useState, type SubmitEvent } from "react";
import { PRIVY_APP_ID } from "../config/account.ts";
import { type Character, chooseCharacter, connectWallet, makePin, messageOf, playAsGuest, resume, signInAgain, signInWithGoogle, signOut, stepOf, useAccount } from "./account.ts";
import { PIN_LENGTH, pinProblem } from "./pin.ts";
import "./account.css";

const Google = lazy(() => import("./Google.tsx"));

export const useStep = () => useAccount(stepOf);

/** Keeps the Google part around for as long as the game needs it to sign. */
export function AccountKeeper() {
  const google = useAccount((s) => s.kind === "google" || s.busy === "google");
  useEffect(resume, []);
  return google && PRIVY_APP_ID ? (
    <Suspense fallback={null}>
      <Google />
    </Suspense>
  ) : null;
}

const GoogleMark = () => (
  <svg viewBox="0 0 18 18" width="20" height="20" aria-hidden="true">
    <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
    <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z" />
    <path fill="#FBBC05" d="M3.96 10.71a5.41 5.41 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3-2.33z" />
    <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A8.6 8.6 0 0 0 9 0 9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z" />
  </svg>
);

function SignIn() {
  const busy = useAccount((s) => s.busy);
  const error = useAccount((s) => s.error);
  return (
    <>
      <h2>Sign in to play</h2>
      <div className="ways">
        <button type="button" className="google" disabled={!!busy || !PRIVY_APP_ID} onClick={signInWithGoogle}>
          <GoogleMark />
          {busy === "google" ? "Opening Google…" : "Continue with Google"}
        </button>
        <button type="button" disabled={!!busy} onClick={() => void connectWallet()}>
          {busy === "wallet" ? "Waiting for your wallet…" : "Connect a Stellar wallet"}
        </button>
        <button type="button" className="plain" disabled={!!busy} onClick={playAsGuest}>
          Play as a guest
        </button>
      </div>
      {error && (
        <p className="wrong" role="alert">
          {error}
        </p>
      )}
      <p className="small">
        As a guest you can order from both demo shops right away, with test money.{" "}
        {PRIVY_APP_ID
          ? "With Google you get a wallet of your own with test money in it. After that, a PIN is all you need to pay."
          : "Google sign-in is not switched on in this copy of the game yet."}
      </p>
    </>
  );
}

/** Leaves the page for Google, and comes back to it. */
export function AgainButton() {
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const go = () => {
    setBusy(true);
    setWrong(null);
    signInAgain().catch((error: unknown) => {
      setBusy(false);
      setWrong(messageOf(error));
    });
  };
  return (
    <>
      <button type="button" className="main" disabled={busy} onClick={go}>
        {busy ? "Opening Google…" : "Sign in with Google again"}
      </button>
      {wrong && (
        <p className="wrong" role="alert">
          {wrong}
        </p>
      )}
    </>
  );
}

/** Six digits, hidden while typing. */
export function PinField({ label, value, onChange, disabled = false, focus = false }: { label: string; value: string; onChange(value: string): void; disabled?: boolean; focus?: boolean }) {
  return (
    <label className="pin">
      <span>{label}</span>
      <input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={PIN_LENGTH}
        value={value}
        readOnly={disabled}
        autoFocus={focus}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
      />
    </label>
  );
}

function MakePin() {
  const [pin, setPin] = useState("");
  const [again, setAgain] = useState("");
  const [wrong, setWrong] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const problem = pinProblem(pin) ?? (pin === again ? null : "The two PINs are not the same.");
    setWrong(problem);
    if (problem) return;
    setSaving(true);
    void makePin(pin).catch(() => {
      setSaving(false);
      setWrong("This browser could not keep the PIN. Private windows sometimes refuse.");
    });
  };
  return (
    <form onSubmit={submit} noValidate>
      <h2>Make a PIN</h2>
      <p>You type it whenever you pay for something.</p>
      <div className="pins">
        <PinField label="Six digits" value={pin} onChange={setPin} focus />
        <PinField label="Once more" value={again} onChange={setAgain} />
      </div>
      {wrong && (
        <p className="wrong" role="alert">
          {wrong}
        </p>
      )}
      <button type="submit" className="main" disabled={saving}>
        {saving ? "Saving…" : "Use this PIN"}
      </button>
      <p className="small">Forgot it later? Sign in with Google again and make a new one.</p>
    </form>
  );
}

export const CHARACTERS: { id: Character; name: string; image: string }[] = [
  { id: "man", name: "Rangga", image: "/characters/man.webp" },
  { id: "woman", name: "Nadia", image: "/characters/woman.webp" },
];

function Choose() {
  return (
    <>
      <h2>Who are you today?</h2>
      <div className="cast">
        {CHARACTERS.map(({ id, name, image }) => (
          <button key={id} type="button" onClick={() => chooseCharacter(id)}>
            <img src={image} alt="" width={480} height={640} />
            <strong>{name}</strong>
          </button>
        ))}
      </div>
      <p className="small">You can switch later, in Settings.</p>
    </>
  );
}

export function Gate() {
  const step = useStep();
  if (step === "done") return null;
  return (
    <div className="gate" data-step={step}>
      {step === "sign-in" && <SignIn />}
      {step === "waiting" && (
        <>
          <h2 role="status">Welcome back</h2>
          <p>Opening your wallet…</p>
          <button type="button" className="plain" onClick={() => void signOut()}>
            Sign in another way
          </button>
        </>
      )}
      {step === "again" && (
        <>
          <h2>Is it still you?</h2>
          <p>This browser has no PIN for your wallet. Sign in with Google again, then make a new one.</p>
          <AgainButton />
          <button type="button" className="plain" onClick={() => void signOut()}>
            Sign in another way
          </button>
        </>
      )}
      {step === "pin" && <MakePin />}
      {step === "remembering" && (
        <>
          <h2 role="status">Welcome</h2>
          <p>Looking for your last visit…</p>
        </>
      )}
      {step === "character" && <Choose />}
    </div>
  );
}
