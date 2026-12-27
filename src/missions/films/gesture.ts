// Talking with the hands. A move of a hand that goes with a word has parts: it gets ready before
// the word, strikes on it, stays for a moment, and only then lets go. Mostly one hand does it
// while the other rests; when both do, one leads. Which move it is depends on the mood.
import type { Goal, Hold } from "./hands.ts";
import type { Mood } from "./voice.ts";

interface Move {
  from: Hold;
  to: Hold;
  /** Of the strike, and how long it stays. */
  strike: number;
  stay: number;
  /** Words it can knock on before another move is due. */
  beats: number;
  both?: boolean;
}
const MOVES = {
  // Opens a hand towards the other one: here it is.
  open: { from: { at: [0.13, 1.04, 0.235], twist: 0.15, flex: 0.35, shape: "loose" }, to: { at: [0.3, 1.1, 0.31], twist: 0.82, flex: -0.22, out: 0.28, shape: "cup" }, strike: 0.3, stay: 0.7, beats: 1 },
  chop: { from: { at: [0.19, 1.2, 0.25], twist: 0.2, flex: -0.15, dev: 0.32, shape: "flat" }, to: { at: [0.215, 1.07, 0.325], twist: 0.12, flex: 0.05, dev: -0.18, shape: "flat" }, strike: 0.2, stay: 0.45, beats: 2 },
  pinch: { from: { at: [0.18, 1.18, 0.25], twist: -0.25, dev: 0.25, flex: 0.1, shape: "pinch" }, to: { at: [0.2, 1.11, 0.31], twist: -0.15, dev: -0.12, flex: 0.12, shape: "pinch" }, strike: 0.2, stay: 0.5, beats: 3 },
  // All of it, from here to there.
  sweep: { from: { at: [0.05, 1.12, 0.25], twist: -0.2, flex: 0.4, out: 0.35, shape: "loose" }, to: { at: [0.39, 1.14, 0.26], twist: 0.45, flex: -0.3, out: 0.45, shape: "open" }, strike: 0.42, stay: 0.55, beats: 1 },
  // Throws it away over the shoulder of the hand.
  toss: { from: { at: [0.17, 1.1, 0.24], twist: 0.3, flex: 0.55, shape: "loose" }, to: { at: [0.33, 1.22, 0.25], twist: 0.7, flex: -0.5, out: 0.4, shape: "open" }, strike: 0.24, stay: 0.28, beats: 0 },
  chest: { from: { at: [0.13, 1.14, 0.25], flex: 0.1, shape: "loose" }, to: { at: [0.045, 1.225, 0.165], twist: -0.12, flex: 0.18, out: 0.35, shape: "flat" }, strike: 0.36, stay: 0.95, beats: 2 },
  // Slowly, it is all right.
  pat: { from: { at: [0.21, 1.17, 0.28], twist: -0.8, flex: 0.2, shape: "loose" }, to: { at: [0.225, 1.06, 0.33], twist: -0.85, flex: -0.25, shape: "flat" }, strike: 0.28, stay: 0.5, beats: 2, both: true },
  // Something round between two hands.
  frame: { from: { at: [0.19, 1.02, 0.23], twist: 0.35, flex: 0.15, shape: "loose" }, to: { at: [0.165, 1.13, 0.31], twist: 0.3, flex: -0.05, out: 0.35, shape: "cup" }, strike: 0.3, stay: 0.65, beats: 2, both: true },
  part: { from: { at: [0.09, 1.1, 0.27], twist: 0.2, flex: 0.3, shape: "loose" }, to: { at: [0.31, 1.1, 0.27], twist: 0.75, flex: -0.25, out: 0.3, shape: "open" }, strike: 0.36, stay: 0.6, beats: 1, both: true },
  // One thing, listen.
  one: { from: { at: [0.19, 1.13, 0.25], twist: -0.1, dev: -0.05, shape: "loose" }, to: { at: [0.215, 1.23, 0.28], twist: -0.35, dev: 0.12, shape: "point" }, strike: 0.26, stay: 0.5, beats: 3 },
  // Hardly lifts it.
  low: { from: { at: [0.215, 0.96, 0.15], twist: 0.1, flex: 0.2, shape: "loose" }, to: { at: [0.275, 1.01, 0.24], twist: 0.6, flex: -0.12, shape: "cup" }, strike: 0.36, stay: 0.65, beats: 1 },
} satisfies Record<string, Move>;
type MoveName = keyof typeof MOVES;

const HABITS: Record<Mood, readonly MoveName[]> = {
  plain: ["open", "pinch", "low", "chop"],
  proud: ["open", "sweep", "chest", "part"],
  tender: ["low", "chest", "open", "low"],
  teasing: ["toss", "sweep", "one", "open", "part"],
  excited: ["chop", "part", "open", "frame", "one", "toss"],
  tired: ["low", "toss", "low"],
  sorry: ["low", "chest", "pat"],
  firm: ["chop", "one", "pat", "pinch"],
  warm: ["open", "chest", "frame", "low"],
};

export interface Speech {
  phase: "rest" | "ready" | "strike" | "stay" | "between";
  /** In this phase, and since the last knock. */
  since: number;
  move: MoveName;
  count: number;
  /** 0 for the right hand. */
  lead: 0 | 1;
  beats: number;
  ready: number;
  /** How much this one is, never twice the same. */
  size: number;
  waited: number;
}
export const createSpeech = (index: number): Speech => ({ phase: "rest", since: 0, move: "low", count: index * 3, lead: 0, beats: 0, ready: 0.4, size: 1, waited: 0 });

