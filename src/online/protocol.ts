// What a player and the server of the town say to each other. Both sides import this file, and
// each checks what it hears. No e-mail. An address goes to the server, which needs it to make out
// a prize, and to the others only for whoever switched their phone number on: the number is made
// from it. Text somebody wrote goes to one person only, never over anybody's head.
import { type CourseName, STAKES } from "./course.ts";
import { isName } from "./names.ts";
import type { Proof } from "./number.ts";

export const VERSION = 5;
/** The most players in town at once. */
export const MOST = 100;
/** Milliseconds between two of the server's pictures of the town, and between two of a player's own. */
export const BEAT = 125;
/** Metres. Whoever is further away hears of a player only every CALM beats, and says so little themselves. */
export const CLOSE = 250;
export const CALM = 12;

export const ON_FOOT = 0, ON_BIKE = 1, IN_CAR = 2, SEATED = 3, /** Behind another player on their motorbike. */ PILLION = 4;
export type How = 0 | 1 | 2 | 3 | 4;
export type Point2 = readonly [x: number, z: number];
/** x, z, heading, how, speed, steering, height above the ground. */
export type At = [x: number, z: number, heading: number, how: How, speed: number, steer: number, lift: number];

/** Only what others can see anyway. Measurements stay in the browser. */
export interface Look {
  woman: boolean;
  /** Kind and colour of what was bought, or null for the clothes they came in. */
  top: [kind: number, rgb: number] | null;
  bottom: [kind: number, rgb: number] | null;
  /** Numbers of their motorbike and car in src/game/fleet.ts, which are drawn while they ride or drive. */
  bike: number;
  car: number;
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
  /** Their microphone is open to the people around them. */
  mic: boolean;
}

export const LINES = ["Hi!", "Race me!", "Coffee?", "Follow me", "Wait a moment", "Nice one!", "Thank you!", "See you around"] as const;

export type FromPlayer =
  | { t: "hello"; v: number; name: number; look: Look; at: At; who?: string }
  | { t: "at"; at: At }
  | { t: "look"; look: Look }
  | { t: "say"; line: number }
  /** `stake` is what each of the two puts aside, one of STAKES. */
  | { t: "ask"; to: number; stake: number }
  /** Their part of the stake is with the contract. */
  | { t: "paid"; deal: string }
  | { t: "answer"; to: number; yes: boolean }
  | { t: "quit" }
  | ({ t: "phone" } & Proof)
  | { t: "text"; to: string; ref: number; text: string }
  | Call<{ to: string }>
  /** Takes passengers, or does not any more. */
  | { t: "duty"; on: boolean }
  | { t: "hail"; from: Point2; to: Point2 }
  | { t: "job"; from: number; yes: boolean }
  | { t: "aboard"; on: boolean }
  | { t: "drop" }
  | { t: "mic"; on: boolean }
  | { t: "voice"; to: number; step: VoiceStep; sdp?: string };
export type VoiceStep = "offer" | "answer" | "bye";

/** Letters in one message. */
export const MOST_TEXT = 240;
/** One step of a phone call. The sound itself goes from browser to browser, not through the server.
    `ring` and `take` bring along how the two reach each other (SDP). */
export type CallStep = "ring" | "take" | "no" | "busy" | "end" | "gone";
type Call<Who> = { t: "call"; call: string; step: CallStep; sdp?: string } & Who;

/** Why nothing came of an invitation. */
export type Why = "no" | "gone" | "busy" | "late" | "soon" | "day" | "guest" | "line";
export type How_ = "won" | "lost" | "over";
export interface PrizeWords {
  contract: string;
  /** Milliseconds since 1970, which also numbers the race. */
  race: number;
  /** Whole coins, and the signature in hex. */
  coins: number;
  signature: string;
}
/** What becomes of the coins that two players put aside. `deal` is its number, in digits. */
export interface VerdictWords {
  contract: string;
  deal: string;
  /** Address of whoever gets them. Null: everything goes back. */
  to: string | null;
  signature: string;
}
export type FromServer =
  /** `nonce` is what a phone proves itself with, `now` the server's clock, which the town goes by. */
  | { t: "hi"; you: number; people: Person[]; nonce: string; now: number }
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
  | { t: "ask"; from: number; stake: number }
  /** Time to put `stake` coins aside under the number `deal`. `who` is the address of the other one. Whoever is `first` opens it. */
  | { t: "stake"; deal: string; stake: number; other: number; who: string; first: boolean; left: number }
  /** So many races come before theirs. */
  | { t: "line"; before: number }
  /** Who has the streets tonight, and in how many milliseconds they start, or null. */
  | { t: "arena"; race: Arena | null }
  /** A passenger for whoever takes them, for `left` milliseconds. */
  | { t: "job"; from: number; pick: Point2; to: Point2; fare: number; left: number }
  /** How far a ride between players is. `pays` says whose turn it is with the contract. */
  | { t: "ride"; role: "rider" | "driver"; step: "pays" | "comes" | "aboard"; pays: "rider" | "driver" | null; other: number; who: string; deal: string; fare: number; from: Point2; to: Point2; left: number }
  /** `none`: no player came. */
  | { t: "rode"; role: "rider" | "driver"; how: "done" | "off" | "none"; fare: number; verdict: VerdictWords | null }
  | { t: "mic"; id: number; on: boolean }
  | { t: "voice"; from: number; step: VoiceStep; sdp?: string }
  | { t: "no"; from: number; why: Why }
  /** `wait` milliseconds until the lights go out. `slot` is 0 for whoever asked. */
  | { t: "race"; other: number; slot: 0 | 1; wait: number; course: CourseName }
  | { t: "gate"; id: number; gate: number }
  | { t: "end"; how: How_; seconds: number | null; other: number; prize: PrizeWords | null; note: Note | null; stake: number; verdict: VerdictWords | null };
