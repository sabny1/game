// The places a player's memory keeps, one bit each. Saved games know them by their position
// in this list: add new ones at the end, and never move or remove any.
import { toDistro } from "../game/distro.ts";
import { KEDAI } from "../game/cafe.ts";
import { HOME } from "../game/home.ts";
import { inKampung } from "../game/kampung.ts";
import { onIjen } from "../game/gardens.ts";
import { onKayutangan } from "../game/kayutangan.ts";
import { LANDMARKS, type LandmarkName, type Point } from "../game/layout.ts";

interface Place {
  name: string;
  /** Whether somebody standing there has been to it. */
  here(at: Point): boolean;
}
const near = (spot: Point, metres: number) => (at: Point) => Math.hypot(at.x - spot.x, at.z - spot.z) < metres;
/** On its grounds, or right in front. */
const landmark = (name: string, key: LandmarkName): Place => {
  const { x, z, width, depth } = LANDMARKS[key];
  return { name, here: near({ x, z }, Math.hypot(width, depth) / 2 + 14) };
};

export const PLACES: readonly Place[] = [
  landmark("Tugu Monument", "tugu"),
  landmark("City Hall", "cityHall"),
  landmark("Malang Station", "station"),
  landmark("Grand Mosque", "grandMosque"),
  landmark("Kayutangan Church", "church"),
  landmark("Immanuel Church", "immanuel"),
  { name: "Kayutangan", here: (at) => onKayutangan(at, 7) },
  { name: "Jalan Ijen", here: (at) => onIjen(at, 9) },
  { name: "Kampung Kajoetangan", here: ({ x, z }) => inKampung(x, z) },
  { name: "Coffee shop", here: near(KEDAI, 14) },
  { name: "Clothes shop", here: (at) => ((spot) => Math.abs(spot.x) < 5 && spot.z > -13 && spot.z < 3)(toDistro(at)) },
  { name: "Your house", here: near(HOME, 24) },
];

/** `places` with everything added that is at this spot. */
export const placesAt = (at: Point, places: number) => PLACES.reduce((seen, { here }, bit) => (seen & (1 << bit) ? seen : here(at) ? seen | (1 << bit) : seen), places);
export const countBits = (bits: number) => {
  let count = 0;
  for (let left = bits >>> 0; left; left >>>= 1) count += left & 1;
  return count;
};
