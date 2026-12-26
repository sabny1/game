// Asks for the PIN over whatever is open.
import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { answerPin, closePin, useAccount } from "./account.ts";
import { PinField } from "./Gate.tsx";
import { PIN_LENGTH } from "./pin.ts";
import "./account.css";

function Ask({ reason }: { reason: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [pin, setPin] = useState("");
  const [wrong, setWrong] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    // The game holds the mouse while driving and walking.
    document.exitPointerLock?.();
    dialog.current?.showModal();
  }, []);

  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (checking || pin.length !== PIN_LENGTH) return;
    setChecking(true);
    void answerPin(pin).then((said) => {
      setChecking(false);
      setWrong(said);
      setPin("");
    });
  };
  return (
    // Keys stay in here: outside, Escape leaves the counter and letters steer the game.
    <dialog ref={dialog} className="ask-pin" onCancel={closePin} onKeyDown={(e) => e.stopPropagation()} aria-labelledby="ask-pin">
      <form onSubmit={submit} noValidate>
        <h2 id="ask-pin">Enter your PIN to {reason}</h2>
        <PinField label="PIN" value={pin} onChange={setPin} disabled={checking} focus />
        {wrong && (
          <p className="wrong" role="alert">
            {wrong}
          </p>
        )}
        <div className="answers">
          <button type="button" onClick={closePin}>
            Cancel
          </button>
          <button type="submit" className="main" disabled={checking || pin.length !== PIN_LENGTH}>
            {checking ? "Checking…" : "Confirm"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function PinDialog() {
  const asking = useAccount((s) => s.asking);
  return asking && <Ask key={asking.reason} reason={asking.reason} />;
}
