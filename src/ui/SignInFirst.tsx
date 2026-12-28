// Stands in front of what costs something, for guests, except the two demo shops. The sign-in itself is that of src/account.
import { useEffect, useRef } from "react";
import { signOut, useAccount } from "../account/account.ts";
import { useAsk } from "../game/paying.ts";

const close = () => useAsk.setState({ wish: null });

export function SignInFirst() {
  const wish = useAsk((s) => s.wish);
  const guest = useAccount((s) => s.kind === "guest");
  const box = useRef<HTMLDialogElement>(null);
  const open = Boolean(wish) && guest;
  useEffect(() => {
    if (open) box.current?.showModal();
    else box.current?.close();
  }, [open]);
  return (
    <dialog ref={box} className="sign-first" aria-labelledby="sign-first" onClose={close} onKeyDown={(event) => event.stopPropagation()}>
      <h2 id="sign-first">Sign in to {wish ?? "pay"}</h2>
      <p>You are playing as a guest, so you can order from the two demo shops. For everything else, continue with Google or connect a Stellar wallet. With Google your wallet is made for you.</p>
      <div>
        <button type="button" onClick={() => void signOut()}>
          Sign in
        </button>
        <button type="button" className="plain" onClick={close}>
          Keep looking around
        </button>
      </div>
      <small>This takes you back to the start screen.</small>
    </dialog>
  );
}
