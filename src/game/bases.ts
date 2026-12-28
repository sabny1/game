// Bases where a motorbike stands for drivers of Kera Ride who have none. Borrowing costs nothing, and those who own one
// have it brought there. There is none where the game begins: a new player has their feet and a phone, and orders a ride with it.
import { bikeOut, isHere, lend, mine, saleOf, takeOut, useFleet } from "./fleet.ts";
import { forward, LANDMARKS, type Point } from "./layout.ts";
import type { Spot } from "./left.ts";
import { usePerks } from "./perks.ts";
import { curbside } from "./walk.ts";
import { live } from "./world.ts";

export interface Base {
  name: string;
  /** Where the motorbike stands, and the post with the sign. */
  bike: Spot;
  sign: Spot;
}
/** At the kerb closest to a place, with the sign on the pavement a step ahead of the motorbike. */
function atKerb(name: string, near: Point): Base {
  const { scooter, person } = curbside({ ...near, heading: 0 });
  const [dx, dz] = [person.x - scooter.x, person.z - scooter.z];
  const far = Math.hypot(dx, dz) || 1;
  const ahead = forward(scooter.heading);
  const sign = { x: person.x + (dx / far) * -0.25 + ahead.x * 1.5, z: person.z + (dz / far) * -0.25 + ahead.z * 1.5 };
  return { name, bike: scooter, sign: { ...sign, heading: Math.atan2(-dx, -dz) } };
}
export const BASES: readonly Base[] = [
  atKerb("Bundaran Tugu", LANDMARKS.tugu),
  atKerb("Stasiun", LANDMARKS.station),
  atKerb("Kayutangan church", LANDMARKS.church),
  atKerb("Alun-alun", LANDMARKS.immanuel),
  atKerb("Jalan Ijen", { x: 60, z: 900 }),
];
/** Only who signed up as a driver sees and borrows them. Anybody else walks, or orders a ride. */
export const openBases = (): readonly Base[] => (usePerks.getState().driver ? BASES : []);
/** Which one the lent motorbike came from, or -1. */
let from = -1;
export const lentFrom = () => (useFleet.getState().lentBike ? from : -1);

const REACH = 2.1;
/** What a base can do for whoever stands beside its motorbike. */
export function atBase(): { id: string; text: string; run: () => unknown } | null {
  const { walker, ride } = live;
  const i = openBases().findIndex(({ bike }) => Math.hypot(bike.x - walker.x, bike.z - walker.z) < REACH);
  if (i < 0) return null;
  const { bike } = BASES[i]!;
  const { lentBike } = useFleet.getState();
  const here = isHere(ride) && Math.hypot(ride.x - bike.x, ride.z - bike.z) < 6;
  const own = bikeOut() && !lentBike ? bikeOut()! : mine("bike").at(-1)?.id;
  if (here) return null;
  if (own) return { id: "fetch", text: `Have your ${saleOf(own).name} brought here`, run: () => takeOut(own, bike) };
  return { id: "borrow", text: "Borrow this motorbike, free", run: () => ((from = i), lend("bebek", bike)) };
}
