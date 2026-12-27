// What lips do for a line: open for a, round for o, wide for ee, shut for m, b and p.
// The letters tell which shape, the sound tells when and how far.
import type { Saying } from "./voice.ts";

export interface Lips {
  /** How far the jaw is down, 0 to 1. */
  open: number;
  /** -1 for "oo", 1 for "ee". */
  wide: number;
}
interface Sound extends Lips {
  /** How long it takes, next to others. */
  long: number;
}
const sound = (open: number, wide: number, long: number): Sound => ({ open, wide, long });
/** The five vowels, each with a shape that cannot be taken for another. */
export const VOWELS = {
  a: { open: 0.92, wide: 0.05 },
  i: { open: 0.22, wide: 1 },
  u: { open: 0.32, wide: -1 },
  e: { open: 0.5, wide: 0.6 },
  o: { open: 0.68, wide: -0.7 },
} as const satisfies Record<string, Lips>;
const vowel = (which: keyof typeof VOWELS, long: number): Sound => ({ ...VOWELS[which], long });
/** Longer ones first: "oo" is not two times "o". */
const SOUNDS: readonly [RegExp, Sound | null][] = [
  [/^(oo|ou|ew)/, vowel("u", 1.6)],
  [/^(ow|oa|aw|au)/, vowel("o", 1.7)],
  [/^(ee|ea|ie|ey)/, vowel("i", 1.6)],
  [/^(ai|ay|ei|igh)/, vowel("e", 1.7)],
  [/^(sh|ch|j)/, sound(0.18, -0.55, 0.9)],
  [/^(th)/, sound(0.2, 0.1, 0.6)],
  [/^[mbp]+/, sound(0, 0, 0.8)],
  [/^[fv]+/, sound(0.06, 0.2, 0.7)],
  [/^w(h(?!o))?/, sound(0.14, -0.95, 0.7)],
  // An e at the end is not said.
  [/^e(?=s?$)/, null],
  [/^a/, vowel("a", 1.3)],
  [/^e/, vowel("e", 1.1)],
  [/^i/, vowel("i", 1.0)],
  [/^o/, vowel("o", 1.3)],
  [/^u/, vowel("u", 1.1)],
  [/^y/, sound(0.3, 0.55, 0.9)],
  [/^r/, sound(0.26, -0.4, 0.6)],
  [/^[sz]+/, sound(0.12, 0.35, 0.8)],
  [/^[ltdn]+/, sound(0.26, 0.1, 0.55)],
  [/^[ckgqhx]+/, sound(0.32, 0, 0.55)],
];
/** The sounds of one word. */
export function soundsOf(word: string): Sound[] {
  let left = word.toLowerCase().replace(/[^a-z]/g, "");
  const all: Sound[] = [];
  while (left) {
    const found = SOUNDS.find(([test]) => test.test(left));
    if (found?.[1]) all.push(found[1]);
    left = left.slice(found ? found[0].exec(left)![0].length : 1);
  }
  // A short word like "the" still has its vowel.
  if (all.length && !all.some(({ long }) => long >= 1)) all.push(sound(0.38, 0.1, 0.8));
  return all;
}

interface Track {
  /** Sounds of the whole line, and where each begins, in parts of all that is said. */
  sounds: Sound[];
  at: number[];
  /** Per word: from and until, the same way. */
  words: [number, number][];
}
const tracks = new Map<string, Track>();
function trackOf(text: string): Track {
  const known = tracks.get(text);
  if (known) return known;
  const [sounds, at, words]: [Sound[], number[], [number, number][]] = [[], [], []];
  let time = 0;
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const from = time;
    for (const one of soundsOf(word)) {
      sounds.push(one);
      at.push(time);
      time += one.long;
    }
    words.push([from, time]);
  }
  const all = time || 1;
  const track = { sounds, at: at.map((t) => t / all), words: words.map(([a, b]): [number, number] => [a / all, b / all]) };
  tracks.set(text, track);
  return track;
}

/** Pictures of the sound a second, in `Saying.loud`. */
export const LOUD_RATE = 60;
const QUIET = 0.1;
/** How much of what is said has been said, and how loud it is right now. */
function heard(saying: Saying, words: Track["words"]): { said: number; loud: number } | null {
  const { loud, time, seconds } = saying;
  if (loud?.length) {
    const now = time * LOUD_RATE;
    const [i, u] = [Math.floor(now), now % 1];
    if (i >= loud.length) return null;
    let [before, all] = [0, 0];
    loud.forEach((much, k) => {
      const voiced = Math.min(1, much / QUIET) ** 2;
      all += voiced;
      if (k < i) before += voiced;
      else if (k === i) before += voiced * u;
    });
    const much = loud[i]! + ((loud[i + 1] ?? 0) - loud[i]!) * u;
    return { said: before / (all || 1), loud: Math.min(1, much / QUIET) * (0.62 + 0.55 * much) };
  }
  const now = time / seconds;
  const i = saying.words.findLastIndex(({ at }) => at <= now);
  const word = saying.words[i];
  const part = words[i];
  if (!word || !part) return null;
  const u = (now - word.at) / Math.max(1e-4, word.long);
  return u >= 1 ? null : { said: part[0] + (part[1] - part[0]) * u, loud: 0.8 + 0.35 * word.weight };
}

export const SHUT: Lips = { open: 0, wide: 0 };
/** The shape of the mouth at this moment of a line. */
export function lipsOf(saying: Saying): Lips {
  const track = trackOf(saying.text);
  const now = heard(saying, track.words);
  if (!now || !track.sounds.length) return SHUT;
  const i = Math.max(0, track.at.findLastIndex((at) => at <= now.said));
  const [one, next] = [track.sounds[i]!, track.sounds[i + 1]];
  // Lips are on their way to the next sound before this one is over.
  const long = (track.at[i + 1] ?? 1) - track.at[i]!;
  const u = Math.max(0, (now.said - track.at[i]!) / Math.max(1e-6, long) - 0.6) / 0.4;
  const ease = next ? Math.min(1, u) * 0.5 : 0;
  return { open: Math.min(1, (one.open + ((next?.open ?? 0) - one.open) * ease) * now.loud), wide: one.wide + ((next?.wide ?? 0) - one.wide) * ease };
}
