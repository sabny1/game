// Keeps the game smooth on whatever draws it. Many laptops run browsers on their weak
// built-in graphics, so the picture gives way step by step until the ride is fluid.
export interface Level {
  /** Share of the screen's pixels along each side. */
  sharp: number;
  /** Darker corners and wet reflections. */
  effects: boolean;
  /** Smoothing samples per pixel. */
  samples: number;
  /** Shadows are drawn again after this many frames. */
  shadowEvery: number;
  /** How far things are drawn, compared to the best picture. */
  reach: number;
  mirrorEvery: number;
}
export const LEVELS: readonly Level[] = [
  { sharp: 1, effects: true, samples: 4, shadowEvery: 2, reach: 1, mirrorEvery: 6 },
  { sharp: 0.85, effects: true, samples: 2, shadowEvery: 3, reach: 0.8, mirrorEvery: 8 },
  { sharp: 0.8, effects: false, samples: 2, shadowEvery: 4, reach: 0.65, mirrorEvery: 12 },
  { sharp: 0.62, effects: false, samples: 0, shadowEvery: 8, reach: 0.5, mirrorEvery: 20 },
];
const MEMORY = "mampir.level";
const remembered = () => {
  try {
    return Math.max(0, Math.min(LEVELS.length - 1, Number(localStorage.getItem(MEMORY)) || 0));
  } catch {
    return 0;
  }
};

/** Frames a second below which the picture gets simpler, and above which it may get richer. */
const SLOW = 40;
const QUICK = 57;
const WINDOW = 1.5;
/** Seconds before a level that was too much is tried again. */
const GRUDGE = 90;

export function createPace(start: number) {
  let level = start;
  let time = 0;
  let frames = 0;
  let clock = 0;
  let good = 0;
  const failed = LEVELS.map(() => -Infinity);
  return {
    get level() {
      return level;
    },
    /** Call it every frame. True when the level just changed. */
    step(delta: number): boolean {
      // A pause, such as another tab in front, says nothing about speed.
      if (delta > 0.6) return false;
      time += delta;
      clock += delta;
      frames++;
      if (time < WINDOW) return false;
      const rate = frames / time;
      time = frames = 0;
      if (rate < SLOW && level < LEVELS.length - 1) {
        failed[level] = clock;
        good = 0;
        // Far too slow: do not take the steps one by one.
        level = Math.min(LEVELS.length - 1, level + (rate < 18 ? 2 : 1));
        return true;
      }
      good = rate > QUICK ? good + 1 : 0;
      if (good < 4 || level === 0 || clock - failed[level - 1]! < GRUDGE) return false;
      good = 0;
      level--;
      return true;
    },
  };
}

export const pace = createPace(remembered());
/** What the picture may cost right now. */
export const quality: Level = { ...LEVELS[pace.level]! };
export function applyLevel() {
  Object.assign(quality, LEVELS[pace.level]!);
  try {
    localStorage.setItem(MEMORY, String(pace.level));
  } catch {
    // Private windows may refuse; then the next visit starts afresh.
  }
}
