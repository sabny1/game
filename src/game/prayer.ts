// The five times of prayer, worked out from where the sun stands, with the angles that
// Indonesia's Ministry of Religious Affairs uses: 20 degrees below for dawn, 18 for night.
import { NOON, sunAt } from "./clock.ts";

const angle = (degrees: number) => Math.sin((degrees * Math.PI) / 180);
/** The hour between `a` and `b` at which the sun passes a height, given as a sine. */
function passes(height: number, a: number, b: number) {
  const rising = sunAt(b).up > sunAt(a).up;
  for (let i = 0; i < 40; i++) {
    const middle = (a + b) / 2;
    if (sunAt(middle).up > height === rising) b = middle;
    else a = middle;
  }
  return a;
}
const highest = Math.asin(sunAt(NOON).up);
/** In the afternoon a pole's shadow is as long as the pole, on top of its shadow at noon. */
const afternoon = Math.sin(Math.atan(1 / (1 + 1 / Math.tan(highest))));

export const PRAYERS = [
  { name: "Subuh", hour: passes(angle(-20), 0, NOON) },
  { name: "Dzuhur", hour: NOON + 3 / 60 },
  { name: "Ashar", hour: passes(afternoon, NOON, 23) },
  { name: "Maghrib", hour: passes(angle(-0.833), NOON, 23) },
  { name: "Isya", hour: passes(angle(-18), NOON, 23) },
] as const;

/** Only these two are heard in the game. */
const CALLED = PRAYERS.filter(({ name }) => name === "Subuh" || name === "Maghrib");
/** The call that is due because its time began between two moments of the clock. Jumps of the clock do not count. */
export const calledBetween = (before: number, now: number) => (now - before > 0 && now - before < 0.1 ? CALLED.find(({ hour }) => before < hour && now >= hour) : undefined);
