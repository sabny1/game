// How people hold themselves. Every person on the street has twenty numbers that say how
// their joints stand; the shader in people.ts bends the model by them. Plain maths.

/** Where each joint sits in a person's row of numbers. Angles are in radians. */
export const JOINT = {
  /** Place in the walking rhythm, and how much of a walk it is: 1 walks, 1.55 runs. */
  beat: 0, effort: 1,
  /** Head to the left, and the upper body forward. */
  head: 2, lean: 3,
  /** Upper arms forward, forearms forward. */
  armR: 4, armL: 5, elbowR: 6, elbowL: 7,
  /** Both thighs forward, both shins back, and metres the whole body comes down. */
  hip: 8, knee: 9, drop: 10,
  /** Arms out to the side, and legs apart. */
  sideR: 11, legs: 12, twist: 13,
  /** Forearms turned to the middle, where two hands hold one thing. */
  inR: 14, inL: 15, nod: 16,
  /** Colour of the trousers: brighter, and warmer. */
  shade: 17, warm: 18, sideL: 19,
} as const;
export type Joint = keyof typeof JOINT;
export const JOINTS = 20;

export type Doing =
  | "walk" | "jog" | "stand" | "sit" | "sit-phone" | "stretch" | "jacks" | "wait" | "phone" | "shop" | "carry" | "sweep" | "chat" | "listen" | "eat" | "sell"
  | "photo" | "smile" | "guitar" | "sing" | "guide" | "crouch" | "push" | "shelter" | "umbrella" | "dig" | "play" | "startle" | "dive" | "glare" | "wave";

const { sin, cos, max, min, abs, floor, PI } = Math;
const soft = (t: number) => t * t * (3 - 2 * t);
const ramp = (a: number, b: number, x: number) => soft(max(0, min(1, (x - a) / (b - a))));
/** 0 most of the time and 1 for `on` seconds out of every `each`, with soft edges. */
const now_ = (t: number, each: number, on: number) => {
  const at = ((t % each) + each) % each;
  return ramp(0, 0.5, at) * (1 - ramp(on, on + 0.5, at));
};

type Row = { [index: number]: number };
type Set = Partial<Record<Joint, number>>;
const J = JOINT;

/**
 * Writes the wanted joints for `doing` into `out`, except the walking rhythm and the
 * trousers. `t` is this person's own clock in seconds, so no two move together.
 */
