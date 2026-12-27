// Everything you hear. Engines, people talking and the call to prayer are recordings, see
// recorded.ts; engine.ts and the murmur below stand in until those have arrived. The rest is
// worked out by the browser: wind and tyres are shaped noise. Every sound belongs to a group with its own volume: settings.ts.
import { createDial } from "./dial.ts";
import { createEngine, type EngineKind, ENGINES } from "./engine.ts";
import engineModule from "./engine.worklet.ts?worker&url";
import { createRandom } from "./layout.ts";
import { blend, openRecordings, pitchesOf, RECORDED } from "./recorded.ts";
import { type Group, GROUPS, useSettings } from "./settings.ts";

const RATE = 22050;
const MEMORY = "mampir.muted";
const remembered = () => {
  try {
    return localStorage.getItem(MEMORY) === "1";
  } catch {
    return false;
  }
};

/** A tone that keeps ringing after each push, as a pipe or a throat does. */
function resonator(pitch: number, width: number) {
  const r = Math.exp((-Math.PI * width) / RATE);
  const [a, b] = [2 * r * Math.cos((2 * Math.PI * pitch) / RATE), -r * r];
  let [y1, y2] = [0, 0];
  return (x: number) => {
    const y = (1 - r) * x + a * y1 + b * y2;
    [y2, y1] = [y1, y];
    return y;
  };
}

/** Scales to a common loudness and blends the end into the start, so that it can repeat. */
function loop(samples: Float32Array, length: number): Float32Array<ArrayBuffer> {
  const blend = samples.length - length;
  const out = new Float32Array(length);
  let sum = 0;
  for (let i = 0; i < length; i++) {
    const t = i < blend ? i / blend : 1;
    out[i] = samples[i]! * Math.sqrt(t) + (i < blend ? samples[length + i]! * Math.sqrt(1 - t) : 0);
    sum += out[i]! ** 2;
  }
  const scale = 0.22 / Math.sqrt(sum / length);
  for (let i = 0; i < length; i++) out[i] = Math.tanh(out[i]! * scale);
  return out;
}

/** Browsers without an audio thread for pages repeat a second of the engine at this speed. */
const steady = ({ idle, top }: { idle: number; top: number }) => idle + (top - idle) * 0.4;
function engineLoop(kind: EngineKind) {
  const spec = ENGINES[kind];
  const turns = Math.round(steady(spec) / 120);
  const length = Math.round((turns * 120 * RATE) / steady(spec));
  const samples = new Float32Array(RATE + length + 2000);
  createEngine(spec, RATE)(samples, steady(spec), 0.5);
  // The first second it is still running up.
  return loop(samples.slice(RATE), length);
}

/** Two walls of a street, near and far: a few slaps and a short tail. */
function streetEcho(rate: number): [Float32Array<ArrayBuffer>, Float32Array<ArrayBuffer>] {
  const random = createRandom(31);
  const side = (slaps: number[]) => {
    const out = new Float32Array(Math.round(rate * 0.8));
    let dull = 0;
    for (let i = Math.round(rate * 0.02); i < out.length; i++) {
      const t = i / rate;
      dull += (random() * 2 - 1 - dull) * (0.1 + 0.4 * Math.exp(-t * 7));
      out[i] = dull * Math.exp(-t * 7.5) * 0.5;
    }
    for (const at of slaps) for (let i = 0; i < 40; i++) out[Math.round(at * rate) + i]! += Math.exp(-i / 9) * 0.5 * Math.exp(-at * 8);
    return out;
  };
  return [side([0.031, 0.067, 0.118]), side([0.043, 0.079, 0.131])];
}

