// What a player and the server of the town say to each other. Both sides import this file, and
// each checks what it hears. No e-mail. An address goes to the server, which needs it to make out
// a prize, and to the others only for whoever switched their phone number on: the number is made
// from it. Text somebody wrote goes to one person only, never over anybody's head.
import { isName } from "./names.ts";
import type { Proof } from "./number.ts";

export const VERSION = 2;
/** The most players in town at once. */
export const MOST = 24;
/** Milliseconds between two of the server's pictures of the town, and between two of a player's own. */
export const BEAT = 125;

export const ON_FOOT = 0, ON_BIKE = 1, IN_CAR = 2, SEATED = 3;
export type How = 0 | 1 | 2 | 3;
/** x, z, heading, how, speed, steering, height above the ground. */
export type At = [x: number, z: number, heading: number, how: How, speed: number, steer: number, lift: number];

/** Only what others can see anyway. Measurements stay in the browser. */
export interface Look {
  woman: boolean;
  /** Kind and colour of what was bought, or null for the clothes they came in. */
  top: [kind: number, rgb: number] | null;
  bottom: [kind: number, rgb: number] | null;
  /** The car is the electric one. */
  volt: boolean;
  /** Number of the paint in src/game/car-parts.ts, or null for the one it came with. */
  paint: number | null;
}
export interface Person {
  id: number;
  name: number;
  look: Look;
  at: At;
  racing: boolean;
  /** Address of whoever has their number switched on and proved that it is theirs. */
  phone: string | null;
}

export const LINES = ["Halo!", "Ayo balapan!", "Ayo ngopi!", "Ikut aku", "Tunggu sebentar", "Mantap!", "Makasih!", "Sampai ketemu"] as const;

export type FromPlayer =
  | { t: "hello"; v: number; name: number; look: Look; at: At; who?: string }
  | { t: "at"; at: At }
  | { t: "look"; look: Look }
  | { t: "say"; line: number }
  | { t: "ask"; to: number }
  | { t: "answer"; to: number; yes: boolean }
  | { t: "quit" }
  | ({ t: "phone" } & Proof)
  | { t: "text"; to: string; ref: number; text: string }
  | Call<{ to: string }>;

/** Letters in one message. */
export const MOST_TEXT = 240;
/** One step of a phone call. The sound itself goes from browser to browser, not through the server.
    `ring` and `take` bring along how the two reach each other (SDP). */
export type CallStep = "ring" | "take" | "no" | "busy" | "end" | "gone";
type Call<Who> = { t: "call"; call: string; step: CallStep; sdp?: string } & Who;

/** Why nothing came of an invitation. */
export type Why = "no" | "gone" | "busy" | "late" | "soon";
export type How_ = "won" | "lost" | "over";
export interface PrizeWords {
  contract: string;
  /** Milliseconds since 1970, which also numbers the race. */
  race: number;
  /** Whole coins, and the signature in hex. */
  coins: number;
  signature: string;
}
export type FromServer =
  /** `nonce` is what a phone proves itself with. */
  | { t: "hi"; you: number; people: Person[]; nonce: string }
  /** Null when the proof was not good. */
  | { t: "phone"; id: number; who: string | null }
  | { t: "text"; from: string; name: number; text: string }
  | { t: "sent"; ref: number; ok: boolean }
  | Call<{ from: string; name: number }>
  | { t: "full" }
  | { t: "in"; person: Person }
  | { t: "out"; id: number }
  | { t: "s"; all: [id: number, ...at: At][] }
  | { t: "look"; id: number; look: Look }
  | { t: "say"; id: number; line: number }
  | { t: "ask"; from: number }
  | { t: "no"; from: number; why: Why }
  /** `wait` milliseconds until the lights go out. `slot` is 0 for whoever asked. */
  | { t: "race"; other: number; slot: 0 | 1; wait: number }
  | { t: "gate"; id: number; gate: number }
  | { t: "end"; how: How_; seconds: number | null; other: number; prize: PrizeWords | null; note: Note | null };
/** Why a race paid nothing. */
export type Note = "guest" | "same" | "left" | "slow";

