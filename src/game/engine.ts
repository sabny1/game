// An engine as a sound: every cylinder lets its gas out into a pipe, the pipes meet,
// and what leaves the last one is what you hear. The pipes keep their length while the
// engine turns faster, so the voice stays the same and only the beat goes up.
// No imports: this also runs on the browser's audio thread, see engine.worklet.ts.

export interface EngineSpec {
  /** Turns per minute standing still, and at the end of the counter. */
  idle: number;
  top: number;
  /** When each cylinder fires as a share of two turns, its own pipe in metres, and which exhaust it feeds. */
  cylinders: readonly (readonly [at: number, pipe: number, exhaust: number])[];
  /** Length of each exhaust in metres. */
  exhausts: readonly number[];
  /** Above this pitch the silencer swallows the sound. `leak` is the share that gets past it. */
  silencer: number;
  leak: number;
  /** Rush of gas, tick of the valves, and the breath of the intake. */
  rush: number;
  tick: number;
  breath: number;
  /** How unevenly it fires, and how often it pops with the throttle shut. */
  rough: number;
  pops: number;
  /** Brings all engines to about the same loudness. */
  level: number;
}

// Three cylinders share an exhaust. The pipes differ in length, so no two of the six sound the same.
const six = ([[0, 0.46], [2 / 6, 0.71], [4 / 6, 0.58], [1 / 6, 0.52], [3 / 6, 0.8], [5 / 6, 0.63]] as const).map(([at, pipe], i) => [at, pipe, i < 3 ? 0 : 1] as const);
export const ENGINES = {
  // Six cylinders into two exhausts of unequal length: a hoarse howl instead of a hum.
  coupe: { idle: 900, top: 7400, cylinders: six, exhausts: [1.25, 1.78], silencer: 1900, leak: 0.38, rush: 0.16, tick: 0.03, breath: 0.22, rough: 0.09, pops: 0.16, level: 5 },
  // Two big cylinders that fire unevenly: a long gap, a short gap.
  twin: { idle: 920, top: 6300, cylinders: [[0, 0.42, 0], [0.4375, 0.62, 0]], exhausts: [1.15], silencer: 1700, leak: 0.4, rush: 0.22, tick: 0.05, breath: 0.2, rough: 0.16, pops: 0.12, level: 5 },
  single: { idle: 1500, top: 8200, cylinders: [[0, 0.55, 0]], exhausts: [0.62], silencer: 1000, leak: 0.18, rush: 0.2, tick: 0.1, breath: 0.2, rough: 0.1, pops: 0.01, level: 5 },
  car: { idle: 800, top: 6000, cylinders: [[0, 0.5, 0], [0.25, 0.36, 0], [0.5, 0.42, 0], [0.75, 0.6, 0]], exhausts: [2.9], silencer: 620, leak: 0.1, rush: 0.16, tick: 0.05, breath: 0.15, rough: 0.07, pops: 0, level: 5 },
  diesel: { idle: 700, top: 3400, cylinders: [[0, 0.5, 0], [0.25, 0.34, 0], [0.5, 0.43, 0], [0.75, 0.64, 0]], exhausts: [3.3], silencer: 700, leak: 0.14, rush: 0.2, tick: 0.34, breath: 0.15, rough: 0.12, pops: 0, level: 5 },
} satisfies Record<string, EngineSpec>;
export type EngineKind = keyof typeof ENGINES;

/** Metres per second in hot gas. */
const SOUND = 480;
/** Shares of the two turns: the outlet opens and closes, the inlet opens and closes. */
const [OPEN, SHUT, INLET, SEALED] = [0.185, 0.515, 0.49, 0.8];

/** A stretch of pipe with a wave running each way. */
class Pipe {
  private readonly out: Float32Array;
  private readonly back: Float32Array;
  private at = 0;
  constructor(metres: number, rate: number) {
    const samples = Math.max(2, Math.round((metres / SOUND) * rate));
    this.out = new Float32Array(samples);
    this.back = new Float32Array(samples);
  }
  /** What arrives at the far end, and what comes back to the near end. */
  get far() {
    return this.out[this.at]!;
  }
  get near() {
    return this.back[this.at]!;
  }
  /** One step on: a new wave goes in at each end. */
  push(intoNear: number, intoFar: number) {
    this.out[this.at] = intoNear;
    this.back[this.at] = intoFar;
    this.at = this.at + 1 === this.out.length ? 0 : this.at + 1;
  }
}

/** Share of the way a simple filter moves each sample. */
const share = (pitch: number, rate: number) => 1 - Math.exp((-2 * Math.PI * pitch) / rate);

