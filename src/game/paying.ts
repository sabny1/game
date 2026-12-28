// Who may pay. The two demo shops are open to guests, who pay with the test USDC of the wallet in their
// browser. Everything else that costs something asks for an account first: Google, which brings a wallet
// along, or a wallet.
import { create } from "zustand";
import { useAccount } from "../account/account.ts";

/** What a guest wanted to do, for the question on screen. Nothing means nobody is asked. */
export const useAsk = create<{ wish: string | null }>(() => ({ wish: null }));
export const mayPay = () => useAccount.getState().kind !== "guest";
/** True for whoever may go on. A guest is asked to sign in instead. */
export function paysFor(wish: string): boolean {
  if (mayPay()) return true;
  if (globalThis.document?.pointerLockElement) document.exitPointerLock();
  useAsk.setState({ wish });
  return false;
}
