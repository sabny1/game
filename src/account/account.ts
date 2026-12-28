// Who is playing: a guest, someone signed in with Google, or someone with a Stellar
// wallet of their own. Nothing here ever holds the private key of the last two.
import { create } from "zustand";
import { keySigner, type Signer } from "../chain/signer.ts";
import { createKey, loadKey } from "../shop/keys.ts";
import { checkPin, forgetPin, hasPin, savePin } from "./pin.ts";

export type Kind = "guest" | "google" | "wallet";
export type Character = "man" | "woman";

const ACCOUNT = "mampir.account";
const CHARACTER = "mampir.character";

interface Saved {
  kind: Kind;
  address: string;
  /** Which wallet app, for someone who brought their own. */
  app?: string;
}

/** Accepts only what this version can use. */
export function parseAccount(data: unknown): Saved | null {
  const { kind, address, app } = (data ?? {}) as Partial<Saved>;
  if (typeof address !== "string" || !/^G[A-Z2-7]{55}$/.test(address)) return null;
  if (kind === "guest" || kind === "google") return { kind, address };
  return kind === "wallet" && typeof app === "string" ? { kind, address, app } : null;
}
function readAccount(): Saved | null {
  try {
    return parseAccount(JSON.parse(localStorage.getItem(ACCOUNT) ?? "null"));
  } catch {
    return null;
  }
}
function readCharacter(): Character | null {
  const saved = globalThis.localStorage?.getItem(CHARACTER);
  return saved === "man" || saved === "woman" ? saved : null;
}

interface PinRequest {
  /** What the PIN is for, in the player's words. */
  reason: string;
  done(approved: boolean): void;
}

interface AccountState {
  kind: Kind | null;
  address: string | null;
  /** Null while a Google sign-in is still being picked up again. */
  signer: Signer | null;
  /** Whether the current address has a PIN in this browser. */
  pin: boolean;
  /** When Google last said who this is, by the clock of this visit. Null when only this browser remembers. */
  provenAt: number | null;
  character: Character | null;
  /** The chain was asked for their saved game, or took too long to answer. */
  remembered: boolean;
  busy: Kind | null;
  error: string | null;
  asking: PinRequest | null;
}

export const useAccount = create<AccountState>(() => ({
  kind: null,
  address: null,
  signer: null,
  pin: false,
  provenAt: null,
  character: readCharacter(),
  remembered: false,
  busy: null,
  error: null,
  asking: null,
}));
const set = useAccount.setState;

export type Step = "sign-in" | "waiting" | "again" | "pin" | "remembering" | "character" | "done";
/** What still stands between this person and the game. */
export function stepOf({ kind, signer, pin, provenAt, character, remembered }: Pick<AccountState, "kind" | "signer" | "pin" | "provenAt" | "character" | "remembered">): Step {
  if (!kind) return "sign-in";
  if (!signer) return "waiting";
  // The PIN is gone but the sign-in is not: whoever holds this device may have wiped it.
  if (kind === "google" && !pin) return provenAt === null ? "again" : "pin";
  if (character) return "done";
  return remembered ? "character" : "remembering";
}

/** Lets someone in and remembers how, for the next visit. */
export function enter(kind: Kind, signer: Signer, app?: string) {
  const { address } = signer;
  localStorage.setItem(ACCOUNT, JSON.stringify({ kind, address, app } satisfies Saved));
  set({ kind, address, signer, pin: hasPin(address), busy: null, error: null });
}

export function playAsGuest() {
  enter("guest", keySigner(loadKey("buyer") ?? createKey("buyer")));
}

export async function connectWallet() {
  if (useAccount.getState().busy) return;
  set({ busy: "wallet", error: null });
  try {
    const { pickWallet } = await import("./own-wallet.ts");
    const picked = await pickWallet();
    if (picked) enter("wallet", picked.signer, picked.app);
  } catch (error) {
    set({ error: messageOf(error) });
  } finally {
    set({ busy: null });
  }
}

/** Wallet apps throw all sorts of things. */
export function messageOf(error: unknown): string {
  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === "string" && message ? message.split("\n")[0]!.slice(0, 200) : "That did not work. Please try again.";
}

export const signInWithGoogle = () => set({ busy: "google", error: null });
/** The sign-in with Google stopped, or it had run out. */
export function googleFailed(error: string | null) {
  if (useAccount.getState().kind === "google") localStorage.removeItem(ACCOUNT);
  set({ kind: null, address: null, signer: null, provenAt: null, busy: null, error });
}

