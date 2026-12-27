import { describe, expect, it } from "vitest";
import { createTaps, DOUBT, LINGER, paceOfTaps, pressTap, releaseTap, settleTap } from "../src/game/taps.ts";

/** Presses at each of these times and lets go 60 ms later; tells which of them jumped. */
function play(times: number[]) {
  const taps = createTaps();
  const jumps = times.map((t) => {
    pressTap(taps, t);
    const { jump } = taps;
    releaseTap(taps, t + 60);
    return jump;
  });
  return { taps, jumps };
}

describe("Space on foot", () => {
  it("jumps once on a single press, and does not run", () => {
    const { taps, jumps } = play([0]);
    expect(jumps).toEqual([true]);
    expect(paceOfTaps(taps, 100)).toBe("walk");
  });
  it("runs on a streak without hopping along, and stops when it ends", () => {
    const { taps, jumps } = play([0, 180, 360, 540]);
    expect(jumps).toEqual([true, false, false, false]);
    expect(paceOfTaps(taps, 700)).toBe("run");
    expect(paceOfTaps(taps, 540 + 60 + LINGER)).toBe("walk");
  });
  it("sprints when it goes on", () => {
    expect(paceOfTaps(play([0, 150, 300, 450, 600, 750]).taps, 900)).toBe("sprint");
  });
  it("jumps on the run after a short pause, and keeps running", () => {
    const { taps, jumps } = play([0, 180, 360, 540, 1000]);
    expect(jumps.at(-1)).toBe(true);
    expect(paceOfTaps(taps, 1100)).toBe("run");
  });
  it("waits on the move whether it is a jump or a run", () => {
    const taps = createTaps();
    pressTap(taps, 0, true);
    expect([taps.jump, taps.doubt]).toEqual([false, true]);
    releaseTap(taps, 60);
    expect(settleTap(taps, DOUBT - 20)).toBe(false);
    expect(settleTap(taps, DOUBT + 1)).toBe(true);
    expect(settleTap(taps, DOUBT + 2)).toBe(false);
    // A second press in time makes it a run without any jump.
    pressTap(taps, 2000, true);
    releaseTap(taps, 2050);
    pressTap(taps, 2150, true);
    expect(settleTap(taps, 2400)).toBe(false);
    expect([taps.jump, paceOfTaps(taps, 2200)]).toEqual([false, "run"]);
    // On the run there is no doubt.
    releaseTap(taps, 2200);
    pressTap(taps, 2700, true);
    expect(taps.jump).toBe(true);
  });
  it("takes slow presses for jumps", () => {
    expect(play([0, 900, 1800]).jumps).toEqual([true, true, true]);
  });
});
