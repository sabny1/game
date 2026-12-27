// The weather of the town. Rain is rare: none, one or two showers in a week of the game,
// mostly between one and six in the afternoon. Some are a drizzle, some pour, a few are
// thunderstorms. Clouds come more often, and gather before any rain. The street stays wet
// for a while afterwards. Plain maths; Life.tsx keeps `air` up to date.
import { createRandom } from "./layout.ts";

export type Sky = "clear" | "cloudy" | "drizzle" | "rain" | "storm";
export interface Shower {
  /** Hours since the week began, on Sunday at midnight. */
  from: number;
  /** Hours it lasts. */
  long: number;
  /** How hard it gets, 0 to 1. A downpour unless told otherwise. */
  hard?: number;
  storm?: boolean;
}
const DAY = 24;
export const WEEK = 7 * DAY;
/** Hours, of a quarter of a real hour each, in which rain builds up and fades. */
const RAMP = 0.045;
/** How hard each kind rains. */
export const HARD = { clear: 0, cloudy: 0, drizzle: 0.3, rain: 0.8, storm: 1 } as const satisfies Record<Sky, number>;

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
    const long = 0.25 + random() * 0.2;
    const which = random();
    const kind = which < 0.35 ? "drizzle" : which < 0.78 ? "rain" : "storm";
    return { from: day * DAY + hour, long, hard: HARD[kind], storm: kind === "storm" };
  }).sort((a, b) => a.from - b.from);
}
/** Hours under a closed sky without any rain: on about two days of the week. */
export function planClouds(week: number, seed: number): Shower[] {
  const random = createRandom(seed * 577 + week * 4231 + 3);
  for (let i = 0; i < 4; i++) random();
  return [0, 1, 2, 3, 4, 5, 6].filter(() => random() < 0.3).map((day) => ({ from: day * DAY + 6 + random() * 9, long: 2 + random() * 4, hard: 0.7 + random() * 0.3 }));
}

/** Grows over `before` hours, holds, and fades over `after` hours. */
const swell = (hours: number, { from, long, hard = 1 }: Shower, before: number, after: number) => hard * Math.max(0, Math.min(1, (hours - from) / before, (from + long - hours) / after));
/** How hard it rains, from 0 to 1, `hours` after the week began. */
export const rainAt = (hours: number, showers: readonly Shower[]): number => showers.reduce((most, shower) => Math.max(most, swell(hours, shower, RAMP, RAMP * 1.8)), 0);
/** How far the sky has closed. It darkens before rain, and opens up slowly after it. */
export const cloudAt = (hours: number, showers: readonly Shower[], clouds: readonly Shower[]): number =>
  Math.max(
    0,
    ...clouds.map((spell) => swell(hours, spell, 0.6, 0.6)),
    ...showers.map(({ from, long }) => swell(hours, { from: from - 0.45, long: long + 0.95 }, 0.35, 0.4)),
  );
const stormAt = (hours: number, showers: readonly Shower[]) => rainAt(hours, showers.filter(({ storm }) => storm));

/** Seconds until a dry street is soaked, and until it is dry again. */
const SOAKS = 14;
const DRIES = 210;
/** Water on the ground follows the rain, much slower on the way down. A drizzle never makes puddles of its own. */
export const soak = (wet: number, rain: number, dt: number) => (rain > wet ? Math.min(rain, wet + (dt / SOAKS) * Math.max(0.3, rain)) : Math.max(rain, wet - dt / DRIES));

/** Degrees in the shade. Malang lies high: cool before dawn, warm but not hot after noon. */
export function heatAt(hour: number, cloud = 0, rain = 0): number {
  // Coolest at five, warmest at half past one.
  const up = hour >= 5 && hour < 13.5 ? (hour - 5) / 8.5 : 1 - ((hour - 13.5 + 24) % 24) / 15.5;
  const sun = (1 - Math.cos(up * Math.PI)) / 2;
  return 18.5 + 11 * sun - 2.5 * cloud * sun - 3 * rain;
}

export interface Air {
  sky: Sky;
  rain: number;
  cloud: number;
  storm: number;
  /** 0 still, 1 a gale. */
  wind: number;
  /** Degrees Celsius. */
  heat: number;
  /** Light of a bolt just now, 0 to 1. */
  flash: number;
}
/** The weather at this moment. Life.tsx writes it. */
export const air: Air = { sky: "clear", rain: 0, cloud: 0, storm: 0, wind: 0.15, heat: 26, flash: 0 };

export const SKIES = Object.keys(HARD) as Sky[];
const named = (rain: number, cloud: number, storm: number): Sky => (storm > 0.4 ? "storm" : rain > 0.45 ? "rain" : rain > 0.03 ? "drizzle" : cloud > 0.45 ? "cloudy" : "clear");

/** The weather `hours` into a week with these plans, or one kind of it if somebody asks for that. */
export function weatherAt(hours: number, showers: readonly Shower[], clouds: readonly Shower[], wish: Sky | null = null): Omit<Air, "flash"> {
  const rain = wish ? HARD[wish] : rainAt(hours, showers);
  const cloud = wish ? (wish === "clear" ? 0 : 1) : cloudAt(hours, showers, clouds);
  const storm = wish ? Number(wish === "storm") : stormAt(hours, showers);
  const breeze = 0.16 + 0.07 * Math.sin(hours * 5.1) + 0.05 * Math.sin(hours * 13.7);
  return { sky: named(rain, cloud, storm), rain, cloud, storm, wind: Math.min(1, breeze + 0.12 * cloud + 0.3 * rain + 0.4 * storm), heat: heatAt(hours % DAY, cloud, rain) };
}
/** From one weather to another without a jump, so that asking for a storm lets it come up. */
export function drift(from: Air, to: Omit<Air, "flash">, dt: number) {
  const step = (a: number, b: number, seconds: number) => (a < b ? Math.min(b, a + dt / seconds) : Math.max(b, a - dt / seconds));
  from.cloud = step(from.cloud, to.cloud, 14);
  from.rain = step(from.rain, to.rain, 12);
  from.storm = step(from.storm, to.storm, 12);
  from.wind += (to.wind - from.wind) * (1 - Math.exp(-dt / 5));
  from.heat += (to.heat - from.heat) * (1 - Math.exp(-dt / 20));
  from.sky = named(from.rain, from.cloud, from.storm);
}