export function createEngine(spec: EngineSpec, rate: number, seed = 7) {
  let dice = seed * 7919 + 1;
  /** Between -1 and 1. */
  const noise = () => {
    dice = (Math.imul(dice, 1664525) + 1013904223) | 0;
    return dice / 2147483648;
  };
  const cylinders = spec.cylinders.map(([at, pipe, exhaust], i) => ({ at,
    // Every cylinder has its own habit, and that gives the note its growl.
    habit: 1 + 0.14 * Math.sin(i * 2.4 + 0.7), exhaust, pipe: new Pipe(pipe, rate), before: 0, force: 1, pop: 0, tick: 0, gives: 0 }));
  const exhausts = spec.exhausts.map((metres, i) => ({ pipe: new Pipe(metres, rate), feeds: cylinders.filter((c) => c.exhaust === i).length, sum: 0, push: 0, meet: 0, end: 0, soft1: 0, soft2: 0 }));
  const [edge, ending, quiet, hush, gritty, deep] = [share(1100, rate), share(3400, rate), share(spec.silencer, rate), share(3800, rate), share(5200, rate), share(24, rate)];
  // The box of the air filter rings low.
  const ring = (2 * Math.PI * 175) / rate;
  const box = { r: Math.exp((-Math.PI * 85) / rate), a: 0, gain: 0, y1: 0, y2: 0 };
  box.a = 2 * box.r * Math.cos(ring);
  box.gain = 2 * (1 - box.r) * Math.sin(ring);
  let [phase, turn, pull, wander, hiss, tickLow, floor] = [0, spec.idle, 0, 0, 0, 0, 0];
  const glide = share(9, rate);
  const drift = share(3, rate);

  /** Fills `out`. `rpm` and `load` (throttle, 0 to 1) are where it should be heading. */
  return (out: Float32Array, rpm: number, load: number) => {
    for (let i = 0; i < out.length; i++) {
      turn += (rpm - turn) * glide * 2;
      pull += (load - pull) * glide * 1.6;
      const white = noise();
      hiss += (white - hiss) * gritty;
      wander += (white - wander) * drift;
      const slow = Math.max(0, 1 - turn / (spec.idle * 2.2));
      phase += ((turn * (1 + wander * (0.25 + slow) * spec.rough)) / 120) / rate;
      if (phase >= 1) phase -= 1;
      const coasting = pull < 0.12 && turn > spec.top * 0.34;
      let [sucks, ticks] = [0, 0];
      for (const c of cylinders) {
        let p = phase - c.at;
        if (p < 0) p += 1;
        if (p < c.before) {
          // No two explosions are alike, least of all at idle.
          c.force = c.habit + noise() * spec.rough * (0.3 + slow * 1.5);
          c.pop = coasting && Math.abs(noise()) < spec.pops ? 0.7 + Math.abs(noise()) * 1.1 : 0;
          c.tick = 1;
        }
        c.before = p;
        let [flow, open] = [0, 0];
        if (p > OPEN && p < SHUT) {
          const u = (p - OPEN) / (SHUT - OPEN);
          // First the bang of the gas let loose, then the piston pushing out the rest.
          const bang = (1 - Math.exp(-u / (0.04 - pull * 0.03))) * Math.exp(-u / 0.1);
          open = Math.sin(Math.PI * u);
          flow = c.force * ((0.34 + 0.82 * pull + c.pop) * bang * 1.6 + 0.08 * open);
          flow += flow * hiss * spec.rush * (1.1 + pull + c.pop * 1.5);
        }
        if (p > INLET && p < SEALED) sucks += Math.sin((Math.PI * (p - INLET)) / (SEALED - INLET));
        ticks += c.tick;
        c.tick *= 0.992;
        exhausts[c.exhaust]!.sum += c.pipe.far;
        c.gives = flow + c.pipe.near * (0.8 - 0.5 * open);
      }
      let sound = 0;
      for (const e of exhausts) {
        // Where the pipes meet, every one of them feels the same pressure. The exhaust is twice as wide.
        e.meet = (2 * (e.sum + 2 * e.pipe.near)) / (e.feeds + 2);
        e.sum = 0;
        const leaves = e.pipe.far;
        // The open end throws the deep part of the wave back upside down and lets the rest out.
        e.end += (leaves - e.end) * ending;
        e.pipe.push(e.meet - e.pipe.near, -0.72 * e.end);
        const gas = leaves - 0.72 * e.end;
        // You hear how fast the flow changes, so the hard edges carry further than the slow push.
        e.push += (gas - e.push) * edge;
        const free = gas - e.push * 0.62;
        e.soft1 += (free - e.soft1) * quiet;
        e.soft2 += (e.soft1 - e.soft2) * quiet;
        sound += e.soft2 * 1.25 + free * spec.leak;
      }
      for (const c of cylinders) c.pipe.push(c.gives, exhausts[c.exhaust]!.meet - c.pipe.far);
      const air = sucks * (0.12 + pull) * (1 + hiss * 0.8);
      const y = box.gain * air + box.a * box.y1 - box.r * box.r * box.y2;
      box.y2 = box.y1;
      box.y1 = y;
      tickLow += (white - tickLow) * hush;
      sound += y * spec.breath * 0.35 + (white - tickLow) * ticks * spec.tick * 0.22;
      // Air pushes, but a speaker needs the middle at zero.
      floor += (sound - floor) * deep;
      out[i] = Math.tanh((sound - floor) * spec.level * (1.1 + pull * 0.5));
    }
  };
}