const VOWELS = [[730, 1090], [270, 2290], [300, 870], [530, 1840], [570, 840], [500, 1500]] as const;
/** People talking at a little distance: rhythm and vowels, but no words. */
export function murmur(voices: number, seconds: number, seed = 9): Float32Array<ArrayBuffer> {
  const random = createRandom(seed);
  const length = Math.round(seconds * RATE);
  const samples = new Float32Array(length + RATE);
  for (let voice = 0; voice < voices; voice++) {
    const high = random() < 0.5;
    const pitch = high ? 185 + random() * 50 : 105 + random() * 35;
    const loud = 0.5 + random() * 0.5;
    let at = Math.round(random() * RATE);
    let phase = 0;
    while (at < samples.length) {
      // A sentence is a handful of syllables whose tune falls, then a pause.
      const syllables = 4 + Math.floor(random() * 9);
      for (let s = 0; s < syllables && at < samples.length; s++) {
        const [f1, f2] = VOWELS[Math.floor(random() * VOWELS.length)]!;
        const k = high ? 1.16 : 1;
        const mouth = [resonator(f1 * k, 90), resonator(f2 * k, 130), resonator(2700 * k, 260)];
        const long = Math.round(RATE * (0.09 + random() * 0.1));
        const tune = pitch * (1.18 - (s / syllables) * 0.3 + (random() - 0.5) * 0.12);
        const consonant = random() < 0.45 ? Math.round(RATE * 0.03) : 0;
        for (let i = 0; i < long && at + i < samples.length; i++) {
          phase += (tune * (1 + 0.012 * Math.sin(i / 700))) / RATE;
          phase %= 1;
          const breath = i < consonant ? (random() - 0.5) * 0.7 : (random() - 0.5) * 0.06;
          const x = (i < consonant ? 0 : Math.exp(-phase * 9) - 0.11) + breath;
          const swell = Math.sin((Math.PI * i) / long) ** 0.7;
          samples[at + i]! += (mouth[0]!(x) * 6 + mouth[1]!(x) * 3.4 + mouth[2]!(x) * 1.2) * swell * loud;
        }
        at += long + Math.round(RATE * random() * 0.035);
      }
      at += Math.round(RATE * (0.35 + random() * 1.5));
    }
  }
  return loop(samples, length);
}

/** Two seconds of noise, brown when `soft`. */
function noise(soft: boolean): Float32Array<ArrayBuffer> {
  const random = createRandom(soft ? 21 : 22);
  const samples = new Float32Array(RATE * 2 + 4000);
  let last = 0;
  for (let i = 0; i < samples.length; i++) {
    const white = random() * 2 - 1;
    last = last * 0.985 + white * 0.12;
    samples[i] = soft ? last : white;
  }
  return loop(samples, RATE * 2);
}

/** One second of an electric motor turning at a steady speed: the teeth of its field, and the thin note of its electronics. */
function motor(): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(RATE);
  const notes = [[180, 0.3], [360, 0.5], [540, 0.22], [1080, 0.3], [2160, 0.12], [2173, 0.1], [3240, 0.05]] as const;
  for (let i = 0; i < samples.length; i++) {
    const t = (i / RATE) * 2 * Math.PI;
    for (const [pitch, loud] of notes) samples[i]! += Math.sin(t * pitch) * loud * 0.55;
    // It beats a little, three times a turn.
    samples[i]! *= 0.9 + 0.1 * Math.sin(t * 9);
  }
  return samples;
}

const smoothly = 0.05;

