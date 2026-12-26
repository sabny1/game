// The PIN that stands between an open game and a payment.
//
// It is a lock on this game, not on the wallet: only its salted fingerprint is kept,
// in this browser, and a new browser asks for a new PIN after signing in.
const TURNS = 310_000;
export const PIN_LENGTH = 6;
/** Wrong tries in a row before the PIN is thrown away. */
export const TRIES = 5;

interface Kept {
  salt: string;
  print: string;
  wrong: number;
}
const slot = (address: string) => `mampir.pin.${address}`;
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

async function fingerprint(pin: string, salt: string): Promise<string> {
  const text = new TextEncoder();
  const base = await crypto.subtle.importKey("raw", text.encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: text.encode(salt), iterations: TURNS }, base, 256);
  return hex(new Uint8Array(bits));
}

function read(address: string): Kept | null {
  try {
    const kept = JSON.parse(localStorage.getItem(slot(address)) ?? "null") as Partial<Kept> | null;
    if (typeof kept?.salt !== "string" || typeof kept.print !== "string") return null;
    return { salt: kept.salt, print: kept.print, wrong: typeof kept.wrong === "number" ? kept.wrong : 0 };
  } catch {
    return null;
  }
}
const write = (address: string, kept: Kept) => localStorage.setItem(slot(address), JSON.stringify(kept));

export const hasPin = (address: string) => read(address) !== null;
export const forgetPin = (address: string) => localStorage.removeItem(slot(address));

/** What is wrong with a new PIN, or null when it will do. */
export function pinProblem(pin: string): string | null {
  if (!/^\d+$/.test(pin) || pin.length !== PIN_LENGTH) return `Use ${PIN_LENGTH} digits.`;
  const steps = new Set([...pin].slice(1).map((digit, i) => Number(digit) - Number(pin[i])));
  if (steps.size === 1 && [0, 1, -1].includes([...steps][0]!)) return "That one is easy to guess. Try another.";
  return null;
}

export async function savePin(address: string, pin: string): Promise<void> {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  write(address, { salt, print: await fingerprint(pin, salt), wrong: 0 });
}

/** How many tries are left after this one, or "right". At zero the PIN is gone. */
export async function checkPin(address: string, pin: string): Promise<"right" | number> {
  const kept = read(address);
  if (!kept) return 0;
  // Counted before the answer is known, so closing the page does not win a free try.
  write(address, { ...kept, wrong: kept.wrong + 1 });
  if (kept.wrong < TRIES && (await fingerprint(pin, kept.salt)) === kept.print) {
    write(address, { ...kept, wrong: 0 });
    return "right";
  }
  const left = Math.max(0, TRIES - kept.wrong - 1);
  if (left === 0) forgetPin(address);
  return left;
}