const num = (v: unknown, most: number): v is number => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= most;
const whole = (v: unknown, most: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= most;
export function parseAt(data: unknown): At | null {
  if (!Array.isArray(data) || data.length !== 7) return null;
  const [x, z, heading, how, speed, steer, lift] = data as unknown[];
  return num(x, 4000) && num(z, 4000) && num(heading, 1000) && whole(how, 3) && num(speed, 120) && num(steer, 2) && num(lift, 6) && lift >= 0 ? (data as At) : null;
}
function parsePiece(data: unknown, trousers: boolean): [number, number] | null | undefined {
  if (data === null) return null;
  if (!Array.isArray(data) || data.length !== 2 || !whole(data[0], 3) || !whole(data[1], 0xffffff)) return undefined;
  // The last kind is trousers: src/chain/toko.ts.
  return (data[0] === 3) === trousers ? [data[0], data[1]] : undefined;
}
export function parseLook(data: unknown): Look | null {
  const { woman, top, bottom, volt, paint } = (data ?? {}) as Record<string, unknown>;
  const [upper, lower] = [parsePiece(top, false), parsePiece(bottom, true)];
  return typeof woman === "boolean" && typeof volt === "boolean" && (paint === null || whole(paint, 31)) && upper !== undefined && lower !== undefined ? { woman, volt, paint, top: upper, bottom: lower } : null;
}

const isAddress = (v: unknown): v is string => typeof v === "string" && /^G[A-Z2-7]{55}$/.test(v);
const isHex = (v: unknown, bytes: number): v is string => typeof v === "string" && v.length === bytes * 2 && /^[0-9a-f]+$/.test(v);
/** Without line breaks and signs that nobody can see, or null when nothing is left. */
export function cleanText(text: unknown): string | null {
  if (typeof text !== "string") return null;
  const clean = text.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, (run) => (run.includes("\u200d") ? "\u200d" : " ")).trim();
  return clean && [...clean].length <= MOST_TEXT ? clean : null;
}
const STEPS: readonly unknown[] = ["ring", "take", "no", "busy", "end"] satisfies CallStep[];
const [SHORT, LONG] = [2400, 12_000];

/** Only what this version understands. Anything else is nothing. */
export function parseFromPlayer(text: unknown): FromPlayer | null {
  if (typeof text !== "string" || text.length > LONG) return null;
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  if (text.length > SHORT && data["t"] !== "call") return null;
  switch (data["t"]) {
    case "phone": {
      const { who, key, until, grant, sign } = data;
      if (!isAddress(who) || !isHex(key, 32) || !whole(until, 0xffffffff) || !isHex(grant, 64) || !isHex(sign, 64)) return null;
      return { t: "phone", who, key, until, grant, sign };
    }
    case "text": {
      const [to, ref, words] = [data["to"], data["ref"], cleanText(data["text"])];
      return isAddress(to) && whole(ref, 1e9) && words ? { t: "text", to, ref, text: words } : null;
    }
    case "call": {
      const { to, call, step, sdp } = data;
      if (!isAddress(to) || !isHex(call, 8) || !STEPS.includes(step)) return null;
      const needs = step === "ring" || step === "take";
      if (needs ? typeof sdp !== "string" || !sdp : sdp !== undefined) return null;
      return { t: "call", to, call, step: step as CallStep, ...(needs && { sdp: sdp as string }) };
    }
    case "hello": {
      const [look, at, who] = [parseLook(data["look"]), parseAt(data["at"]), data["who"]];
      if (data["v"] !== VERSION || !isName(data["name"]) || !look || !at) return null;
      if (who !== undefined && !isAddress(who)) return null;
      return { t: "hello", v: VERSION, name: data["name"], look, at, ...(who !== undefined && { who }) };
    }
    case "at": {
      const at = parseAt(data["at"]);
      return at && { t: "at", at };
    }
    case "look": {
      const look = parseLook(data["look"]);
      return look && { t: "look", look };
    }
    case "say":
      return whole(data["line"], LINES.length - 1) ? { t: "say", line: data["line"] } : null;
    case "ask":
      return whole(data["to"], 1e9) ? { t: "ask", to: data["to"] } : null;
    case "answer":
      return whole(data["to"], 1e9) && typeof data["yes"] === "boolean" ? { t: "answer", to: data["to"], yes: data["yes"] } : null;
    case "quit":
      return { t: "quit" };
    default:
      return null;
  }
}