function build() {
  const audio = new AudioContext({ latencyHint: "interactive" });
  const limit = audio.createDynamicsCompressor();
  limit.threshold.value = -14;
  limit.ratio.value = 5;
  const main = audio.createGain();
  main.gain.value = 0;
  main.connect(limit).connect(audio.destination);
  const buses = Object.fromEntries(GROUPS.map((group) => [group, audio.createGain()])) as Record<Group, GainNode>;
  // Ears hear a square as an even slope.
  const mixing = ({ volumes } = useSettings.getState()) => {
    for (const group of GROUPS) buses[group].gain.setTargetAtTime(volumes[group] ** 2, audio.currentTime, 0.03);
  };
  for (const group of GROUPS) buses[group].connect(main);
  mixing();
  useSettings.subscribe(mixing);
  const buffer = (samples: Float32Array<ArrayBuffer>) => {
    const b = audio.createBuffer(1, samples.length, RATE);
    b.copyToChannel(samples, 0);
    return b;
  };
  const [white, brown] = [buffer(noise(false)), buffer(noise(true))];
  const talk = buffer(murmur(5, 9));
  const hum = buffer(motor());
  const recordings = openRecordings(audio);

  /** A sound that never stops, only gets louder and softer. */
  function voice(group: Group, from: AudioBuffer, filter?: { type: BiquadFilterType; pitch: number; q?: number }) {
    const gain = audio.createGain();
    gain.gain.value = 0;
    const pan = audio.createStereoPanner();
    const shape = audio.createBiquadFilter();
    shape.type = filter?.type ?? "lowpass";
    shape.frequency.value = filter?.pitch ?? 9000;
    shape.Q.value = filter?.q ?? 0.7;
    shape.connect(gain).connect(pan).connect(buses[group]);
    let source: AudioBufferSourceNode;
    const [volume, place, tune] = [createDial(gain.gain, audio), createDial(pan.pan, audio), createDial(shape.frequency, audio)];
    let speed: ReturnType<typeof createDial>;
    const play = (what: AudioBuffer) => {
      source?.stop();
      source = audio.createBufferSource();
      source.buffer = what;
      source.loop = true;
      if (what.duration > 20) {
        // Recordings repeat after whole seconds. What is over at the end hides the silence that MP3 adds.
        source.loopStart = 0.1;
        source.loopEnd = 0.1 + Math.floor(what.duration - 0.2);
      }
      speed = createDial(source.playbackRate, audio, 0.004);
      source.connect(shape);
      source.start(0, Math.random() * what.duration);
    };
    play(from);
    return {
      play,
      set(loud: number, rate = 1, side = 0, pitch?: number, soon = smoothly) {
        volume(loud, soon);
        // What cannot be heard needs no pitch and no place.
        if (loud < 0.0005) return;
        speed(Math.max(0.05, rate), soon);
        place(Math.max(-1, Math.min(1, side)), soon);
        if (pitch) tune(pitch, soon);
      },
    };
  }

  const echo = audio.createConvolver();
  const walls = audio.createBuffer(2, Math.round(audio.sampleRate * 0.8), audio.sampleRate);
  streetEcho(audio.sampleRate).forEach((samples, side) => walls.copyToChannel(samples, side));
  echo.buffer = walls;
  const echoes = audio.createGain();
  echoes.gain.value = 0;
  echo.connect(echoes).connect(buses.engine);
  const echoing = createDial(echoes.gain, audio);

  // Only pages from a safe address get an audio thread: https, or this computer itself.
  const thread = audio.audioWorklet ? audio.audioWorklet.addModule(engineModule).then(() => true, () => false) : Promise.resolve(false);

  /** A running engine. Silent until its code has arrived. */
  function engine(group: "engine" | "traffic", kind: EngineKind) {
    const shape = audio.createBiquadFilter();
    shape.type = "lowpass";
    shape.frequency.value = 12000;
    shape.Q.value = 0.5;
    const gain = audio.createGain();
    gain.gain.value = 0;
    const pan = audio.createStereoPanner();
    shape.connect(gain).connect(pan).connect(buses[group]);
    if (group === "engine") gain.connect(echo);
    const [volume, place, tune] = [createDial(gain.gain, audio), createDial(pan.pan, audio), createDial(shape.frequency, audio)];
    let node: AudioWorkletNode | undefined;
    let works: { rpm: ReturnType<typeof createDial>; load: ReturnType<typeof createDial>; awake: boolean } | undefined;
    let looped: AudioBufferSourceNode | undefined;
    let turns: ReturnType<typeof createDial> | undefined;
    const repeat = () => {
      looped?.stop();
      looped = audio.createBufferSource();
      looped.buffer = buffer(engineLoop(kind));
      looped.loop = true;
      turns = createDial(looped.playbackRate, audio, 0.004);
      looped.connect(shape);
      looped.start();
    };
    /** The recording, once it is here: one source for each cut, all of them always running. */
    let real: { source: AudioBufferSourceNode; part: GainNode; pitch: number; speed: ReturnType<typeof createDial>; share: ReturnType<typeof createDial> }[] = [];
    const record = async () => {
      const wanted = kind;
      const cuts = await recordings.engine(wanted);
      if (wanted !== kind || cuts.some((cut) => !cut)) return;
      silence();
      const pitches = pitchesOf(kind);
      real = cuts.map((cut, i) => {
        const source = audio.createBufferSource();
        source.buffer = cut!;
        source.loop = true;
        const part = audio.createGain();
        part.gain.value = 0;
        source.connect(part).connect(shape);
        source.start(0, Math.random() * cut!.duration);
        return { source, part, pitch: pitches[i]!, speed: createDial(source.playbackRate, audio, 0.004), share: createDial(part.gain, audio) };
      });
      node?.disconnect();
      looped?.stop();
      looped = undefined;
    };
    const silence = () => {
      for (const { source, part } of real) {
        source.stop();
        part.disconnect();
      }
      real = [];
    };
    void record();
    void thread.then((ready) => {
      if (real.length) return;
      if (!ready) return repeat();
      node = new AudioWorkletNode(audio, "engine", { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { kind } });
      node.connect(shape);
      works = { rpm: createDial(node.parameters.get("rpm")!, audio, 0.004), load: createDial(node.parameters.get("load")!, audio), awake: false };
    });
    return {
      play(next: EngineKind) {
        kind = next;
        silence();
        void record();
        if (node) node.port.postMessage(next);
        else if (looped) repeat();
      },
      set(loud: number, rpm: number, load: number, { side = 0, pitch = 12000, bend = 1 } = {}) {
        if (real.length) {
          const spec = ENGINES[kind];
          const { idle, top } = RECORDED[kind];
          volume(loud * (0.34 + 0.8 * load) * (0.75 + (0.5 * rpm) / spec.top), 0.05);
          if (loud <= 0) return;
          place(Math.max(-1, Math.min(1, side)), 0.05);
          const turning = (idle + ((top - idle) * (rpm - spec.idle)) / (spec.top - spec.idle)) * bend;
          const parts = blend(real.map((cut) => cut.pitch), turning);
          real.forEach((cut, i) => {
            cut.speed(turning / cut.pitch, 0.04);
            cut.share(parts[i]!, 0.05);
          });
          // With the throttle shut the intake is quiet and only the exhaust hums on.
          tune(Math.min(pitch, 900 + load * 6500 + (rpm / spec.top) * 1800), 0.05);
          return;
        }
        volume(loud, 0.04);
        if (works) {
          // Let it fade before it stops.
          const awake = loud > 0 || (works.awake && gain.gain.value >= 0.001);
          if (awake !== works.awake) node!.parameters.get("awake")!.setValueAtTime(Number((works.awake = awake)), audio.currentTime);
        }
        if (loud <= 0) return;
        place(Math.max(-1, Math.min(1, side)), 0.05);
        tune(pitch, 0.05);
        turns?.((rpm * bend) / steady(ENGINES[kind]), 0.06);
        works?.rpm(rpm * bend, 0.04);
        works?.load(load, 0.04);
      },
    };
  }

  /** A short sound: noise through a filter, dying away. */
  function hit(group: Group, loud: number, pitch: number, seconds: number, { side = 0, q = 0.8, soft = false, type = "bandpass" as BiquadFilterType, after = 0 } = {}) {
    const now = audio.currentTime + after;
    const source = audio.createBufferSource();
    source.buffer = soft ? brown : white;
    const shape = audio.createBiquadFilter();
    shape.type = type;
    shape.frequency.value = pitch;
    shape.Q.value = q;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(loud, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    const pan = audio.createStereoPanner();
    pan.pan.value = Math.max(-1, Math.min(1, side));
    source.connect(shape).connect(gain).connect(pan).connect(buses[group]);
    source.start(now, Math.random() * 1.5);
    source.stop(now + seconds + 0.02);
  }

  /** Held tones, as from a horn, or gliding ones, as from a bird. */
  function tone(group: Group, loud: number, pitches: number[], seconds: number, { side = 0, to = 1, type = "square" as OscillatorType, cut = 1800, after = 0 } = {}) {
    const now = audio.currentTime + after;
    const shape = audio.createBiquadFilter();
    shape.frequency.value = cut;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(loud, now + Math.min(0.012, seconds / 4));
    gain.gain.setValueAtTime(loud, now + seconds * 0.75);
    gain.gain.linearRampToValueAtTime(0, now + seconds);
    const pan = audio.createStereoPanner();
    pan.pan.value = Math.max(-1, Math.min(1, side));
    shape.connect(gain).connect(pan).connect(buses[group]);
    for (const pitch of pitches) {
      const o = audio.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(pitch, now);
      o.frequency.exponentialRampToValueAtTime(pitch * to, now + seconds);
      o.connect(shape);
      o.start(now);
      o.stop(now + seconds + 0.02);
    }
  }

  /** The call to prayer as it comes over the roofs from far away: loudspeakers on several towers. */
  function call() {
    const out = audio.createGain();
    out.gain.value = 0;
    const pan = audio.createStereoPanner();
    // A horn has no depth, and the air takes the rest.
    const horn = audio.createBiquadFilter();
    horn.type = "highpass";
    horn.frequency.value = 280;
    const air = audio.createBiquadFilter();
    air.frequency.value = 2600;
    horn.connect(air).connect(out);
    for (const [late, much] of [[0.31, 0.34], [0.67, 0.22], [1.15, 0.12]] as const) {
      const delay = audio.createDelay(2);
      delay.delayTime.value = late;
      const part = audio.createGain();
      part.gain.value = much;
      air.connect(delay).connect(part).connect(out);
    }
    out.connect(pan).connect(buses.prayer);
    const [volume, place] = [createDial(out.gain, audio), createDial(pan.pan, audio)];
    let done = false;
    void recordings.load("adhan.mp3").then((voice) => {
      if (!voice) return void (done = true);
      const source = audio.createBufferSource();
      source.buffer = voice;
      source.connect(horn);
      source.onended = () => setTimeout(() => (done = true), 2500);
      source.start();
    });
    return {
      isDone: () => done,
      set(loud: number, side: number) {
        volume(loud, 0.4);
        place(Math.max(-1, Math.min(1, side)), 0.3);
      },
      end: () => out.disconnect(),
    };
  }

  return { audio, main, call, echoing, engine, white, brown, talk, hum, voice, hit, tone, load: recordings.load };
}
export type Studio = ReturnType<typeof build>;

let studio: Studio | undefined;
let muted = remembered();
export const isMuted = () => muted;

/** Browsers only allow sound after a click or a key, so this waits for the first one. */
export function openStudio(): Studio | undefined {
  if (muted || typeof AudioContext === "undefined") return studio;
  const allowed = navigator.userActivation?.hasBeenActive !== false;
  if (!studio && allowed) studio = build();
  if (studio?.audio.state === "suspended" && allowed) void studio.audio.resume();
  return studio;
}
/** Opening the speakers takes up to a second, so it is done while the game still loads. It stays silent. */
export function prepareStudio(): Studio | undefined {
  if (muted || typeof AudioContext === "undefined") return studio;
  if (!studio) {
    studio = build();
    // Some browsers only listen inside the click itself.
    const wake = () => {
      if (studio!.audio.state === "suspended" && !document.hidden) void studio!.audio.resume();
    };
    for (const kind of ["pointerup", "touchend", "keydown"]) addEventListener(kind, wake, { passive: true });
  }
  return studio;
}

export function setMuted(value: boolean) {
  muted = value;
  if (studio) studio.main.gain.setTargetAtTime(value ? 0 : 0.8, studio.audio.currentTime, 0.05);
  try {
    localStorage.setItem(MEMORY, value ? "1" : "0");
  } catch {
    // Private windows may refuse; then it is only for this visit.
  }
}
