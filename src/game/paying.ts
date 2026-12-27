// Who may pay. A guest can look at and try on everything, but whatever costs something, real test
// money or play money, asks for an account first: Google, which brings a wallet along, or a wallet.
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
