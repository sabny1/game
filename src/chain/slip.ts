// Address slips. The buyer's browser seals the address so that only the seller can
// read it; the chain only ever sees the fingerprint of the sealed text.
//
// A slip is ECIES made of what every browser has: a throwaway P-256 key, ECDH with
// the seller's key, HKDF-SHA256, AES-256-GCM. The shop is bound in as extra data, so
// a slip for one shop does not open as if it were meant for another.

export interface Address {
  name: string;
  phone: string;
  street: string;
  city: string;
  postcode: string;
  note: string;
}

const PREFIX = "MAMPIR1.";
const POINT = 65;
const IV = 12;
const CURVE = { name: "ECDH", namedCurve: "P-256" } as const;
/** Every slip is padded to a whole number of these, so its length says little. */
const BLOCK = 256;
/** Longest slip worth trying to open. */
const LONGEST = 4000;

/** The longest text accepted per field, and whether it must be filled in. */
export const FIELDS: Record<keyof Address, { most: number; needed: boolean }> = {
  name: { most: 60, needed: true },
  phone: { most: 20, needed: true },
  street: { most: 160, needed: true },
  city: { most: 60, needed: true },
  postcode: { most: 10, needed: true },
  note: { most: 120, needed: false },
};

const text = new TextEncoder();
const bytes = (data: ArrayBuffer | Uint8Array) => new Uint8Array(data as ArrayBuffer) as Uint8Array<ArrayBuffer>;
/** A copy with its own buffer, which is what WebCrypto wants. */
const own = (data: Uint8Array) => Uint8Array.from(data);

const toBase64 = (data: Uint8Array) =>
  btoa(String.fromCharCode(...data)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromBase64 = (data: string) =>
  Uint8Array.from(atob(data.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** Which shop a slip is for. Part of what is sealed, without being secret. */
export const slipContext = (contractId: string, shop: number) => `${contractId}:${shop}`;

/** What keeps an address from being used, by field. Empty when it is fine. */
export function checkAddress(address: Address): Partial<Record<keyof Address, string>> {
  const wrong: Partial<Record<keyof Address, string>> = {};
  for (const [field, { most, needed }] of Object.entries(FIELDS) as [keyof Address, { most: number; needed: boolean }][]) {
    const value = address[field].trim();
    if (needed && !value) wrong[field] = "Needed for the parcel.";
    else if (value.length > most) wrong[field] = `At most ${most} characters.`;
  }
  if (!wrong.phone && !/^\+?[\d\s-]{8,}$/.test(address.phone.trim())) wrong.phone = "Digits only, at least 8.";
  if (!wrong.postcode && !/^[\dA-Za-z][\dA-Za-z\s-]{2,}$/.test(address.postcode.trim())) wrong.postcode = "Check the postal code.";
  return wrong;
}

async function sharedKey(own_: CryptoKey, theirs: CryptoKey, throwaway: Uint8Array, use: KeyUsage) {
  const secret = await crypto.subtle.deriveBits({ name: "ECDH", public: theirs }, own_, 256);
  const base = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: own(throwaway), info: text.encode("mampir address slip 1") },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    [use],
  );
}

const importPoint = (point: Uint8Array) => crypto.subtle.importKey("raw", own(point), CURVE, false, []);

/** Seals an address for the shop whose public key is `seal`. */
export async function sealSlip(address: Address, seal: Uint8Array, context: string): Promise<string> {
  const clean = Object.fromEntries((Object.keys(FIELDS) as (keyof Address)[]).map((f) => [f, address[f].trim()]));
  const plain = text.encode(JSON.stringify(clean));
  // Spaces at the end change nothing for JSON.
  const padded = new Uint8Array(Math.ceil(plain.length / BLOCK) * BLOCK).fill(32);
  padded.set(plain);
  const throwaway = await crypto.subtle.generateKey(CURVE, true, ["deriveBits"]);
  const point = bytes(await crypto.subtle.exportKey("raw", throwaway.publicKey));
  const iv = crypto.getRandomValues(new Uint8Array(IV));
  const key = await sharedKey(throwaway.privateKey, await importPoint(seal), point, "encrypt");
  const sealed = bytes(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: text.encode(context) }, key, padded));
  return PREFIX + toBase64(Uint8Array.from([...point, ...iv, ...sealed]));
}

/** Strips what chat apps add around a pasted slip. */
export const tidySlip = (pasted: string) => pasted.replace(/\s+/g, "");

/** Opens a slip with the seller's private key. Fails on any other key, shop or text. */
export async function openSlip(slip: string, key: CryptoKey, context: string): Promise<Address> {
  const tidy = tidySlip(slip);
  if (!tidy.startsWith(PREFIX) || tidy.length > LONGEST) throw new Error("That is not an address slip.");
  try {
    const data = fromBase64(tidy.slice(PREFIX.length));
    const [point, iv, sealed] = [data.slice(0, POINT), data.slice(POINT, POINT + IV), data.slice(POINT + IV)];
    const shared = await sharedKey(key, await importPoint(point), point, "decrypt");
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: text.encode(context) }, shared, sealed);
    const found = JSON.parse(new TextDecoder().decode(plain)) as Record<string, unknown>;
    // Written by a stranger, so take only the fields we know, as text of a sane length.
    return Object.fromEntries(
      Object.entries(FIELDS).map(([field, { most }]) => [field, String(found[field] ?? "").slice(0, most)]),
    ) as unknown as Address;
  } catch {
    throw new Error("This slip does not open with your key. It may be cut short or meant for another shop.");
  }
}

/** The fingerprint that goes into the contract with the order. */
export async function hashSlip(slip: string): Promise<Uint8Array> {
  return bytes(await crypto.subtle.digest("SHA-256", text.encode(tidySlip(slip))));
}

/** A seller's key pair. The private half cannot be exported unless asked for. */
export const createSealKeys = (exportable = false) => crypto.subtle.generateKey(CURVE, exportable, ["deriveBits"]);
export const publicPoint = async (key: CryptoKey) => bytes(await crypto.subtle.exportKey("raw", key));
export const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((v, i) => v === b[i]);
