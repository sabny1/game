// The recordings: who made them and under which licence is in docs/sounds.md, how they were
// cut in scripts/build-sounds.py. They are fetched after the first click, never before play.
import type { EngineKind } from "./engine.ts";

/** Stretches of a real engine whose pitch was made to stand still, in cycles per second. */
const STEADY = {
  "exhaust-1": 47.7, "exhaust-2": 60.5, "exhaust-3": 93.3, "gunning-1": 139.4, "gunning-2": 174.5,
  "vee-1": 55.9, "bigbike-1": 70.4, "bigbike-2": 158.3, "moped-1": 32.5, "moped-2": 53.8,
} as const;
type Cut = keyof typeof STEADY;

/** Which cuts make an engine, from low to high, and its pitch when idling and at full revs. */
export const RECORDED: Record<EngineKind, { cuts: readonly Cut[]; idle: number; top: number }> = {
  coupe: { cuts: ["exhaust-1", "exhaust-2", "exhaust-3", "gunning-1", "gunning-2"], idle: 42, top: 225 },
  twin: { cuts: ["vee-1", "bigbike-1", "bigbike-2"], idle: 40, top: 178 },
  single: { cuts: ["moped-1", "moped-2"], idle: 30, top: 88 },
  car: { cuts: ["exhaust-1", "exhaust-2", "exhaust-3"], idle: 40, top: 112 },
  diesel: { cuts: ["vee-1"], idle: 36, top: 74 },
};

/**
 * How loud each cut is at a pitch: only the two on either side of it sound, and the sum of
 * their power stays the same, so that nobody hears one take over from the other.
 */
export function blend(pitches: readonly number[], pitch: number): number[] {
  const above = pitches.findIndex((each) => each > pitch);
  if (above <= 0) return pitches.map((_, i) => (i === (above < 0 ? pitches.length - 1 : 0) ? 1 : 0));
  const [low, high] = [pitches[above - 1]!, pitches[above]!];
  const along = Math.log(pitch / low) / Math.log(high / low);
  return pitches.map((_, i) => (i === above - 1 ? Math.cos((along * Math.PI) / 2) : i === above ? Math.sin((along * Math.PI) / 2) : 0));
}
export const pitchesOf = (kind: EngineKind) => RECORDED[kind].cuts.map((cut) => STEADY[cut]);

/** How well talk carries: all of it at arm's length, nothing any more at the end. */
export const TALK_REACH = 8.5;
export const talkAt = (far: number) => (far >= TALK_REACH ? 0 : Math.min(1, (1 - far / TALK_REACH) ** 1.5 * 1.35));

export function openRecordings(audio: BaseAudioContext) {
  const kept = new Map<string, Promise<AudioBuffer | undefined>>();
  /** Undefined if it cannot be had; whoever asked then keeps the sound it has. */
  const load = (file: string) => {
    let found = kept.get(file);
    if (!found) {
      found = fetch(`/sounds/${file}`)
        .then((answer) => (answer.ok ? answer.arrayBuffer() : Promise.reject()))
        .then((bytes) => audio.decodeAudioData(bytes))
        .catch(() => void kept.delete(file));
      kept.set(file, found);
    }
    return found;
  };
  return { load, engine: (kind: EngineKind) => Promise.all(RECORDED[kind].cuts.map((cut) => load(`${cut}.wav`))) };
}