export function pose(doing: Doing, t: number, out: Row) {
  for (let k = 1; k < JOINTS; k++) if (k !== J.shade && k !== J.warm) out[k] = 0;
  const put = (set: Set) => {
    for (const key in set) out[J[key as Joint]] = set[key as Joint]!;
  };
  // Nobody stands like a post: the weight moves over and the eyes wander.
  const idle = { head: 0.35 * sin(t * 0.37) * sin(t * 0.13 + 1), lean: 0.02 + 0.015 * sin(t * 0.8), armR: 0.05, armL: 0.05, elbowR: 0.22, elbowL: 0.2, sideR: 0.05, sideL: 0.05, twist: 0.05 * sin(t * 0.31), legs: 0.05 };
  put(idle);
  switch (doing) {
    case "walk":
      return put({ effort: 1, lean: 0.03, legs: 0, twist: 0, sideR: 0.02, sideL: 0.02 });
    case "carry":
      return put({ effort: 0.9, lean: 0.02, legs: 0, twist: 0, elbowR: 0.35, elbowL: 0.35 });
    case "jog":
      return put({ effort: 1.5, lean: 0.12, legs: 0, twist: 0, head: 0 });
    case "push":
      return put({ effort: 0.75, lean: 0.24, armR: 0.75, armL: 0.75, elbowR: 0.35, elbowL: 0.35, legs: 0, twist: 0, nod: 0.12 });
    case "sit":
      return put({ hip: 1.5, knee: 1.42, drop: 0.4, lean: 0.1 + 0.03 * sin(t * 0.4), armR: 0.42, armL: 0.4, elbowR: 0.85, elbowL: 0.8, inR: 0.35, inL: 0.35, legs: 0.09, nod: 0.06 });
    case "sit-phone":
      return put({ hip: 1.5, knee: 1.42, drop: 0.4, lean: 0.2, armR: 0.45, armL: 0.42, elbowR: 1.5, elbowL: 1.35, inR: 0.55, inL: 0.6, legs: 0.07, nod: 0.42, head: 0.05 * sin(t) });
    case "stretch": {
      const part = floor(t / 7) % 3;
      const s = sin(t * 1.5);
      if (part === 0) return put({ sideR: 2.5, sideL: 2.5, elbowR: 0.25, elbowL: 0.25, twist: 0, lean: 0.02, legs: 0.2, head: 0, armR: 0.1 + 0.25 * s, armL: 0.1 + 0.25 * s });
      if (part === 1) return put({ armR: 1.45, armL: 1.45, elbowR: 0.5, elbowL: 0.5, inR: 0.5, inL: 0.5, twist: 0.75 * s, head: 0.2 * s, legs: 0.2 });
      const down = 0.5 - 0.5 * cos(t * 1.1);
      return put({ lean: 1.35 * down, armR: 0.9 * down, armL: 0.9 * down, elbowR: 0.1, elbowL: 0.1, legs: 0.16, head: 0, nod: 0.2 * down });
    }
    case "jacks": {
      const s = 0.5 - 0.5 * cos(t * 5.4);
      return put({ sideR: 0.15 + 2.45 * s, sideL: 0.15 + 2.45 * s, legs: 0.38 * s, drop: -0.09 * abs(sin(t * 5.4)), knee: 0.12 * (1 - s), hip: 0.06 * (1 - s), head: 0, twist: 0, lean: 0.02 });
    }
    case "wait": {
      const watch = now_(t, 11, 2.2);
      return put({ head: 0.95 * sin(t * 0.55) * (1 - watch), armL: 0.05 + 0.35 * watch, elbowL: 0.22 + 1.45 * watch, inL: 0.9 * watch, nod: 0.38 * watch, sideR: 0.08 });
    }
    case "phone":
      return put({ armR: 0.28, elbowR: 1.55, inR: 0.45, nod: 0.4, head: 0.06 * sin(t * 0.6), elbowL: 0.35 });
    case "shop": {
      const point = now_(t, 9, 2);
      return put({ head: 0.55 * sin(t * 0.6), nod: 0.16 + 0.12 * sin(t * 0.9), lean: 0.1, armR: 0.05 + 1.0 * point, elbowR: 0.3 + 0.25 * point, elbowL: 1.25, inL: 0.3 });
    }
    case "sweep": {
      const s = sin(t * 2.7);
      return put({ lean: 0.34, armR: 0.66 + 0.14 * s, armL: 0.78 + 0.1 * s, elbowR: 0.55, elbowL: 0.95, inR: 0.42, inL: 0.62, twist: 0.3 * s, nod: 0.24, head: 0, legs: 0.13, knee: 0.1, hip: 0.08 });
    }
    case "chat":
      return put({
        head: 0.22 * sin(t * 0.7), nod: 0.07 * sin(t * 2.6),
        armR: 0.32 + 0.24 * sin(t * 1.9), elbowR: 1.2 + 0.38 * sin(t * 2.7 + 1), inR: 0.15 + 0.25 * sin(t * 1.3),
        armL: 0.16 + 0.14 * sin(t * 1.4 + 2), elbowL: 0.85 + 0.3 * sin(t * 2.1), sideR: 0.14, sideL: 0.1,
      });
    case "listen": {
      const laugh = now_(t, 13, 1.6);
      return put({ head: 0.18 * sin(t * 0.5), nod: 0.1 * max(0, sin(t * 2.2)) + laugh * 0.1 * sin(t * 13), elbowR: 1.5, elbowL: 1.5, armR: 0.2, armL: 0.24, inR: 1.0, inL: 1.0, lean: -0.02 + 0.1 * laugh });
    }
    case "eat": {
      const bite = now_(t, 3.4, 0.9);
      return put({ armL: 0.32, elbowL: 1.45, inL: 0.55, armR: 0.3 + 0.55 * bite, elbowR: 1.4 + 0.75 * bite, inR: 0.62, nod: 0.24 - 0.12 * bite, head: 0.25 * sin(t * 0.33), lean: 0.05 });
    }
    case "sell":
      return put({ lean: 0.18, armR: 0.6 + 0.16 * sin(t * 3.1), elbowR: 0.95, inR: 0.3 + 0.22 * sin(t * 2.3), armL: 0.58 + 0.1 * sin(t * 2.2 + 1), elbowL: 0.95, inL: 0.3, nod: 0.26 - 0.3 * now_(t, 8, 2.4), head: 0.15 * sin(t * 0.7) });
    case "photo":
      return put({ armR: 1.12, armL: 1.12, elbowR: 0.95, elbowL: 0.95, inR: 0.55, inL: 0.55, head: 0, lean: -0.04, nod: 0.02, legs: 0.14 });
    case "smile":
      return put({ sideR: 0.3, armR: 0.55, elbowR: 2.0, inR: 0.25, sideL: 0.5, elbowL: 1.4, inL: 1.3, head: 0.1 * sin(t * 0.8), legs: 0.06 });
    case "guitar":
      return put({ armR: 0.12, sideR: 0.36, elbowR: 1.42 + 0.13 * sin(t * 10.5), inR: 1.15, armL: 0.42, sideL: 0.42, elbowL: 1.62, inL: 0.02, nod: 0.16 + 0.07 * sin(t * 5.25), head: 0.24 * sin(t * 0.6), twist: 0.05 * sin(t * 2.6), knee: 0.05 });
    case "sing":
      return put({ armR: 0.4, elbowR: 1.9, inR: 0.6, armL: 0.5 + 0.35 * sin(t * 1.3), elbowL: 0.9, sideL: 0.3, nod: -0.05 + 0.07 * sin(t * 5.25), head: 0.3 * sin(t * 0.7), twist: 0.1 * sin(t * 2.6) });
    case "guide": {
      const s = sin(t * 5.2);
      return put({ armR: 1.45, elbowR: 0.75 + 0.7 * s, sideR: 0.25, armL: 0.95, elbowL: 0.6 + 0.4 * s, sideL: 0.4, head: 0.25 * sin(t * 0.9), legs: 0.15, lean: 0.06 });
    }
    case "wave":
      return put({ sideR: 2.45, elbowR: 0.4 + 0.35 * sin(t * 7), head: 0 });
    case "crouch":
      return put({ hip: 1.95, knee: 2.2, drop: 0.5, lean: 0.42, armR: 0.95 + 0.12 * sin(t * 4.3), armL: 0.9, elbowR: 0.6 + 0.2 * sin(t * 4.3 + 1), elbowL: 0.65, inR: 0.25, inL: 0.25, nod: 0.12, legs: 0.16, head: 0.1 * sin(t * 0.7) });
    case "dig": {
      const s = 0.5 - 0.5 * cos(t * 2.3);
      return put({ lean: 0.22 + 0.42 * s, armR: 0.75 - 0.2 * s, armL: 0.6 + 0.35 * s, elbowR: 0.75, elbowL: 0.3 + 0.3 * (1 - s), inR: 0.5, inL: 0.3, twist: 0.35 * (1 - s), knee: 0.24 * s, hip: 0.2 * s, drop: 0.03 * s, legs: 0.18, nod: 0.15 });
    }
    case "shelter":
      return put({ armR: 0.24, armL: 0.28, elbowR: 1.75, elbowL: 1.75, inR: 1.2, inL: 1.2, nod: -0.12 * now_(t, 7, 2.5), lean: 0.05 });
    case "umbrella":
      return put({ effort: 1, armR: 0.42, elbowR: 1.75, inR: 0.12, lean: 0.03, legs: 0, twist: 0 });
    case "play": {
      const s = sin(t * 3.1);
      return put({ knee: 0.42 + 0.12 * s, hip: 0.34 + 0.1 * s, drop: 0.045, lean: 0.24, armR: 0.35, armL: 0.35, elbowR: 0.95, elbowL: 0.95, sideR: 0.42, sideL: 0.42, legs: 0.2, twist: 0.12 * s, head: 0 });
    }
    case "startle":
      return put({ armR: 0.95, armL: 0.95, elbowR: 1.25, elbowL: 1.25, sideR: 0.3, sideL: 0.3, lean: -0.16, head: 0, twist: 0, effort: 0.5, legs: 0 });
    case "dive":
      return put({ effort: 1.55, lean: 0.32, armR: 0.75, armL: 0.75, elbowR: 0.5, elbowL: 0.5, sideR: 0.55, sideL: 0.55, head: 0, legs: 0, twist: 0 });
    case "glare":
      return put({ armR: 1.25, elbowR: 0.45 + 0.5 * max(0, sin(t * 7)), sideR: 0.15, sideL: 0.42, elbowL: 1.4, inL: 1.0, lean: 0.12, head: 0, legs: 0.12 });
    case "stand":
  }
}

