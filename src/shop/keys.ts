// Testnet keys made in this browser. They hold valueless test assets only, stay
// in this browser's storage, and are never shown, logged or sent anywhere.
import { Keypair } from "@stellar/stellar-sdk";

export type Role = "buyer" | "merchant" | "seller";
const slot = (role: Role) => `mampir.${role}.testnet`;

export function loadKey(role: Role): Keypair | null {
  const secret = localStorage.getItem(slot(role));
  if (!secret) return null;
  try {
    return Keypair.fromSecret(secret);
  } catch {
    localStorage.removeItem(slot(role));
    return null;
  }
}

export function createKey(role: Role): Keypair {
  const key = Keypair.random();
  localStorage.setItem(slot(role), key.secret());
  return key;
}
