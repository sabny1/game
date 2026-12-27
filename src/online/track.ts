// Where another player is right now, worked out from what the server says eight times a second.
// The picture shows them a moment in the past, so that there is nearly always a next place to
// move towards.
import { type At, BEAT, type How } from "./protocol.ts";

/** Milliseconds behind. */
const BEHIND = BEAT * 1.7;
/** Without news they roll on for so long, then stand. */
const AHEAD = 260;
/** Further than this in one step is a jump across town, not a ride. */
const JUMP = 30;

interface Sample {
  t: number;
  at: At;
}
export interface Now {
  x: number;
  z: number;
  heading: number;
  how: How;
  speed: number;
  steer: number;
  lift: number;
  vx: number;
  vz: number;
}
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function createTrack(first: At, t: number) {
  let samples: Sample[] = [{ t, at: first }];
  const now: Now = { x: first[0], z: first[1], heading: first[2], how: first[3], speed: 0, steer: 0, lift: 0, vx: 0, vz: 0 };
  return {
    now,
    push(at: At, t: number) {
      const last = samples[samples.length - 1]!;
      if (Math.hypot(at[0] - last.at[0], at[1] - last.at[1]) > JUMP) samples = [];
      // They stood still until just now: nobody said so, because nothing had changed.
      else if (t - last.t > BEAT * 2.5) samples.push({ t: t - BEAT, at: last.at });
      // Messages may arrive in a bunch. Spread them out again.
      samples.push({ t: Math.max(t, (samples.at(-1)?.t ?? t - BEAT) + BEAT * 0.6), at });
      if (samples.length > 12) samples.shift();
    },
    /** Moves `now` to the time `t`. */
    step(t: number): Now {
      const at = t - BEHIND;
      while (samples.length > 2 && samples[1]!.t <= at) samples.shift();
      const [a, b] = [samples[0]!, samples[1]];
      const from = a.at;
      if (!b || at < a.t) {
        const over = b ? 0 : Math.min(AHEAD, Math.max(0, at - a.t)) / 1000;
        const rolling = !b && from[3] !== 0 && at - a.t < AHEAD ? from[4] : 0;
        const [vx, vz] = [-Math.sin(from[2]) * rolling, -Math.cos(from[2]) * rolling];
        return Object.assign(now, { x: from[0] + (from[3] ? -Math.sin(from[2]) * from[4] * over : 0), z: from[1] + (from[3] ? -Math.cos(from[2]) * from[4] * over : 0), heading: from[2], how: from[3], speed: rolling, steer: from[5], lift: 0, vx, vz });
      }
      const to = b.at;
      const long = Math.max(1, b.t - a.t);
      const u = Math.min(1, (at - a.t) / long);
      const mix = (i: 0 | 1 | 4 | 5 | 6) => from[i] + (to[i] - from[i]) * u;
      const s = 1000 / long;
      return Object.assign(now, { x: mix(0), z: mix(1), heading: from[2] + turn(from[2], to[2]) * u, how: u < 0.5 ? from[3] : to[3], speed: mix(4), steer: mix(5), lift: mix(6), vx: (to[0] - from[0]) * s, vz: (to[1] - from[1]) * s });
    },
  };
}
export type Track = ReturnType<typeof createTrack>;
