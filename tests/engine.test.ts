import { describe, expect, it } from "vitest";
import { createEngine, type EngineKind, ENGINES } from "../src/game/engine.ts";

const RATE = 48000;
const kinds = Object.keys(ENGINES) as EngineKind[];
/** One second, after a second to get there. */
function hear(kind: EngineKind, rpm: number, load: number) {
  const samples = new Float32Array(RATE * 2);
  createEngine(ENGINES[kind], RATE)(samples, rpm, load);
  return samples.slice(RATE);
}
const loudness = (samples: Float32Array) => Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
/** How much of one pitch there is. */
function strength(samples: Float32Array, pitch: number) {
  let [re, im] = [0, 0];
  samples.forEach((x, i) => {
    const turn = (2 * Math.PI * pitch * i) / RATE;
    const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / samples.length);
    re += x * window * Math.cos(turn);
    im += x * window * Math.sin(turn);
  });
  return Math.hypot(re, im) / samples.length;
}

describe("engine sound", () => {
  it("stays within what a speaker can do, from idle to the end of the counter", () => {
    for (const kind of kinds)
      for (const rpm of [ENGINES[kind].idle, 3000, ENGINES[kind].top])
        for (const load of [0, 1]) {
          const samples = hear(kind, rpm, load);
          expect(samples.every((x) => Math.abs(x) <= 1)).toBe(true);
          expect(loudness(samples)).toBeGreaterThan(0.005);
          // Squashed flat it would sound like a buzzer.
          expect(samples.filter((x) => Math.abs(x) > 0.97).length).toBeLessThan(samples.length * 0.01);
        }
  });
  it("is much louder with the foot down", () => {
    for (const kind of kinds) expect(loudness(hear(kind, 3000, 1))).toBeGreaterThan(loudness(hear(kind, 3000, 0)) * 2);
  });
  it("beats as often as the cylinders fire", () => {
    // Six cylinders at 4000 turns a minute fire 200 times a second.
    const samples = hear("coupe", 4000, 1);
    expect(strength(samples, 200)).toBeGreaterThan(strength(samples, 217) * 4);
  });
});