/** Radians of the walking rhythm for a metre walked, so that feet do not slide. */
export const RHYTHM = { walk: 4.6, jog: 3.1 } as const;
export const isMoving = (doing: Doing) => doing === "walk" || doing === "jog" || doing === "push" || doing === "carry" || doing === "dive" || doing === "umbrella";
export const turnTo = (from: number, to: number) => {
  const turn = (to - from) % (2 * PI);
  return turn > PI ? turn - 2 * PI : turn < -PI ? turn + 2 * PI : turn;
};

const spin = (p: number[], i: 0 | 1 | 2, k: 0 | 1 | 2, angle: number, pi: number, pk: number) => {
  const [a, b] = [p[i]! - pi, p[k]! - pk];
  p[i] = a * cos(angle) - b * sin(angle) + pi;
  p[k] = a * sin(angle) + b * cos(angle) + pk;
};
/**
 * Where a hand is, in the body's own metres, bent the way the shader in people.ts bends
 * it. For what people hold. `side` 1 is the right hand, -1 the left.
 */
export function handOf(row: Row, side: 1 | -1): [number, number, number] {
  const right = side > 0;
  const p = [0.245 * side, 0.78, -0.02];
  const swing = sin(row[J.beat]!) * side * row[J.effort]!;
  const dash = max(0, min(1, (row[J.effort]! - 1) / 0.55));
  const raised = row[right ? J.armR : J.armL]!;
  const elbow = 0.16 * max(0, -swing) + dash * 0.95 + row[right ? J.elbowR : J.elbowL]!;
  spin(p, 1, 2, elbow, 1.1, 0.04);
  spin(p, 0, 2, -row[right ? J.inR : J.inL]! * side, 0.215 * side, 0.04);
  spin(p, 1, 2, 0.06 - swing * 0.36 * (1 - min(1, abs(raised))) + raised, 1.372, 0.018);
  spin(p, 0, 1, side * row[right ? J.sideR : J.sideL]!, 0.165 * side, 1.372);
  const twist = sin(row[J.beat]!) * row[J.effort]! * 0.1 + row[J.twist]!;
  spin(p, 0, 2, -twist, 0, 0);
  spin(p, 1, 2, -row[J.lean]!, 0.95, 0);
  p[1] = p[1]! - row[J.drop]!;
  return p as [number, number, number];
}
