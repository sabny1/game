// How the player is doing: breath, tiredness, bruises and sweat. Everything creeps up and
// down slowly, and nothing is ever locked: whoever is worn out runs a little slower. What it
// looks like is up to clips.ts and people.ts; this only does the sums.
import type { Feel } from "./feel.ts";

/** Per second, unless it says otherwise. */
export const CONDITION = {
  /** Breath: a sprint lasts this many seconds, a run that many. */
  sprint: 80, run: 260, jump: 0.012,
  /** And comes back in so many while walking, standing and sitting. */
  walking: 75, standing: 32, sitting: 16,
  /** A whole day on foot tires somebody out; sprinting does it in this many seconds. */
  day: 15_000, tiring: 1_800, resting: 900,
  /** Bruises heal by themselves, quicker on a chair. A bump lighter than `soft` leaves none. */
  heal: 300, healSitting: 110, soft: 0.35, most: 0.8,
  /** Sweat comes and goes in about so many seconds. */
  sweats: 55, dries: 100,
  meal: { tired: 0.3, hurt: 0.25, stamina: 0.5 },
} as const;

export interface Doing {
  pace: "still" | "walk" | "run" | "sprint";
  sitting: boolean;
  /** In or on a vehicle, or halfway in: that rests the legs too. */
  riding: boolean;
  jumped: boolean;
  /** Warmth of the clothes: 1 a T-shirt, more for a hoodie. */
  clothes: number;
  /** Under the open sky. */
  outside: boolean;
}
const WORK = { still: 0, walk: 0.14, run: 0.62, sprint: 1 } as const;
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/** Where sweat settles if this goes on. Resting in the heat of the day leaves a trace, a cool night none. */
export function sweatGoal(feel: Feel, { pace, riding, clothes, outside }: Doing): number {
  const warm = clamp((feel.heat - 17) / 15);
  const work = riding ? 0 : WORK[pace];
  return clamp((work * (0.45 + 0.65 * warm) + Math.max(0, warm - 0.6) * 0.35) * clothes * (1 + 0.25 * feel.tired) * (outside ? 1 - 0.7 * feel.rain : 0.9));
}

export function stepCondition(feel: Feel, doing: Doing, dt: number) {
  const { pace, sitting, riding, jumped } = doing;
  const c = CONDITION;
  const rests = sitting || riding;
  const heat = 1 + clamp((feel.heat - 27) / 8) * 0.3;
  const worn = 1 + feel.tired * 0.5;
  if (!rests && pace === "sprint") feel.stamina -= (dt / c.sprint) * heat * worn;
  else if (!rests && pace === "run") feel.stamina -= (dt / c.run) * heat * worn;
  else feel.stamina += (dt / (rests ? c.sitting : pace === "walk" ? c.walking : c.standing)) * (1 - 0.35 * feel.tired);
  if (jumped) feel.stamina -= c.jump;
  feel.stamina = clamp(feel.stamina);
  feel.tired = clamp(feel.tired + (sitting ? -dt / c.resting : dt / c.day + (riding ? 0 : (WORK[pace] ** 2 * dt) / c.tiring)));
  feel.hurt = clamp(feel.hurt - dt / (rests ? c.healSitting : c.heal));
  const goal = sweatGoal(feel, doing);
  feel.sweat += (goal - feel.sweat) * (1 - Math.exp(-dt / (goal > feel.sweat ? c.sweats : c.dries)));
}
/** A crash of this force, 0 to 1. */
export function bruise(feel: Feel, force: number) {
  const { soft, most } = CONDITION;
  if (force > soft) feel.hurt = Math.min(most, Math.max(feel.hurt, feel.hurt + (force - soft) * 0.6));
}
export function eat(feel: Feel) {
  const { tired, hurt, stamina } = CONDITION.meal;
  Object.assign(feel, { tired: clamp(feel.tired - tired), hurt: clamp(feel.hurt - hurt), stamina: clamp(feel.stamina + stamina) });
}
/** Something small: `food` is a share of a whole meal, `drink` brings breath back and cools. */
export function snack(feel: Feel, food: number, drink: number) {
  const { tired, hurt, stamina } = CONDITION.meal;
  Object.assign(feel, { tired: clamp(feel.tired - tired * (food + drink * 0.25)), hurt: clamp(feel.hurt - hurt * food), stamina: clamp(feel.stamina + stamina * food + drink * 0.6), sweat: clamp(feel.sweat - drink * 0.35) });
}
/** A whole night. */
export const sleep = (feel: Feel) => Object.assign(feel, { stamina: 1, tired: 0, hurt: 0, sweat: 0 });
/** Share of the usual top speed on foot: never less than four fifths. */
export const vigour = ({ stamina, tired, hurt }: Feel) => Math.max(0.8, 1 - 0.1 * (1 - Math.min(1, stamina / 0.3)) - 0.05 * tired - 0.08 * hurt);
