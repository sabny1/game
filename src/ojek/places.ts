// Where people wait for a ride and where they want to go: at the side of a street, on foot reach
// of it, never in a house, a river or the yard of somebody.
import { BOUNDS, contains, createRoute, nearestRoad, type Point, RIVERS, type Road, roadDistance, townGround, WATER } from "../game/layout.ts";
import { DELIVERY_STOPS, LANDMARK_PHOTOS, WORKSHOP_MEET_SPOT, WORKSHOP_NAME } from "../missions/quests.ts";
import { KEDAI } from "../game/cafe.ts";
import { fareFor, type Mood, type Passenger, type Stand, type Trip } from "./rules.ts";

const TO_KERB = 0.9;
/** Beside the road at this many metres along it, looking at the street. Null where nobody could stand. */
export function standOn(road: Road, along: number, side: 1 | -1): Stand | null {
  const p = road.path.at(along);
  const out = { x: -Math.cos(p.heading) * side, z: Math.sin(p.heading) * side };
  let far = road.width / 2 - 0.5;
  while (far < road.width / 2 + 5 && roadDistance(p.x + out.x * far, p.z + out.z * far) < TO_KERB) far += 0.2;
  const [x, z] = [p.x + out.x * far, p.z + out.z * far];
  const gap = roadDistance(x, z);
  if (gap < TO_KERB || gap > 2 || !isFree({ x, z })) return null;
  return { x, z, heading: Math.atan2(out.x, out.z), name: road.name };
}
function isFree({ x, z }: Point): boolean {
  if (x < BOUNDS.x0 + 30 || x > BOUNDS.x1 - 30 || z < BOUNDS.z0 + 30 || z > BOUNDS.z1 - 30) return false;
  return ![...townGround().houses, ...WATER, ...RIVERS].some((outline) => contains(outline, x, z));
}
/** The nearest place at a kerb from which a ride can start or end. */
export function standNear(at: Point, name?: string): Stand | null {
  const { road, along } = nearestRoad(at, 1);
  for (let off = 0; off <= 60; off += 6)
    for (const d of off ? [along + off, along - off] : [along]) {
      if (d < 0 || d > road.path.length) continue;
      const [a, b] = [standOn(road, d, 1), standOn(road, d, -1)];
      const best = a && b ? (Math.hypot(a.x - at.x, a.z - at.z) < Math.hypot(b.x - at.x, b.z - at.z) ? a : b) : (a ?? b);
      if (best) return { ...best, name: name ?? describe(best) };
    }
  return null;
}

const KNOWN: { name: string; x: number; z: number; near: number }[] = [
  { name: "Kedai Mampir", x: KEDAI.x, z: KEDAI.z, near: 45 },
  { name: WORKSHOP_NAME, x: WORKSHOP_MEET_SPOT.x, z: WORKSHOP_MEET_SPOT.z, near: 45 },
  // City Hall stands behind its lawn, out of reach of any kerb. The Tugu is right across.
  ...LANDMARK_PHOTOS.filter(({ id }) => id !== "cityHall").map(({ title, x, z, maxDist }) => ({ name: title, x, z, near: maxDist })),
];
/** The street, and what everybody knows nearby. */
export function describe(at: Point): string {
  const road = nearestRoad(at, 1).road.name || "a side street";
  const known = KNOWN.map((k) => ({ ...k, far: Math.hypot(k.x - at.x, k.z - at.z) })).filter((k) => k.far < k.near).sort((a, b) => a.far - b.far)[0];
  return known ? `${road}, ${known.name}` : road;
}

/** Places to go with one tap in the app. */
let known: Stand[] | undefined;
export const PLACES = () =>
  (known ??= [
    ...KNOWN,
    ...DELIVERY_STOPS.filter(({ id }) => id === "del-alun" || id === "del-buring").map(({ label, spot }) => ({ name: label, x: spot.x, z: spot.z, near: 0 })),
  ].flatMap(({ name, x, z }) => standNear({ x, z }, name) ?? []));

/** Metres along the streets, as one may ride them. */
export function rideLength(from: Point, to: Point, way = createRoute(to, 1)(from)): number {
  let [metres, here] = [0, from];
  for (const p of [...way, to]) {
    metres += Math.hypot(p.x - here.x, p.z - here.z);
    here = p;
  }
  return metres;
}

// ---- Passengers ----

/** Grown-ups only: a look from LOOKS, what they are called, and what they may wear. */
const PEOPLE: readonly (readonly [look: string, name: string, colours: readonly string[]])[] = [
  ["nadia", "Mbak Nadia", ["#1d1f24", "#2a3340"]],
  ["lina", "Mbak Lina", ["#7a6a50", "#b9b2a3"]],
  ["dewi", "Mbak Dewi", ["#8fa3b5", "#b9b2a3"]],
  ["wati", "Bu Wati", ["#c98f8f", "#8fa3a0"]],
  ["yusuf", "Mas Yusuf", ["#ffffff"]],
  ["tono", "Mas Tono", ["#ffffff"]],
  ["eko", "Mas Eko", ["#5b2b28", "#4a5138"]],
];
const MOODS: readonly Mood[] = ["hurry", "calm", "chatty"];
const pick = <T,>(list: readonly T[], random: () => number) => list[Math.floor(random() * list.length)]!;
export function somebody(random: () => number, not?: string): Passenger {
  const [look, name, colours] = pick(PEOPLE.filter(([, name]) => name !== not), random);
  return { look, name, colour: pick(colours, random), mood: pick(MOODS, random) };
}

/** At a street with a name, between `least` and `most` metres from `at`. Looked for only there: the town is far too big to guess. */
function around(at: Point, least: number, most: number, random: () => number): Stand | null {
  const turn = random() * 2 * Math.PI;
  const out = least + random() * (most - least);
  const { road, along } = nearestRoad({ x: at.x + Math.sin(turn) * out, z: at.z + Math.cos(turn) * out }, 1);
  // Not on a crossing.
  if (!road.name || road.path.length < 30 || along < 12 || along > road.path.length - 12) return null;
  const s = standOn(road, along, random() < 0.5 ? 1 : -1);
  if (!s) return null;
  const far = Math.hypot(s.x - at.x, s.z - at.z);
  return far > least && far < most ? s : null;
}
export const NEAR = [70, 420] as const;
export const FAR = [350, 1500] as const;
/** Somebody who wants to go somewhere, not far from the player. Null when nobody was found, which is rare. */
export function findTrip(me: Point, random: () => number, not?: string): Trip | null {
  let from: Stand | null = null;
  for (let i = 0; i < 160 && !from; i++) from = around(me, NEAR[0], NEAR[1], random);
  for (let i = 0; i < 120 && from; i++) {
    const to = around(from, 220, 1100, random);
    if (!to) continue;
    const metres = rideLength(from, to);
    if (metres < FAR[0] || metres > FAR[1]) continue;
    return { who: somebody(random, not), from: { ...from, name: describe(from) }, to: { ...to, name: describe(to) }, metres, fare: fareFor(metres) };
  }
  return null;
}

/** Where a driver comes from who can be here soon, or goes to afterwards. */
export function startFor(to: Stand, random: () => number): Stand | null {
  for (let i = 0; i < 160; i++) {
    // Where the streets make long detours, from a bit further away.
    const s = around(to, 95, i < 80 ? 230 : 380, random);
    if (s && rideLength(s, to) < (i < 80 ? 420 : 650)) return s;
  }
  return null;
}