export interface Talk {
  talks: boolean;
  mood: Mood;
  /** A word stressed right now, and the next one that will be. */
  stress: number;
  ahead: { in: number; weight: number } | null;
  size: number;
  quick: number;
  lift: number;
}
const roll = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};
const BASE = [0.2, 1.05, 0.25] as const;
/** The same pose, larger or smaller, higher or lower. */
const scaled = (hold: Hold, size: number, lift: number): Hold => ({ ...hold, at: hold.at.map((v, i) => BASE[i]! + (v - BASE[i]!) * (i === 1 ? size : 0.55 + 0.45 * size) + (i === 1 ? lift : i === 2 && v > 0.2 ? 0.035 : 0)) as unknown as Hold["at"] });

/** One step. Gives what each hand wants, or null where it may rest, and a knock for a hand that is up. */
export function stepSpeech(speech: Speech, { talks, mood, stress, ahead, size, quick, lift }: Talk, dt: number): { hands: [Goal | null, Goal | null]; beat: [number, number] } {
  speech.since += dt;
  const go = (phase: Speech["phase"]) => Object.assign(speech, { phase, since: 0 });
  const habits = HABITS[mood];
  const due = talks && ahead && ahead.weight > 0.3 ? ahead.in : stress > 0.3 && talks ? 0 : Infinity;
  const lead = 0.46 / quick;
  const begin = () => {
    speech.count++;
    const pick = roll(speech.count * 1.7 + habits.length);
    let move = habits[Math.floor(pick * habits.length)]!;
    if (move === speech.move) move = habits[(habits.indexOf(move) + 1) % habits.length]!;
    speech.move = move;
    // People have a better hand, and now and then use the other one.
    if (roll(speech.count * 3.1) > 0.74) speech.lead = speech.lead ? 0 : 1;
    speech.size = 0.82 + 0.36 * roll(speech.count * 5.3);
    speech.beats = 0;
    speech.ready = Math.max(0.24, Math.min(lead, due));
    go("ready");
  };
  const move: Move = MOVES[speech.move];
  const beat: [number, number] = [0, 0];
  switch (speech.phase) {
    case "rest":
      // Not every word gets one.
      if (due < lead) {
        if (roll(speech.count * 2.3 + Math.floor(speech.waited * 3)) > 0.22 || (ahead?.weight ?? 1) > 0.7) begin();
        else speech.waited += 1 / 3;
      }
      break;
    case "ready":
      if (speech.since >= speech.ready * 0.86 && (due < move.strike * 0.75 || due === Infinity || speech.since > 0.9)) go("strike");
      break;
    case "strike":
      if (speech.since >= move.strike / quick) go("stay");
      break;
    case "stay":
      if (stress > 0.3 && speech.since > 0.12 && speech.beats < move.beats) {
        speech.beats++;
        beat[speech.lead] = stress * size;
        if (move.both) beat[speech.lead ? 0 : 1] = stress * size * 0.6;
        speech.since = Math.min(speech.since, move.stay * 0.35);
      } else if (speech.since > move.stay * 0.45 && due < lead && speech.beats >= move.beats) begin();
      else if (speech.since > move.stay) go("between");
      break;
    case "between":
      if (due < lead) begin();
      else if (speech.since > (talks ? 1.15 : 0.12)) go("rest");
      break;
  }
  const hands: [Goal | null, Goal | null] = [null, null];
  if (speech.phase === "rest") return { hands, beat };
  const id = `talk${speech.count}`;
  // Lively people do more, not everything over their heads.
  const much = Math.min(1.3, size ** 0.55 * speech.size);
  const { from, to, strike, both }: Move = MOVES[speech.move];
  const goalFor = (weak: boolean): Goal => {
    const own = much * (weak ? 0.72 : 1);
    if (speech.phase === "ready") return { ...scaled(from, own, lift), key: `${id}a`, time: speech.ready + (weak ? 0.06 : 0) };
    if (speech.phase === "between") return { ...scaled(BETWEEN, 1, lift * 0.5 - (weak ? 0.03 : 0)), key: `${id}c`, time: 0.75 / quick };
    return { ...scaled(to, own, lift - (weak ? 0.025 : 0)), key: `${id}b`, time: (strike + (weak ? 0.07 : 0)) / quick };
  };
  hands[speech.lead] = goalFor(false);
  if (both) hands[speech.lead ? 0 : 1] = goalFor(true);
  return { hands, beat };
}
/** Half way down, ready for more. */
const BETWEEN: Hold = { at: [0.17, 1.01, 0.225], twist: 0.05, flex: 0.18, shape: "loose" };

/** What hands do while nobody asks anything of them. */
export type Ease = "hang" | "clasp" | "behind" | "pocket" | "hip";
const EASE: Record<Ease, [Hold | null, Hold | null]> = {
  hang: [null, null],
  clasp: [{ at: [0.05, 0.975, 0.205], twist: -0.25, flex: 0.2, out: 0.18, shape: "loose" }, { at: [0.035, 0.95, 0.18], twist: -0.2, flex: 0.15, out: 0.2, shape: "grip" }],
  behind: [{ at: [0.035, 0.985, -0.165], twist: -0.2, flex: 0.1, out: 0.5, shape: "loose" }, { at: [0.045, 0.955, -0.15], twist: -0.2, out: 0.5, shape: "grip" }],
  pocket: [null, { at: [0.2, 0.93, 0.045], twist: -0.1, flex: 0.1, out: 0.55, shape: "loose" }],
  hip: [{ at: [0.215, 1.035, 0.005], twist: -0.35, flex: 0.75, out: 1.5, shape: "loose" }, null],
};
export function easeOf(which: Ease): [Goal | null, Goal | null] {
  return EASE[which].map((hold, i) => hold && { ...hold, key: `ease-${which}${i}`, time: 0.95 + i * 0.08 }) as [Goal | null, Goal | null];
}
