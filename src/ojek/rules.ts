// Kera Ride, the motorbike taxi of the game: what a ride costs, what passengers want, and what
// they think of it afterwards. Plain data and maths. Made up, like every business in this town.
import type { Point } from "../game/layout.ts";

export const NAME = "Kera Ride";

/** Somewhere at the side of a street. `heading` looks at the road. */
export interface Stand extends Point {
  heading: number;
  name: string;
}
export type Mood = "hurry" | "calm" | "chatty";
export interface Passenger {
  name: string;
  /** A name from LOOKS in crowd.ts, and the colour of what they wear. */
  look: string;
  colour: string;
  mood: Mood;
}
export interface Trip {
  who: Passenger;
  from: Stand;
  to: Stand;
  /** Along the streets. */
  metres: number;
  /** Play rupiah. */
  fare: number;
}

// ---- Money ----

/** Play rupiah to begin with, and for each kilometre. */
export const FARE = { start: 8_000, perKm: 9_000, least: 10_000 };
export const fareFor = (metres: number) => Math.max(FARE.least, Math.round((FARE.start + (metres / 1000) * FARE.perKm) / 500) * 500);

/** Seconds between two payments in OJIR. The Griya contract asks for 40, and its clock is not ours. */
export const PAUSE = 46;

// ---- Driving somebody ----

export type Phase = "offer" | "pickup" | "ride";
/** Seconds to say yes. */
export const OFFER = 16;
export interface Drive {
  trip: Trip;
  phase: Phase;
  /** Seconds left to say yes, or until they stop waiting. */
  left: number;
  /** Seconds since they got on, and how long they think it should take. */
  time: number;
  due: number;
  /** 1 is a sofa, 0 is when they get off and walk. */
  comfort: number;
  knocks: number;
  /** Seconds in which more of the same crash does not count: scraping along a wall is one knock. */
  sore: number;
}
/** Metres a second that nobody finds slow in town. */
const PACE = { hurry: 9.5, calm: 5.5, chatty: 6.5 } as const;
/** How much they mind knocks, sliding, and going fast. */
const MINDS = { hurry: { knock: 0.8, slide: 0.05, fast: 0 }, calm: { knock: 1.25, slide: 0.32, fast: 0.05 }, chatty: { knock: 1, slide: 0.12, fast: 0 } } as const;
/** Metres a second above which a calm one holds on tight. */
export const FAST = 17;

export const createDrive = (trip: Trip): Drive => ({ trip, phase: "offer", left: OFFER, time: 0, due: trip.metres / PACE[trip.who.mood] + 14, comfort: 1, knocks: 0, sore: 0 });
/** Said yes, with this far to go to where they wait. */
export const accept = (drive: Drive, away: number) => void Object.assign(drive, { phase: "pickup", left: 75 + away / 4 });
export const climbOn = (drive: Drive) => void Object.assign(drive, { phase: "ride", time: 0 });

export interface Bump {
  /** How hard it hit something in this step, 0 to 1. */
  hit: number;
  /** Radians between where the wheels point and where it goes. */
  slip: number;
  speed: number;
}
export type Fuss = "late" | "gone" | "off" | "knock";
/** One step. Says what went wrong, if anything did. */
export function stepDrive(drive: Drive, { hit, slip, speed }: Bump, dt: number): Fuss | null {
  if (drive.phase !== "ride") {
    drive.left -= dt;
    return drive.left > 0 ? null : drive.phase === "offer" ? "late" : "gone";
  }
  drive.time += dt;
  drive.sore = Math.max(0, drive.sore - dt);
  if (drive.sore > 0) hit = 0;
  const minds = MINDS[drive.trip.who.mood];
  drive.comfort -= (slip > 0.2 ? minds.slide * dt : 0) + (speed > FAST ? minds.fast * dt : 0);
  if (hit > 0) {
    drive.knocks++;
    drive.sore = 1.5;
    drive.comfort -= (0.1 + 0.35 * Math.min(1, hit)) * minds.knock;
  }
  // They forgive a little on a quiet stretch, but never all of it.
  if (!hit && slip < 0.1 && speed > 3) drive.comfort = Math.max(drive.comfort, Math.min(0.9, drive.comfort + 0.008 * dt));
  drive.comfort = Math.max(0, drive.comfort);
  return drive.comfort <= 0 ? "off" : hit > 0 ? "knock" : null;
}

