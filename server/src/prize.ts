// Makes out a prize in the words that the Griya contract checks: race_words in contracts/griya.
import { bytesOf } from "../../src/online/number.ts";
import type { PrizeWords } from "../../src/online/protocol.ts";

/** The 32 bytes inside a Stellar secret key. */
export function seedOf(secret: string): Uint8Array<ArrayBuffer> {
  const seed = bytesOf(secret, "S");
  if (!seed) throw new Error("That is not a Stellar secret key.");
  return seed;
}
/** What comes before the 32 bytes in the only form that WebCrypto takes a private key in. */
const PKCS8 = [0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20];
export const refereeKey = (secret: string) => crypto.subtle.importKey("pkcs8", Uint8Array.from([...PKCS8, ...seedOf(secret)]), { name: "Ed25519" }, false, ["sign"]);

const COIN = 10_000_000n;
export function raceWords(contract: string, who: string, race: number, coins: number): Uint8Array<ArrayBuffer> {
  const text = new TextEncoder().encode(`ngalamverse race${contract}${who}`);
  const words = new Uint8Array(text.length + 24);
  words.set(text);
  const view = new DataView(words.buffer);
  view.setBigUint64(text.length, BigInt(race));
  // The upper half of a small positive number is zero.
  view.setBigUint64(text.length + 16, BigInt(coins) * COIN);
  return words;
}
export async function makePrize(key: CryptoKey, contract: string, who: string, race: number, coins: number): Promise<PrizeWords> {
  const signed = new Uint8Array(await crypto.subtle.sign("Ed25519", key, raceWords(contract, who, race, coins)));
  return { contract, race, coins, signature: Array.from(signed, (byte) => byte.toString(16).padStart(2, "0")).join("") };
}
