// The physics takes equal steps, sixty a second. The picture shows a moment in between two of
// them, so that nothing trembles on screens that are faster or slower than that.
import { TUNE } from "./tuning.ts";

const TURNS = new Set(["heading"]);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Remembers how things were one step ago, and gives what to show. */
export function createSteady<K extends string>(names: readonly K[]) {
  type Things = Record<K, number>;
  const before = {} as Things;
  let of: Things | null = null;
  return {
    /** Call right before each step. */
    keep(now: Things) {
      for (const name of names) before[name] = now[name];
      of = now;
    },
    /** Writes the moment between the last two steps into `out`. Without steps, or after a jump elsewhere, things are where they are. */
    show(now: Things, along: number, out: Things) {
      const { x: ax, z: az } = before as unknown as { x: number; z: number };
      const { x, z } = now as unknown as { x: number; z: number };
      const t = of === now && Math.hypot(x - ax, z - az) < 1.5 ? along : 1;
      for (const name of names) {
        if (t >= 1) out[name] = now[name];
        else out[name] = now[name] - (TURNS.has(name) ? wrap(now[name] - before[name]) : now[name] - before[name]) * (1 - t);
      }
      return out;
    },
    forget: () => void (of = null),
  };
}

/** Counts out whole steps from uneven frames. */
export function createSteps(longest = 0.2) {
  let left = 0;
  return {
    /** Runs `step` as often as it is due, and returns how far the picture is between the last two. */
    run(delta: number, step: (dt: number) => void) {
      const each = 1 / TUNE.rate;
      left += Math.min(delta, longest);
      while (left >= each - 1e-9) {
        step(each);
        left -= each;
      }
      return Math.max(0, Math.min(1, left / each));
    },
  };
}
