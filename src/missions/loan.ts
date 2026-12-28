// Nobody needs a vehicle of their own for a story. Whoever comes without one is lent one by the
// people of the mission, and it goes back once the mission is over and the player has got off.
import { besideRoad, carOut, giveBack, isHere, lend, useFleet } from "../game/fleet.ts";
import type { Point } from "../game/layout.ts";
import { isBike, type VehicleId } from "../game/vehicles.ts";
import { live, useWorld, whereabouts } from "../game/world.ts";

/** Near enough to walk back to it. */
const NEAR = 60;
const near = (at: Point) => {
  const me = whereabouts();
  return isHere(at) && Math.hypot(at.x - me.x, at.z - me.z) < NEAR;
};
export const hasBike = () => useWorld.getState().mode === "riding" || near(live.ride);
export const hasCar = () => useWorld.getState().mode === "driving" || near(live.car);

type Loan = { kind: "bike" | "car"; id: VehicleId; from: string; since: number };
let loans: Loan[] = [];
/** Puts it at the kerb by `at`, or right there if `exact`. */
export function borrow(id: VehicleId, from: string, at: Point & { heading?: number }, exact = false): boolean {
  const kind = isBike(id) ? "bike" : "car";
  const spot = { x: at.x, z: at.z, heading: at.heading ?? 0 };
  if (!lend(id, exact ? spot : besideRoad(spot, kind))) return false;
  loans = [...loans.filter((loan) => loan.kind !== kind), { kind, id, from, since: performance.now() }];
  return true;
}
/** Who lent what the player has now, for the words on screen. */
export const lentBy = (kind: "bike" | "car") => loans.find((loan) => loan.kind === kind)?.from ?? null;

/** Cars that can win a race. Anything else is a hard night. */
const FAST = new Set<VehicleId>(["coupe", "volt", "kutilang", "brantas", "kelud"]);
export const fitToRace = () => FAST.has(carOut()!);

/** Takes back what is not needed any more. `needed` while the mission still runs. Says who came for it. */
export function stepLoans(needed: boolean): Loan | null {
  if (!loans.length) return null;
  const now = performance.now();
  const { lentBike, lentCar } = useFleet.getState();
  for (const loan of loans) {
    // Swapped for something else meanwhile, at a base or in the showroom.
    if ((loan.kind === "bike" ? lentBike : lentCar) !== loan.id) {
      loans = loans.filter((other) => other !== loan);
      return null;
    }
    if (needed) loan.since = now;
    const { mode, filming, travelling, mapOpen } = useWorld.getState();
    // A moment on foot first: whoever got off to look around may want it back.
    if (mode !== "walking" || live.board || filming || travelling || mapOpen) loan.since = Math.max(loan.since, now - 1500);
    if (now - loan.since < 6000 || !giveBack(loan.kind)) continue;
    loans = loans.filter((other) => other !== loan);
    return loan;
  }
  return null;
}
