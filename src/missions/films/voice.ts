// What people say out loud. Lines of scenes are recorded (voices.json, made with Kokoro on the PC of the
// makers). For anything else the browser speaks, with a voice that is already on the device: no text leaves it. Without such a voice there are only subtitles,
// and the bodies go on as if somebody was talking.
import { create } from "zustand";
import { useSettings } from "../../game/settings.ts";
import { openStudio } from "../../game/sound.ts";
import RECORDED from "./voices.json";

export type Speaker = "darmo" | "raka" | "galang" | "sari" | "budi" | "lilis" | "ratna" | "dewi" | "bagus" | "sekar" | "courier" | "rudi";

interface Tone {
  woman: boolean;
  /** 1 is the voice as it is. */
  pitch: number;
  rate: number;
  /** Which of several fitting voices, so that two people do not share one. */
  pick: number;
}
export const TONES: Record<Speaker, Tone> = {
  darmo: { woman: false, pitch: 0.72, rate: 0.9, pick: 0 },
  raka: { woman: false, pitch: 1.24, rate: 1.1, pick: 1 },
  galang: { woman: false, pitch: 0.94, rate: 1.0, pick: 1 },
  budi: { woman: false, pitch: 0.84, rate: 1.02, pick: 0 },
  bagus: { woman: false, pitch: 1.1, rate: 1.08, pick: 0 },
  courier: { woman: false, pitch: 1.35, rate: 1.15, pick: 0 },
  rudi: { woman: false, pitch: 0.66, rate: 0.92, pick: 1 },
  sari: { woman: true, pitch: 1.0, rate: 1.05, pick: 0 },
  lilis: { woman: true, pitch: 0.84, rate: 0.96, pick: 0 },
  ratna: { woman: true, pitch: 0.92, rate: 0.98, pick: 1 },
  dewi: { woman: true, pitch: 1.12, rate: 1.02, pick: 1 },
  sekar: { woman: true, pitch: 1.2, rate: 1.08, pick: 0 },
};
/** How a line is meant. It changes the voice here, and the body in acting.ts. */
export type Mood = "plain" | "proud" | "tender" | "teasing" | "excited" | "tired" | "sorry" | "firm" | "warm";
export const VOICE_MOODS: Record<Mood, { pitch: number; rate: number; loud: number; pause: number }> = {
  plain: { pitch: 1, rate: 1, loud: 1, pause: 1 },
  proud: { pitch: 1.03, rate: 0.97, loud: 1, pause: 1 },
  tender: { pitch: 0.95, rate: 0.84, loud: 0.85, pause: 1.6 },
  teasing: { pitch: 1.06, rate: 0.95, loud: 0.95, pause: 1.3 },
  excited: { pitch: 1.13, rate: 1.13, loud: 1, pause: 0.7 },
  tired: { pitch: 0.92, rate: 0.87, loud: 0.85, pause: 1.4 },
  sorry: { pitch: 0.94, rate: 0.88, loud: 0.85, pause: 1.6 },
  firm: { pitch: 0.96, rate: 0.98, loud: 1, pause: 1.1 },
  warm: { pitch: 1.03, rate: 0.94, loud: 0.95, pause: 1.1 },
};
/** The name on screen, to whoever it belongs to. */
const NAMES: [RegExp, Speaker][] = [
  [/darmo/i, "darmo"], [/raka/i, "raka"], [/galang/i, "galang"], [/sari/i, "sari"], [/budi/i, "budi"], [/lilis/i, "lilis"], [/ratna(?!'s sister)/i, "ratna"], [/dewi/i, "dewi"], [/bagus/i, "bagus"], [/sekar/i, "sekar"], [/courier/i, "courier"], [/rudi/i, "rudi"],
];
export const speakerOf = (name: string): Speaker | null => {
  let best: { at: number; who: Speaker } | null = null;
  for (const [test, who] of NAMES) {
    const at = name.search(test);
    if (at >= 0 && (!best || at < best.at)) best = { at, who };
  }
  return best?.who ?? null;
};

const WOMAN = /zira|aria|jenny|susan|hazel|heera|samantha|karen|moira|tessa|fiona|victoria|catherine|linda|female|woman|gadis|damayanti/i;
const MAN = /david|mark|guy|george|james|ravi|richard|daniel|alex|fred|rishi|oliver|thomas|\bmale|ardi|andika/i;
type Known = Pick<SpeechSynthesisVoice, "name" | "lang" | "localService">;
/** A voice on this device that fits: never one that sends the words to a server. */
export function chooseVoice<T extends Known>(voices: readonly T[], { woman, pick }: Pick<Tone, "woman" | "pick">): T | null {
  const own = voices.filter((v) => v.localService && /^en/i.test(v.lang));
  const fits = own.filter((v) => (woman ? WOMAN.test(v.name) && !/\bmale/i.test(v.name.replace(/female/i, "")) : MAN.test(v.name) && !/female/i.test(v.name)));
  const list = fits.length ? fits : own;
  return list.length ? list[pick % list.length]! : null;
}

/** Whether people talk at all. Kept in the browser, nowhere else. */
const MEMORY = "mampir.missions.voice";
const remembered = () => {
  try {
    return localStorage.getItem(MEMORY) !== "off";
  } catch {
    return true;
  }
};
export const useVoice = create<{ on: boolean }>(() => ({ on: remembered() }));
export function setVoice(on: boolean) {
  useVoice.setState({ on });
  if (!on) hush();
  try {
    localStorage.setItem(MEMORY, on ? "on" : "off");
  } catch {
    // It still holds for this visit.
  }
}

export interface Word {
  /** Part of the line, 0 to 1, at which it begins, and how much it matters. */
  at: number;
  /** The part of the line it takes, without the pause after it. */
  long: number;
  weight: number;
}
/** Where the words of a line fall, and which of them carry it. */
export function wordsOf(text: string): { words: Word[]; seconds: number } {
  const parts = text.split(/\s+/).filter(Boolean);
  let time = 0;
  const words = parts.map((word) => {
    const at = time;
    const letters = word.replace(/[^\p{L}\p{N}]/gu, "").length;
    const long = 0.07 + letters * 0.058;
    time += long + 0.04 + (/[.!?]$|—$/.test(word) ? 0.42 : /[,;:]$/.test(word) ? 0.2 : 0);
    return { at, long, weight: Math.min(1, (letters > 5 ? 0.75 : letters > 3 ? 0.45 : 0.15) + (/[!?]/.test(word) ? 0.3 : 0)) };
  });
  const seconds = Math.max(0.9, time);
  return { words: words.map(({ at, long, weight }) => ({ at: at / seconds, long: long / seconds, weight })), seconds };
}

export interface Saying {
  text: string;
  who: Speaker | null;
  mood: Mood;
  /** Seconds since it began, and how long it takes as far as known. */
  time: number;
  seconds: number;
  words: Word[];
  /** How loud it is, 0 to 1, LOUD_RATE times a second (lips.ts), if the sound is known. */
  loud?: readonly number[];
  done: boolean;
  /** Somebody can be heard. */
  aloud: boolean;
  /** Seconds since the recording began, by the clock of the speakers. */
  clock?: () => number;
}

/** Utterances still to be heard. The last one decides when the line is over. */
let current: SpeechSynthesisUtterance[] = [];
const synth = () => (typeof speechSynthesis === "undefined" ? null : speechSynthesis);
/** Voices arrive a while after the page does, so ask for them early. */
export const wakeVoices = () => void synth()?.getVoices();

const recorded = (text: string) => (RECORDED as Record<string, { file: string; seconds: number; loud: string }>)[text];
const tapes = new Map<string, { ready: AudioBuffer | null }>();
/** Fetches what will be said in a scene, so that lips and voice begin together. */
export function readyVoices(lines: readonly string[]) {
  const studio = openStudio();
  if (!studio || !useVoice.getState().on) return;
  for (const text of lines) {
    const own = recorded(text);
    if (!own || tapes.has(text)) continue;
    const tape: { ready: AudioBuffer | null } = { ready: null };
    tapes.set(text, tape);
    fetch(`/missions/voices/${own.file}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))))
      .then((bytes) => studio.audio.decodeAudioData(bytes))
      .then((sound) => void (tape.ready = sound), () => void tapes.delete(text));
  }
}
let stopTape = () => {};
/** Plays a recorded line, or leaves it silent if it is not there yet; the scene goes on either way. */
function play(saying: Saying, loud: number) {
  const studio = openStudio();
  const sound = tapes.get(saying.text)?.ready;
  if (!studio || !sound || loud <= 0 || !useVoice.getState().on || studio.audio.state !== "running") return;
  const { audio, main } = studio;
  const source = audio.createBufferSource();
  source.buffer = sound;
  const gain = audio.createGain();
  gain.gain.value = loud;
  source.connect(gain).connect(main);
  const from = audio.currentTime + 0.02;
  source.start(from);
  saying.aloud = true;
  // What one hears left the computer a moment ago.
  saying.clock = () => audio.currentTime - from - (audio.outputLatency || audio.baseLatency || 0);
  source.onended = () => Object.assign(saying, { done: true, aloud: false });
  stopTape = () => {
    source.onended = null;
    gain.gain.setTargetAtTime(0, audio.currentTime, 0.04);
    source.stop(audio.currentTime + 0.2);
    stopTape = () => {};
  };
}

export function hush() {
  current = [];
  stopTape();
  try {
    synth()?.cancel();
  } catch {
    // Nothing was said.
  }
}

/** Nobody says two sentences in one tone: each gets its own, as it is meant. */
export function phrasesOf(text: string): { text: string; from: number; pitch: number; rate: number }[] {
  const phrases: { text: string; from: number; pitch: number; rate: number }[] = [];
  for (const match of text.matchAll(/[^.!?…]+(?:[.!?…]+|$)/g)) {
    const said = match[0].trim();
    if (!/[\p{L}\p{N}]/u.test(said)) continue;
    const asks = said.includes("?");
    const calls = said.includes("!");
    const trails = /\.\.\.|…/.test(said);
    const i = phrases.length;
    phrases.push({ text: said, from: match.index, pitch: (asks ? 1.07 : calls ? 1.05 : trails ? 0.98 : 0.98) * (i % 2 ? 0.98 : 1.015), rate: trails ? 0.86 : calls ? 1.03 : asks ? 1 : 0.97 });
  }
  return phrases;
}
const readable = (text: string) => text.replace(/—/g, ", ").replace(/Jl\./g, "Jalan").replace(/["“”·]/g, " ");

/** Says a line. The caller moves `time` on; the voice only corrects it. */
export function say(text: string, who: Speaker | null, mood: Mood = "plain"): Saying {
  const how = VOICE_MOODS[mood];
  const tone = who ? TONES[who] : { woman: false, pitch: 1, rate: 1, pick: 0 };
  const { words, seconds } = wordsOf(text);
  const saying: Saying = { text, who, mood, time: 0, seconds: seconds / (tone.rate * how.rate), words, done: false, aloud: false };
  hush();
  const loud = useSettings.getState().volumes.people * how.loud;
  const own = recorded(text);
  if (own) {
    Object.assign(saying, { seconds: own.seconds, loud: Array.from(own.loud, (letter) => (letter.charCodeAt(0) - 97) / 25) });
    play(saying, loud);
    return saying;
  }
  const speech = synth();
  if (!speech || !useVoice.getState().on || loud <= 0) return saying;
  try {
    const voice = chooseVoice(speech.getVoices(), tone);
    if (!voice) return saying;
    const lines = phrasesOf(text.replace(/Jl\./g, "Jl")).map(({ text: said, from, pitch, rate }) => {
      const line = new SpeechSynthesisUtterance(readable(said.replace(/\bJl\b/g, "Jalan")));
      Object.assign(line, { voice, lang: voice.lang, pitch: Math.min(2, tone.pitch * how.pitch * pitch), rate: tone.rate * how.rate * rate, volume: loud });
      const now = (charIndex: number) => {
        if (!current.includes(line)) return;
        // As far as it really is, so that nods fall on the words.
        const part = (from + charIndex) / Math.max(1, text.length);
        if (part > 0.12 && saying.time > 0.4) saying.seconds = Math.max(0.8, saying.seconds * 0.6 + (saying.time / part) * 0.4);
      };
      line.onstart = () => {
        if (!current.includes(line)) return;
        saying.aloud = true;
        if (from === 0) saying.time = 0;
        else now(0);
      };
      line.onboundary = ({ charIndex }) => now(charIndex);
      line.onend = line.onerror = () => {
        const i = current.indexOf(line);
        if (i < 0) return;
        current.splice(i, 1);
        if (!current.length) Object.assign(saying, { done: true, aloud: false });
      };
      return line;
    });
    current = lines;
    for (const line of lines) speech.speak(line);
    saying.aloud = lines.length > 0;
  } catch {
    saying.aloud = false;
  }
  return saying;
}
/** Moves it on by `dt`. Gives how strongly a word was just stressed, or 0. */
export function stepSaying(saying: Saying, dt: number): number {
  const before = saying.time / saying.seconds;
  // Pictures may come late, sound does not.
  saying.time = saying.clock ? Math.max(saying.time, Math.min(saying.clock(), saying.time + 0.5)) : saying.time + dt;
  const now = saying.time / saying.seconds;
  // A voice that never reports back must not hold up the scene.
  if (saying.time > saying.seconds + (saying.aloud ? 3.5 : 0)) saying.done = true;
  let stress = 0;
  for (const { at, weight } of saying.words) if (at >= before && at < now) stress = Math.max(stress, weight);
  return stress;
}
/** The next word with some weight to it, and in how many seconds. */
export function aheadOf(saying: Saying): { in: number; weight: number } | null {
  const now = saying.time / saying.seconds;
  const word = saying.words.find(({ at, weight }) => at >= now && weight > 0.3);
  return word ? { in: (word.at - now) * saying.seconds, weight: word.weight } : null;
}
export const isTalking = (saying: Saying | null): saying is Saying => Boolean(saying && !saying.done && (saying.aloud || saying.time < saying.seconds));

/** Whoever talks in the town right now, outside of scenes. World.tsx moves it on; figures.tsx listens. */
export const talk = { saying: null as Saying | null, stress: 0 };
export function stepTalk(dt: number) {
  talk.stress = isTalking(talk.saying) ? stepSaying(talk.saying, dt) : 0;
}
