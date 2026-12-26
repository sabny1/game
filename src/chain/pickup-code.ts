// The pickup code is the only thing that lets a merchant take the payment, and
// its hash is public. It therefore needs enough randomness that nobody can
// search for it: 16 characters of 5 bits each is 80 bits.

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford base32
const LENGTH = 16;

export function createPickupCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(LENGTH));
  return Array.from(bytes, (byte) => ALPHABET[byte % 32]).join("");
}

/** Forgives spacing, dashes, case and lookalike letters in a typed code. */
export function normalizePickupCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
}

export const formatPickupCode = (code: string) => code.replace(/(.{4})(?=.)/g, "$1-");

export const pickupCodeBytes = (code: string) =>
  new TextEncoder().encode(normalizePickupCode(code));

export async function hashPickupCode(code: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", pickupCodeBytes(code)));
}