export interface Receipt {
  who: string;
  to: string;
  fare: number;
  tip: number;
  /** 1 to 5. */
  stars: number;
  words: string;
}
export function rate({ comfort, time, due }: Drive): number {
  const late = Math.max(0, time / due - 1);
  return Math.max(1, Math.min(5, Math.round(5.3 - (1 - comfort) * 3.4 - late * 3)));
}
const WORDS = ["", "I will walk next time.", "That was a wild one.", "We got here. Fine.", "Good ride, thank you!", "Best ride in Malang!"];
export function finish(drive: Drive): Receipt {
  const { who, to, fare } = drive.trip;
  const stars = rate(drive);
  const tip = Math.round((fare * (stars === 5 ? 0.3 : stars === 4 ? 0.1 : 0)) / 500) * 500;
  return { who: who.name, to: to.name, fare, tip, stars, words: WORDS[stars]! };
}

// ---- What they say ----

export const WISHES: Record<Mood, string> = {
  hurry: "In a hurry",
  calm: "Gently, please",
  chatty: "Likes to talk",
};
/** By how much of the way is done. */
const TALK: Record<Mood, readonly (readonly [number, string])[]> = {
  hurry: [[0.04, "I'm late, please go!"], [0.5, "Halfway. Keep it up!"], [0.85, "Almost there, almost there!"]],
  calm: [[0.04, "No hurry at all. Just no bumps."], [0.5, "The trees are lovely from here."], [0.85, "Just drop me at the side, thank you."]],
  chatty: [[0.04, "Been driving long? You look new!"], [0.4, "You have to try the coffee on Kayutangan."], [0.8, "This town never sleeps, does it?"]],
};
export const OUCH = ["Ouch! Careful!", "Hey, I'm still here!", "Watch the road!"];
/** What is said between two moments of the way, if anything. */
export const lineAt = (mood: Mood, was: number, now: number): string | null => TALK[mood].find(([at]) => at > was && at <= now)?.[1] ?? null;

// ---- The driver's own card ----

export interface Card {
  name: string;
  plate: string;
  /** Rides ever, and all their stars together. */
  rides: number;
  stars: number;
  /** Play rupiah ever earned. */
  earned: number;
  /** Rides that were not paid in OJIR yet, and how many were on which day of the real world. */
  owed: number;
  day: number;
  paid: number;
}
/** The contract counts days as the ledger does, from midnight UTC. */
export const today = (now = Date.now()) => Math.floor(now / 86_400_000);
/** How many more can be paid today. */
export const openToday = ({ day, paid }: Card, daily: number, now = today()) => (day === now ? Math.max(0, daily - paid) : daily);
export const paidOne = (card: Card, now = today()): Card => ({ ...card, owed: Math.max(0, card.owed - 1), day: now, paid: card.day === now ? card.paid + 1 : 1 });
/** Plates of Malang begin with N. */
export const plateOf = (random: () => number) => `N ${1000 + Math.floor(random() * 9000)} ${String.fromCharCode(65 + Math.floor(random() * 26))}${String.fromCharCode(65 + Math.floor(random() * 26))}`;
export const cleanName = (name: string) => name.replace(/[^\p{L}\p{N} .'-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 20);
export const createCard = (name: string, random: () => number): Card => ({ name: cleanName(name), plate: plateOf(random), rides: 0, stars: 0, earned: 0, owed: 0, day: 0, paid: 0 });
/** Nobody saves up weeks of rides. */
const MOST_OWED = 10;
export const addRide = (card: Card, { stars, fare, tip }: Receipt): Card => ({ ...card, rides: card.rides + 1, stars: card.stars + stars, earned: card.earned + fare + tip, owed: fare > 0 ? Math.min(MOST_OWED, card.owed + 1) : card.owed });
/** The average, or null before the first ride. */
export const ratingOf = ({ rides, stars }: Card) => (rides ? stars / rides : null);
/** Reads what was stored, and ignores whatever makes no sense. */
export function readCard(text: string | null): Card | null {
  try {
    const card = JSON.parse(text ?? "null") as Partial<Card> | null;
    if (!card || typeof card.name !== "string" || !cleanName(card.name) || !/^N \d{4} [A-Z]{2}$/.test(card.plate ?? "")) return null;
    const whole = (value: unknown) => (Number.isSafeInteger(value) && (value as number) >= 0 ? (value as number) : 0);
    const rides = whole(card.rides);
    return { name: cleanName(card.name), plate: card.plate!, rides, stars: Math.max(rides, Math.min(rides * 5, whole(card.stars))), earned: whole(card.earned), owed: Math.min(MOST_OWED, whole(card.owed)), day: whole(card.day), paid: whole(card.paid) };
  } catch {
    return null;
  }
}