export interface Arena {
  a: number;
  b: number;
  stake: number;
  wait: number;
}
/** Why a race paid nothing. */
export type Note = "guest" | "same" | "left" | "slow";

const num = (v: unknown, most: number): v is number => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= most;
const whole = (v: unknown, most: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= most;
export function parseAt(data: unknown): At | null {
  if (!Array.isArray(data) || data.length !== 7) return null;
  const [x, z, heading, how, speed, steer, lift] = data as unknown[];
  return num(x, 4000) && num(z, 4000) && num(heading, 1000) && whole(how, 4) && num(speed, 120) && num(steer, 2) && num(lift, 6) && lift >= 0 ? (data as At) : null;
}
function parsePiece(data: unknown, trousers: boolean): [number, number] | null | undefined {
  if (data === null) return null;
  if (!Array.isArray(data) || data.length !== 2 || !whole(data[0], 3) || !whole(data[1], 0xffffff)) return undefined;
  // The last kind is trousers: src/chain/toko.ts.
  return (data[0] === 3) === trousers ? [data[0], data[1]] : undefined;
}
export function parseLook(data: unknown): Look | null {
  const { woman, top, bottom, bike, car, paint } = (data ?? {}) as Record<string, unknown>;
  const [upper, lower] = [parsePiece(top, false), parsePiece(bottom, true)];
  return typeof woman === "boolean" && whole(bike, 63) && whole(car, 63) && (paint === null || whole(paint, 31)) && upper !== undefined && lower !== undefined ? { woman, bike, car, paint, top: upper, bottom: lower } : null;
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
const VOICES: readonly unknown[] = ["offer", "answer", "bye"] satisfies VoiceStep[];
const parsePoint = (v: unknown): Point2 | null => (Array.isArray(v) && v.length === 2 && num(v[0], 4000) && num(v[1], 4000) ? [v[0], v[1]] : null);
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
  if (text.length > SHORT && data["t"] !== "call" && data["t"] !== "voice") return null;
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
      return whole(data["to"], 1e9) && (STAKES as readonly unknown[]).includes(data["stake"]) ? { t: "ask", to: data["to"], stake: data["stake"] as number } : null;
    case "paid":
      return typeof data["deal"] === "string" && /^\d{1,19}$/.test(data["deal"]) ? { t: "paid", deal: data["deal"] } : null;
    case "answer":
      return whole(data["to"], 1e9) && typeof data["yes"] === "boolean" ? { t: "answer", to: data["to"], yes: data["yes"] } : null;
    case "duty":
    case "aboard":
    case "mic":
      return typeof data["on"] === "boolean" ? { t: data["t"], on: data["on"] } : null;
    case "drop":
      return { t: "drop" };
    case "job":
      return whole(data["from"], 1e9) && typeof data["yes"] === "boolean" ? { t: "job", from: data["from"], yes: data["yes"] } : null;
    case "hail": {
      const [from, to] = [parsePoint(data["from"]), parsePoint(data["to"])];
      return from && to && { t: "hail", from, to };
    }
    case "voice": {
      const { to, step, sdp } = data;
      if (!whole(to, 1e9) || !VOICES.includes(step) || (step === "bye" ? sdp !== undefined : typeof sdp !== "string" || !sdp)) return null;
      return { t: "voice", to, step: step as VoiceStep, ...(step !== "bye" && { sdp: sdp as string }) };
    }
    case "quit":
      return { t: "quit" };
    default:
      return null;
  }
}
