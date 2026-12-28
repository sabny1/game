// Time in the game's Malang. Orders keep real time; only the sky uses this.

/** Real seconds in one hour of the game: a quarter of an hour, so a day lasts six. */
export const HOUR_SECONDS = 15 * 60;
/** Everyone starts in the late afternoon, when the town looks its best. */
export const START_HOUR = 16;
/** 0 is Sunday. The first day is a Saturday, so the market on Jalan Ijen comes the next morning. */
export const START_DAY = 6;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/**
 * The town has one clock for everybody: it runs from this moment, whoever comes or goes, so two
 * players always have the same hour, sky and weather. It was midnight then, on a Saturday of the
 * game, and eight in the evening in Malang: nights fall at 19.00, 01.00, 07.00 and 13.00 there.
 */
export const TOWN_BEGAN = Date.UTC(2026, 11, 26, 13);
/** Milliseconds that this device's clock is behind the server's. */
let behind = 0;
export const setBehind = (ms: number) => void (behind = ms);
/** Hours since the town began, by the real clock. */
export const townHours = (real: number) => (real - TOWN_BEGAN) / 1000 / HOUR_SECONDS;

/** Not the town's time but one's own: during a mission, for tests, and with "?time=". */
let from = START_HOUR;
let since: number | null = null;
let own = false;
let town = false;

/** Time stands still on the opening screen. From the first step it is what it is in town. */
export function startClock(now?: number) {
  if (town) return;
  if (own || now !== undefined) since ??= now ?? performance.now();
  else town = true;
}
const passed = (now: number) => (town ? townHours(Date.now() + behind + now - performance.now()) : from + (since === null ? 0 : (now - since) / 1000 / HOUR_SECONDS));
/** Sets the hour, and the day of the week if given, for this player alone. */
export function setClock(hour: number, now = performance.now(), day = dayNow(now)) {
  if (town || since !== null) since = now;
  from = ((day - START_DAY + 7) % 7) * 24 + hour;
  own = true;
  town = false;
}
/** Back to the time that everybody has. */
export function followTown() {
  if (!own || since === null) return;
  own = false;
  town = true;
}
/** The hour of the day, from 0 up to 24. */
export const hourNow = (now = performance.now()): number => passed(now) % 24;
/** The hour of the town, even while a mission holds the night for this player alone. The server's races go by it. */
export const townHour = (): number => townHours(Date.now() + behind) % 24;
/** The day of the week, 0 for Sunday. */
export const dayNow = (now = performance.now()): number => (START_DAY + Math.floor(passed(now) / 24)) % 7;
/** Whole weeks since the first Sunday, and hours into this one. */
export const weekNow = (now = performance.now()) => {
  const hours = START_DAY * 24 + passed(now);
  return { week: Math.floor(hours / 168), hours: hours % 168 };
};
export const dayText = (day: number): string => DAYS[day]!;

/** On Sunday mornings Jalan Besar Ijen belongs to people on foot, as it does in Malang. docs/ijen-stage-2.md has the sources. */
export const MARKET_HOURS = [6, 10] as const;
export const marketDay = (day: number, hour: number) => day === 0 && hour >= MARKET_HOURS[0] && hour < MARKET_HOURS[1];

/** Reads "sun-07" or "19.30" from the address, to see another moment without waiting for it. */
export function readMoment(text: string | null): { hour: number; day?: number } | null {
  const found = /^(?:([a-z]{3})-?)?(\d{1,2})(?:[.:](\d{2}))?$/i.exec(text ?? "");
  if (!found) return null;
  const hour = Number(found[2]) + Number(found[3] ?? 0) / 60;
  const day = found[1] ? DAYS.findIndex((name) => name.toLowerCase() === found[1]!.toLowerCase()) : undefined;
  return hour < 24 && day !== -1 ? { hour, ...(day !== undefined && { day }) } : null;
}

export const clockText = (hour: number): string => {
  const minutes = Math.floor(hour * 60 + 1e-6) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}.${String(minutes % 60).padStart(2, "0")}`;
};

const LATITUDE = (-7.98 * Math.PI) / 180;
/** Late June, the clearest weeks of the year. */
const TILT = (23.4 * Math.PI) / 180;
/** Malang lies east of the middle of its time zone, so the sun is highest at half past eleven. */
export const NOON = 11.5;

/** Where the sun stands: parts east, north and up, together one long. */
export function sunAt(hour: number) {
  const turn = ((hour - NOON) / 12) * Math.PI;
  return {
    east: -Math.cos(TILT) * Math.sin(turn),
    north: Math.cos(LATITUDE) * Math.sin(TILT) - Math.sin(LATITUDE) * Math.cos(TILT) * Math.cos(turn),
    up: Math.sin(LATITUDE) * Math.sin(TILT) + Math.cos(LATITUDE) * Math.cos(TILT) * Math.cos(turn),
  };
}
