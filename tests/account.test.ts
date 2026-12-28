import { Account, Asset, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NETWORK } from "../src/chain/network.ts";
import { hashSigner, keySigner } from "../src/chain/signer.ts";

const data = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => data.get(k) ?? null,
  setItem: (k: string, v: string) => void data.set(k, v),
  removeItem: (k: string) => void data.delete(k),
});
beforeEach(() => data.clear());

const key = Keypair.random();
const me = key.publicKey();
const unsigned = () =>
  new TransactionBuilder(new Account(me, "1"), { fee: "100", networkPassphrase: NETWORK.passphrase })
    .addOperation(Operation.payment({ destination: me, asset: Asset.native(), amount: "1" }))
    .setTimeout(60)
    .build();
const hexOf = (bytes: Uint8Array) => `0x${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}` as const;
const bytesOf = (hex: string) => Uint8Array.from(hex.slice(2).match(/../g)!, (pair) => Number.parseInt(pair, 16));

describe("signers", () => {
  it("signs the same through a wallet that only takes hashes", async () => {
    const tx = unsigned();
    const byHash = hashSigner(me, async (hash) => hexOf(key.sign(bytesOf(hash) as never)));
    const [a, b] = await Promise.all([byHash, keySigner(key)].map((s) => s.signTransaction(tx.toXDR())));
    expect(a!.signedTxXdr).toBe(b!.signedTxXdr);
  });

  it("refuses a signature made by another key", async () => {
    const stranger = hashSigner(me, async (hash) => hexOf(Keypair.random().sign(bytesOf(hash) as never)));
    await expect(stranger.signTransaction(unsigned().toXDR())).rejects.toThrow(/signature/i);
  });
});

describe("PIN", () => {
  it("refuses short and obvious ones", async () => {
    const { pinProblem } = await import("../src/account/pin.ts");
    for (const bad of ["", "12345", "1234567", "12a456", "111111", "123456", "654321"]) expect(pinProblem(bad), bad).not.toBeNull();
    expect(pinProblem("274913")).toBeNull();
  });

  it("knows the right one, never keeps it readable, and is gone after five wrong ones", async () => {
    const { savePin, checkPin, hasPin } = await import("../src/account/pin.ts");
    await savePin(me, "274913");
    expect([...data.values()].join()).not.toContain("274913");
    expect(await checkPin(me, "000001")).toBe(4);
    expect(await checkPin(me, "274913")).toBe("right");
    for (const left of [4, 3, 2, 1, 0]) expect(await checkPin(me, "000001")).toBe(left);
    expect(hasPin(me)).toBe(false);
    expect(await checkPin(me, "274913")).toBe(0);
  });
});

describe("account", () => {
  it("reads only what it wrote", async () => {
    const { parseAccount } = await import("../src/account/account.ts");
    expect(parseAccount({ kind: "google", address: me, extra: 1 })).toEqual({ kind: "google", address: me });
    expect(parseAccount({ kind: "wallet", address: me, app: "freighter" })).toEqual({ kind: "wallet", address: me, app: "freighter" });
    for (const bad of [null, 3, {}, { kind: "guest" }, { kind: "wallet", address: me }, { kind: "boss", address: me }, { kind: "guest", address: "x" }])
      expect(parseAccount(bad)).toBeNull();
  });

  it("asks one thing at a time", async () => {
    const { stepOf } = await import("../src/account/account.ts");
    const signer = keySigner(key);
    const nobody = { kind: null, signer: null, pin: false, provenAt: null, character: null, remembered: false };
    expect(stepOf(nobody)).toBe("sign-in");
    expect(stepOf({ ...nobody, kind: "google" })).toBe("waiting");
    expect(stepOf({ ...nobody, kind: "google", signer })).toBe("again");
    expect(stepOf({ ...nobody, kind: "google", signer, provenAt: 1 })).toBe("pin");
    expect(stepOf({ ...nobody, kind: "google", signer, pin: true })).toBe("remembering");
    expect(stepOf({ ...nobody, kind: "google", signer, pin: true, remembered: true })).toBe("character");
    expect(stepOf({ ...nobody, kind: "guest", signer, remembered: true })).toBe("character");
    expect(stepOf({ ...nobody, kind: "guest", signer, character: "man" })).toBe("done");
  });

  it("asks only Google players for a PIN, and keeps orders of accounts apart", async () => {
    const { approve, answerPin, Cancelled, closePin, enter, googleProved, makePin, useAccount } = await import("../src/account/account.ts");
    const { accountSlot } = await import("../src/shop/store.ts");
    enter("guest", keySigner(key));
    await approve("pay");
    expect(accountSlot("order")).toBe("order");

    enter("google", keySigner(key));
    expect(accountSlot("order")).toBe(`order.${me}`);
    googleProved();
    await makePin("274913");
    const paid = approve("pay 1 USDC");
    expect(await answerPin("274913")).toBeNull();
    await paid;
    const dropped = approve("pay 2 USDC");
    closePin();
    await expect(dropped).rejects.toBeInstanceOf(Cancelled);
    expect(useAccount.getState().asking).toBeNull();
  }, 60_000);

  it("wants Google to say who it is before a new PIN or the private key", async () => {
    const { answerPin, enter, google, googleProved, makePin, NotProven, PROOF_LASTS, revealKey, stepOf, useAccount } = await import("../src/account/account.ts");
    const { hasPin } = await import("../src/account/pin.ts");
    const shown = vi.fn(async () => {});
    google.reveal = shown;
    useAccount.setState({ provenAt: null });
    // The browser still remembers the sign-in, and somebody wiped the PIN.
    enter("google", keySigner(key));
    expect(stepOf(useAccount.getState())).toBe("again");
    await expect(makePin("274913")).rejects.toThrow(/Google/);
    expect(hasPin(me)).toBe(false);
    await expect(revealKey()).rejects.toBeInstanceOf(NotProven);

    googleProved();
    expect(stepOf(useAccount.getState())).toBe("pin");
    await makePin("274913");
    const seen = revealKey();
    expect(shown).not.toHaveBeenCalled();
    await answerPin("274913");
    await seen;
    expect(shown).toHaveBeenCalledTimes(1);

    // Paying still needs the PIN alone, the key needs Google once more.
    useAccount.setState({ provenAt: performance.now() - PROOF_LASTS - 1 });
    await expect(revealKey()).rejects.toBeInstanceOf(NotProven);
    expect(useAccount.getState().asking).toBeNull();
  }, 60_000);

  it("goes to Google and back without losing the PIN, and only once", async () => {
    const { google, googleProved, makePin, enter, resume, signInAgain, useAccount } = await import("../src/account/account.ts");
    const { hasPin } = await import("../src/account/pin.ts");
    const [kept, reload, leave] = [new Map<string, string>(), vi.fn(), vi.fn(async () => {})];
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    vi.stubGlobal("location", { search: "", reload });
    enter("google", keySigner(key));
    googleProved();
    await makePin("274913");
    google.leave = null;
    await expect(signInAgain()).rejects.toThrow(/not ready/);
    expect(reload).not.toHaveBeenCalled();
    google.leave = leave;
    await signInAgain();
    expect(leave).toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
    expect(hasPin(me)).toBe(true);

    // The page starts over.
    useAccount.setState({ kind: null, address: null, signer: null, provenAt: null, busy: null });
    resume();
    expect(useAccount.getState().busy).toBe("google");
    useAccount.setState({ busy: null });
    resume();
    expect(useAccount.getState()).toMatchObject({ kind: "google", busy: null, pin: true });
  }, 60_000);
});
