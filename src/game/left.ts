// Where the player, the car and the motorbike were when the page went away. Whoever comes back with
// the same account in the same browser finds them there. Kept here and not on the chain, where
// everybody could read where somebody was. An account's first visit begins on the yard of the coffee shop.
import type { Point } from "./layout.ts";

export type Spot = Point & { heading: number };
export interface Left {
  walker: Spot;
  car: Spot;
  ride: Spot;
}
const slotOf = (address: string) => `mampir.left.${address}`;
/** Metres from the middle of the map that can still be in town. */
const TOWN = 6000;

const spotOf = (value: unknown): Spot | null => {
  const { x, z, heading } = (value ?? {}) as Record<string, unknown>;
  return [x, z, heading].every((n) => typeof n === "number" && Number.isFinite(n)) && Math.hypot(x as number, z as number) < TOWN ? { x: x as number, z: z as number, heading: heading as number } : null;
};
/** Reads what was stored, and gives nothing unless all of it makes sense. */
export function readLeft(text: string | null): Left | null {
  try {
    const stored = JSON.parse(text ?? "null") as Partial<Record<keyof Left, unknown>> | null;
    const [walker, car, ride] = [spotOf(stored?.walker), spotOf(stored?.car), spotOf(stored?.ride)];
    return walker && car && ride ? { walker, car, ride } : null;
  } catch {
    return null;
  }
}
export function keepLeft(address: string, { walker, car, ride }: Left) {
  const plain = ({ x, z, heading }: Spot) => ({ x, z, heading });
  try {
    localStorage.setItem(slotOf(address), JSON.stringify({ walker: plain(walker), car: plain(car), ride: plain(ride) }));
  } catch {
    // Not allowed to remember: the next start is on the yard.
  }
}
export function takeLeft(address: string): Left | null {
  try {
    return readLeft(localStorage.getItem(slotOf(address)));
  } catch {
    return null;
  }
}
