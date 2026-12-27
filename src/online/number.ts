// The phone number of a player. It is worked out from the public address of their wallet, so
// nobody hands numbers out and it is the same on every device. The number is only the short way
// to write an address: whoever is meant is always the whole address. The server reads this too.

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
/** The 32 bytes inside a Stellar key that starts with this letter. Its own check sum has to be right. */
export function bytesOf(key: string, first: "G" | "S"): Uint8Array<ArrayBuffer> | null {
  if (key[0] !== first || !/^[A-Z2-7]{56}$/.test(key)) return null;
  const bytes: number[] = [];
  let [held, bits] = [0, 0];
  for (const letter of key) {
    held = (held << 5) | LETTERS.indexOf(letter);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((held >> bits) & 0xff);
      held &= (1 << bits) - 1;
    }
  }
  let crc = 0;
  for (const byte of bytes.slice(0, 33)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return (bytes[33]! | (bytes[34]! << 8)) === crc ? Uint8Array.from(bytes.slice(1, 33)) : null;
}

/** Eight digits. */
export function numberOf(address: string): string {
  // FNV-1a, 64 bits.
  let hash = 0xcbf29ce484222325n;
  for (const letter of address) hash = BigInt.asUintN(64, (hash ^ BigInt(letter.charCodeAt(0))) * 0x100000001b3n);
  return String(hash % 100_000_000n).padStart(8, "0");
}
export const showNumber = (address: string) => numberOf(address).replace(/(\d{4})(\d{4})/, "$1 $2");

// ---- Proof that a number is one's own ----
// The wallet signs once, for a key that this browser made. After that the browser's key answers
// for the number, so no wallet has to ask at every visit. What the wallet signs is a transaction
// that no network would ever take: its number in the row is 0, which is always in the past.

export const GRANT = "ngalamverse phone";
/** The longest a grant may last, in seconds. */
export const GRANT_LASTS = 30 * 86_400;
export interface Proof {
  who: string;
  /** Public half of the browser's own key, and until when it speaks for the address (seconds since 1970). */
  key: string;
  until: number;
  /** The wallet's signature under the grant, and the browser key's under the server's question. */
  grant: string;
  sign: string;
}
export const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
export const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));
/** What the browser's key signs: the server asks something else on every connection. */
export const answerTo = (nonce: string) => new TextEncoder().encode(`${GRANT} ${nonce}`);

const TESTNET = "Test SDF Network ; September 2015";
const sha256 = async (bytes: Uint8Array<ArrayBuffer>) => new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
/** The fingerprint of the grant as a wallet signs it. tests/online.test.ts compares it with the Stellar SDK. */
export async function grantHash(who: string, key: string, until: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const [owner, mine] = [bytesOf(who, "G"), fromHex(key)];
  if (!owner || mine.length !== 32) return null;
  const name = new TextEncoder().encode(GRANT);
  const out: number[] = [];
  const word = (n: number) => out.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
  out.push(...(await sha256(new TextEncoder().encode(TESTNET))));
  word(2); // A transaction.
  word(0);
  out.push(...owner);
  word(100);
  word(0), word(0); // Its number in the row.
  word(1), word(0), word(0), word(0), word(until); // From any time until then.
  word(0); // No memo.
  word(1), word(0), word(10); // One step: writing down an entry.
  word(name.length);
  out.push(...name, ...Array<number>((4 - (name.length % 4)) % 4).fill(0));
  word(1), word(32);
  out.push(...mine);
  word(0);
  return sha256(Uint8Array.from(out));
}

const signedBy = async (key: Uint8Array<ArrayBuffer>, signature: string, words: Uint8Array<ArrayBuffer>) =>
  crypto.subtle.verify("Ed25519", await crypto.subtle.importKey("raw", key, "Ed25519", false, ["verify"]), fromHex(signature), words);
/** Whether this really is the owner of the address. `now` in milliseconds. */
export async function proves({ who, key, until, grant, sign }: Proof, nonce: string, now: number): Promise<boolean> {
  if (until * 1000 < now || until * 1000 > now + (GRANT_LASTS + 3600) * 1000) return false;
  const [owner, hash] = [bytesOf(who, "G"), await grantHash(who, key, until)];
  if (!owner || !hash) return false;
  try {
    return (await signedBy(owner, grant, hash)) && (await signedBy(fromHex(key), sign, answerTo(nonce)));
  } catch {
    return false;
  }
}
