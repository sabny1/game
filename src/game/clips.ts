// How the player moves: poses over time, written for this game by hand, so there is nobody to
// ask for a licence. None of them travels: the physics moves the body, and body.ts puts the
// feet on the ground. What is marked `standIn` waits for a better one. Getting in, on and
// down on a chair is in stage.ts, because there hands and feet have a place to be.

/** Numbers that make up a pose. Angles are in radians, distances in metres. */
export const C = {
  /** Hips: to the right, up, back; bowed forward, turned left, tipped to the left. */
  px: 0, py: 1, pz: 2, bow: 3, yaw: 4, roll: 5,
  /** Spine, chest and head, on top of what is below them. */
  spineBow: 6, spineYaw: 7, spineRoll: 8, chestBow: 9, chestYaw: 10, chestRoll: 11, headBow: 12, headYaw: 13, headRoll: 14,
  /** Arms: forward, out to the side, twisted inward, and the elbow. */
  armR: 15, outR: 16, twistR: 17, elbowR: 18, armL: 19, outL: 20, twistL: 21, elbowL: 22,
  /** Feet as the clip wants them, from the ground under the hips. Only used off the ground and in vehicles. */
  xR: 23, yR: 24, zR: 25, tipR: 26, xL: 27, yL: 28, zL: 29, tipL: 30,
} as const;
export const CHANNELS = 31;
export type Pose = Float64Array;
export const createPose = (): Pose => new Float64Array(CHANNELS);

