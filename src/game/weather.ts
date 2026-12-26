// When it rains. It is rare: none, one or two showers in a week of the game, mostly
// between one and six in the afternoon. The street stays wet for a while afterwards.
import { createRandom } from "./layout.ts";

export interface Shower {
  /** Hours since the week began, on Sunday at midnight. */
  from: number;
  /** Hours it lasts. */
  long: number;
}
const DAY = 24;
export const WEEK = 7 * DAY;
/** Hours, of a quarter of a real hour each, in which rain builds up and fades. */
const RAMP = 0.045;

/** The showers of one week. The same week and seed always give the same rain. */
export function planShowers(week: number, seed: number): Shower[] {
  const random = createRandom(seed * 131 + week * 7919 + 1);
  for (let i = 0; i < 4; i++) random();
  const roll = random();
  const count = roll < 0.3 ? 0 : roll < 0.75 ? 1 : 2;
  const days = [0, 1, 2, 3, 4, 5, 6];
  return Array.from({ length: count }, () => {
    const [day] = days.splice(Math.floor(random() * days.length), 1) as [number];
    // One in seven comes in the evening, when lamps shine in the wet asphalt.
    const hour = random() < 0.15 ? 19 + random() * 2.5 : 13 + random() * 4.6;
    return { from: day * DAY + hour, long: 0.25 + random() * 0.2 };
  }).sort((a, b) => a.from - b.from);
}

/** How hard it rains, from 0 to 1, `hours` after the week began. */
export function rainAt(hours: number, showers: readonly Shower[]): number {
  let most = 0;
  for (const { from, long } of showers) most = Math.max(most, Math.min(1, (hours - from) / RAMP, (from + long - hours) / (RAMP * 1.8)));
  return Math.max(0, most);
}

/** Seconds until a dry street is soaked, and until it is dry again. */
const SOAKS = 14;
const DRIES = 210;
/** Water on the ground follows the rain, much slower on the way down. */
export const soak = (wet: number, rain: number, dt: number) => (rain > wet ? Math.min(rain, wet + (dt / SOAKS) * Math.max(0.3, rain)) : Math.max(rain, wet - dt / DRIES));