/** Google itself has just said who this is, not only this browser. */
export const googleProved = () => set({ provenAt: performance.now() });
/** How long that is enough to show the private key. */
export const PROOF_LASTS = 5 * 60_000;
export const isProven = () => {
  const { provenAt } = useAccount.getState();
  return provenAt !== null && performance.now() - provenAt < PROOF_LASTS;
};

const AGAIN = "mampir.sign-in-again";
/** Out of Google and straight back in. The PIN, the character and the place in town stay. */
export async function signInAgain() {
  if (!google.leave) throw new Error("The wallet is not ready yet. Try again in a moment.");
  await google.leave();
  sessionStorage.setItem(AGAIN, "yes");
  location.reload();
}

export function chooseCharacter(character: Character) {
  localStorage.setItem(CHARACTER, character);
  set({ character });
}

export async function makePin(pin: string) {
  const { address } = useAccount.getState();
  if (!address) return;
  if (useAccount.getState().provenAt === null) throw new Error("Sign in with Google again first.");
  await savePin(address, pin);
  set({ pin: true });
}

/** Thrown when someone changes their mind, which is not an error worth showing. */
export class Cancelled extends Error {
  override name = "Cancelled";
}

/** Asks for the PIN where one is used. A wallet of your own asks for itself, and a guest has none. */
export async function approve(reason: string): Promise<void> {
  if (useAccount.getState().kind !== "google") return;
  const approved = await new Promise<boolean>((done) => {
    useAccount.getState().asking?.done(false);
    set({ asking: { reason, done } });
  });
  if (!approved) throw new Cancelled("Not approved.");
}

/** Answers an open request with a PIN. Returns what to tell the player, or null when it was right. */
export async function answerPin(pin: string): Promise<string | null> {
  const { asking, address } = useAccount.getState();
  if (!asking || !address) return null;
  const answer = await checkPin(address, pin);
  // Closed or replaced while the PIN was being checked.
  if (useAccount.getState().asking !== asking) return null;
  if (answer === "right") {
    set({ asking: null });
    asking.done(true);
    return null;
  }
  if (answer > 0) return `That is not your PIN. ${answer} ${answer === 1 ? "try" : "tries"} left.`;
  closePin();
  await signOut();
  return null;
}
export function closePin() {
  const { asking } = useAccount.getState();
  set({ asking: null });
  asking?.done(false);
}

/** Things only the Google part can do. It fills them in when it is there. */
export const google: { reveal: (() => Promise<void>) | null; leave: (() => Promise<void>) | null } = { reveal: null, leave: null };

/** Thrown when Google has to say who this is before going on. */
export class NotProven extends Error {
  override name = "NotProven";
}

/** Shows the private key in a window of the wallet provider, which this page cannot read. */
export async function revealKey() {
  if (!isProven()) throw new NotProven("Sign in with Google again first.");
  await approve("see your private key");
  if (!google.reveal) throw new Error("The wallet is not ready yet. Try again in a moment.");
  await google.reveal();
}

/** The page starts over, so nothing of one account is left for the next. */
export async function signOut() {
  const { kind, address } = useAccount.getState();
  if (kind === "google") {
    await google.leave?.().catch(() => {});
    if (address) forgetPin(address);
  }
  localStorage.removeItem(ACCOUNT);
  // The next account has its own character, which its saved game brings back.
  localStorage.removeItem(CHARACTER);
  location.reload();
}

/** Google sends people back with these in the address. */
export const isBackFromGoogle = () => new URLSearchParams(globalThis.location?.search ?? "").has("privy_oauth_code");

/** Picks up where this browser left off. */
export function resume() {
  if (useAccount.getState().kind || useAccount.getState().busy) return;
  if (isBackFromGoogle()) return signInWithGoogle();
  if (globalThis.sessionStorage?.getItem(AGAIN)) {
    sessionStorage.removeItem(AGAIN);
    return signInWithGoogle();
  }
  const saved = readAccount();
  if (!saved) return;
  if (saved.kind === "google") return set({ kind: "google", address: saved.address, pin: hasPin(saved.address) });
  if (saved.kind === "guest") return playAsGuest();
  set({
    kind: "wallet",
    address: saved.address,
    signer: { address: saved.address, signTransaction: async (xdr) => (await import("./own-wallet.ts")).signWith(saved.app!, saved.address, xdr) },
  });
}