const { sin, cos, PI, max, min, abs, exp } = Math;
const ramp = (a: number, b: number, x: number) => {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
type Part = Partial<Record<keyof typeof C, number>>;
const put = (out: Pose, part: Part, weight = 1) => {
  for (const name in part) {
    const k = C[name as keyof typeof C];
    out[k] = out[k]! + part[name as keyof typeof C]! * weight;
  }
};
/**
 * The strides share one clock: `t` runs from 0 to 1 over a left and a right step, and at 0
 * the right foot touches the ground, in all three. So a left foot always meets a left foot.
 */
interface Stride {
  /** Arms: middle and swing, elbow and how much it opens and closes. */
  arm: number; swing: number; elbow: number; flex: number; out: number;
  /** Hips and shoulders against each other. */
  hips: number; chest: number;
  low: number; bounce: number; sway: number; dip: number; bow: number;
  /** Moment at which the body is lowest. */
  sunk: number;
}
const stride = (s: Stride) => (t: number, out: Pose, w: number) => {
  const c = cos(2 * PI * t);
  const side = sin(2 * PI * t + 0.25);
  const [r, l] = [s.arm - s.swing * c, s.arm + s.swing * c];
  put(out, {
    px: side * s.sway, py: s.low - s.bounce * cos(4 * PI * (t - s.sunk)),
    bow: s.bow, yaw: s.hips * c, roll: side * s.dip,
    spineBow: s.bow * 0.4, spineYaw: -(s.hips + s.chest) * 0.5 * c, spineRoll: -side * s.dip * 0.7,
    chestBow: s.bow * 0.2, chestYaw: -(s.hips + s.chest) * 0.5 * c, chestRoll: -side * s.dip * 0.4,
    // The eyes stay on the road.
    headBow: -s.bow * 1.35, headYaw: s.chest * 0.85 * c, headRoll: side * s.dip * 0.15,
    armR: r, armL: l, outR: s.out, outL: s.out, twistR: s.elbow * 0.24, twistL: s.elbow * 0.24,
    elbowR: s.elbow - s.flex * c, elbowL: s.elbow + s.flex * c,
  }, w);
};

export interface Clip {
  name: string;
  seconds: number;
  loops: boolean;
  /** Moves the body over the ground by itself. */
  rootMotion: false;
  /** A stand-in until there is a recorded one. */
  standIn: boolean;
  /** Adds this pose to `out`. `t` is seconds, or 0 to 1 for strides and for getting in and out. */
  pose(t: number, out: Pose, weight: number): void;
}
const clip = (name: string, seconds: number, loops: boolean, standIn: boolean, pose: Clip["pose"]): Clip => ({ name, seconds, loops, rootMotion: false, standIn, pose });

export const CLIPS = {
  idle: clip("idle", 8, true, false, (t, out, w) => {
    const breath = sin((t * 2 * PI) / 4);
    // The weight goes from one leg to the other now and then.
    const lean = sin((t * 2 * PI) / 8) * 0.75 + sin((t * 2 * PI) / 4 + 1) * 0.1;
    put(out, {
      px: lean * 0.022, py: -0.014 - abs(lean) * 0.006, roll: lean * 0.035, spineRoll: -lean * 0.03, chestRoll: -lean * 0.012,
      bow: 0.015, chestBow: -0.012 * breath, spineBow: 0.012 + breath * 0.006, headBow: -0.03 + breath * 0.008,
      headYaw: sin((t * 2 * PI) / 8 + 0.8) * 0.13, yaw: lean * 0.03,
      armR: 0.05 + breath * 0.012, armL: 0.03 + breath * 0.012, outR: 0.05 + breath * 0.008, outL: 0.05 + breath * 0.008, elbowR: 0.2, elbowL: 0.24, twistR: 0.12, twistL: 0.12,
    }, w);
  }),
  walk: clip("walk", 0.85, true, false, stride({ arm: 0.02, swing: 0.36, elbow: 0.3, flex: 0.13, out: 0.055, hips: 0.1, chest: 0.09, low: -0.024, bounce: 0.012, sway: 0.02, dip: 0.035, bow: 0.03, sunk: 0.06 })),
  run: clip("run", 0.64, true, false, stride({ arm: 0.06, swing: 0.52, elbow: 1.42, flex: 0.2, out: 0.1, hips: 0.13, chest: 0.16, low: -0.06, bounce: 0.03, sway: 0.012, dip: 0.04, bow: 0.1, sunk: 0.15 })),
  sprint: clip("sprint", 0.55, true, false, stride({ arm: 0.1, swing: 0.78, elbow: 1.52, flex: 0.26, out: 0.11, hips: 0.17, chest: 0.2, low: -0.075, bounce: 0.034, sway: 0.008, dip: 0.045, bow: 0.17, sunk: 0.12 })),
  stop: clip("stop", 0.45, false, false, (_, out, w) =>
    put(out, { py: -0.06, pz: 0.05, bow: -0.1, spineBow: 0.1, chestBow: 0.04, headBow: -0.02, armR: 0.16, armL: 0.16, outR: 0.2, outL: 0.2, elbowR: 0.55, elbowL: 0.55, twistR: 0.1, twistL: 0.1 }, w)),
  pivot: clip("turn-round", 0.45, false, true, (t, out, w) => {
    const deep = sin(PI * min(1, t / 0.45));
    put(out, { py: -0.07 - deep * 0.07, bow: 0.1 + deep * 0.1, spineBow: 0.1, spineYaw: deep * 0.2, chestYaw: deep * 0.22, headBow: -0.1, headYaw: deep * 0.25, armR: 0.25, armL: -0.15, outR: 0.3, outL: 0.36, elbowR: 0.9, elbowL: 0.8, twistR: 0.2, twistL: 0.2 }, w);
  }),
  jump: clip("jump", 0.33, false, false, (t, out, w) => {
    const up = ramp(0, 0.14, t);
    put(out, {
      py: 0.02, bow: 0.06, spineBow: 0.03, chestBow: -0.08 * up, headBow: -0.05, armR: 0.35 + up * 0.75, armL: 0.2 + up * 0.4, outR: 0.28, outL: 0.4, elbowR: 0.85, elbowL: 0.8,
      xR: 0.1, yR: 0.05 + up * 0.24, zR: -0.12 - up * 0.13, tipR: 0.35, xL: -0.1, yL: 0.02 + up * 0.1, zL: 0.12 + up * 0.2, tipL: 0.55 + up * 0.35,
    }, w);
  }),
  fall: clip("fall", 0.6, true, false, (t, out, w) => {
    const reach = ramp(0.05, 0.3, t);
    put(out, {
      py: -0.02, bow: 0.1, spineBow: 0.06, headBow: 0.05, armR: 0.5 - reach * 0.2 + sin(t * 9) * 0.05, armL: 0.35 + cos(t * 9) * 0.05, outR: 0.5, outL: 0.55, elbowR: 0.7, elbowL: 0.75,
      xR: 0.1, yR: 0.2 - reach * 0.17, zR: -0.2 + reach * 0.06, tipR: 0.15, xL: -0.1, yL: 0.12 - reach * 0.08, zL: 0.2 - reach * 0.06, tipL: 0.6 - reach * 0.3,
    }, w);
  }),
  land: clip("land", 0.26, false, false, (t, out, w) => {
    const give = min(1, t / 0.05) * exp(-max(0, t - 0.05) * 9);
    put(out, { py: -0.03 - give * 0.13, bow: 0.06 + give * 0.18, spineBow: 0.05 + give * 0.12, headBow: -0.05 - give * 0.16, armR: 0.2 + give * 0.15, armL: 0.15 + give * 0.15, outR: 0.12 + give * 0.25, outL: 0.12 + give * 0.25, elbowR: 0.6, elbowL: 0.6 }, w);
  }),
} satisfies Record<string, Clip>;
export type ClipName = keyof typeof CLIPS;
