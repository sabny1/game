// Which vehicles are the player's own. Nobody starts with one: a motorbike can be borrowed at any
// base, and the showroom sells the rest for OJIR. What was bought stands in the Griya contract,
// under the numbers here; this file only remembers which of them is out on the street.
import { create } from "zustand";
import { carBay, freeBay } from "./cafe.ts";
import { createCar } from "./car.ts";
import { bikeSpec, carSpec, owns, useTuning } from "./car-parts.ts";
import type { Point } from "./layout.ts";
import type { Spot } from "./left.ts";
import { isDeveloper, usePerks } from "./perks.ts";
import { BIKES, type BikeId, type CarId, CARS, isBike, type VehicleId } from "./vehicles.ts";
import { curbside } from "./walk.ts";
import { live, useWorld, whereabouts } from "./world.ts";

export interface ForSale {
  id: VehicleId;
  kind: "bike" | "car";
  /** Its number in the Griya contract, for good. Parts have those below 13 and from 31 to 39. */
  part: number;
  name: string;
  /** Whole OJIR. */
  price: number;
  /** Shape in public/models/vehicles.glb. */
  model: string;
  coat: string;
  /** One line for the showroom. */
  does: string;
}
const sale = (id: VehicleId, part: number, price: number, coat: string, does: string): ForSale =>
  ({ id, kind: isBike(id) ? "bike" : "car", part, name: (isBike(id) ? BIKES[id] : CARS[id]).name, price, model: id === "twin" ? "roadster" : id === "volt" ? "coupe" : id, coat, does });
export const SALE: readonly ForSale[] = [
  sale("bebek", 13, 40, "#7a0d10", "Old, loud and never dies"),
  sale("matic", 14, 50, "#0a2f8f", "Twist and go, like half the city"),
  sale("retro", 15, 70, "#5f9aa3", "Round, steel and in no hurry"),
  sale("maxi", 16, 90, "#24303c", "A wide seat and a screen against the rain"),
  sale("trail", 17, 110, "#1d6a35", "Deep treads: sure-footed when it pours"),
  sale("cafe", 18, 130, "#1d3a2c", "Low bars and a stitched seat"),
  sale("naked", 19, 150, "#3f454c", "Quick out of every corner"),
  sale("bobber", 20, 170, "#4a0f10", "Fat tyres, one seat, no nonsense"),
  sale("sport", 21, 240, "#12349a", "The fastest thing on two wheels here"),
  sale("chopper", 22, 270, "#101114", "Long, low and hard to turn"),
  sale("twin", 23, 200, "#050506", "Black, broad, and built in Malang"),
  sale("hatch", 24, 170, "#b57712", "Small enough for every alley"),
  sale("mpv", 25, 200, "#8c9095", "Room for the whole family"),
  sale("jeep", 26, 230, "#39412c", "Slow, square, fine in the rain"),
  sale("sedan", 27, 270, "#1f2c40", "Quiet, and quicker than it looks"),
  sale("suv", 28, 310, "#d8d6d0", "Heavy, strong and high up"),
  sale("coupe", 29, 380, "#8d1016", "Light, nervous at the back, made to slide"),
  sale("kutilang", 40, 330, "#c99a12", "Tiny and light: takes bends flat out"),
  sale("brantas", 41, 360, "#dfe3e6", "Tail out, on purpose: the drifter"),
  sale("kelud", 42, 550, "#b3130c", "Engine behind you: the fastest in town"),
  sale("volt", 30, 420, "#0d3550", "Electric: all of its strength at once"),
];
export const saleOf = (id: VehicleId) => SALE.find((one) => one.id === id)!;
export const byPart = (part: number | null) => SALE.find((one) => one.part === part) ?? null;

interface Fleet {
  /** The own ones that are out, if any. */
  bike: BikeId | null;
  car: CarId | null;
  /** Lent by a base or by somebody in a mission. Goes before the own one. */
  lentBike: BikeId | null;
  lentCar: CarId | null;
}
const NONE: Fleet = { bike: null, car: null, lentBike: null, lentCar: null };
export const useFleet = create<Fleet>(() => NONE);

/** Is it the player's own? */
export const has = (id: VehicleId) => isDeveloper() || owns(useTuning.getState().owned, saleOf(id).part);
export const mine = (kind: "bike" | "car") => SALE.filter((one) => one.kind === kind && has(one.id));
export const nameOut = (kind: "bike" | "car") => { const id = kind === "bike" ? bikeOut() : carOut(); return id && saleOf(id).name; };
/** What stands or drives somewhere in town right now. */
export const bikeOut = () => useFleet.getState().lentBike ?? useFleet.getState().bike;
export const carOut = () => useFleet.getState().lentCar ?? useFleet.getState().car;

// ---- Remembered for each account in this browser ----

let slot: string | null = null;
export function parseFleet(text: string | null): Pick<Fleet, "bike" | "car" | "lentBike"> | null {
  try {
    const data = JSON.parse(text ?? "null") as Record<string, unknown> | null;
    if (!data || typeof data !== "object") return null;
    const bike = (v: unknown) => (typeof v === "string" && v in BIKES ? (v as BikeId) : null);
    return { bike: bike(data["bike"]), car: typeof data["car"] === "string" && data["car"] in CARS ? (data["car"] as CarId) : null, lentBike: bike(data["lentBike"]) };
  } catch {
    return null;
  }
}
function keep() {
  if (!slot) return;
  const { bike, car, lentBike } = useFleet.getState();
  try {
    localStorage.setItem(slot, JSON.stringify({ bike, car, lentBike }));
  } catch {
    // It still holds for this visit.
  }
}
/** Another account, or none. Whoever owns nothing has nothing out: a new player is on foot. */
export function openFleet(address: string | null) {
  slot = address && `mampir.fleet.${address}`;
  let kept: ReturnType<typeof parseFleet> = null;
  try {
    kept = slot ? parseFleet(localStorage.getItem(slot)) : null;
  } catch {
    // Private windows may refuse.
  }
  // What was lent went back when they left. Until the chain has answered, what was bought before counts: see `recount`.
  useFleet.setState({ ...NONE, bike: kept?.bike && has(kept.bike) ? kept.bike : null, car: kept?.car && has(kept.car) ? kept.car : null });
  keep();
  settle();
}

// ---- Where they are ----

/** A vehicle that nobody has is far outside the town. */
export const NOWHERE: Readonly<Spot> = { x: 4000, z: 4000, heading: 0 };
export const isHere = ({ x }: Point) => x < 3900;

/** Where the own ones wait until somebody has driven them somewhere: on the yard of the coffee shop, or in the garage. */
const nest: { bike: () => Spot; car: () => Spot } = { bike: freeBay, car: carBay };
export const nestAt = (bike: () => Spot, car: () => Spot) => void Object.assign(nest, { bike, car });
/** Sets both vehicles up as they should be: right model, and out of town when there is none. */
export function settle() {
  const { ride, car } = live;
  const [bike, wheels] = [bikeOut(), carOut()];
  if (!bike) Object.assign(ride, NOWHERE, { speed: 0, steer: 0 });
  else {
    ride.spec = useFleet.getState().lentBike ? BIKES[bike] : bikeSpec(bike);
    if (!isHere(ride)) Object.assign(ride, nest.bike(), { speed: 0, steer: 0 });
  }
  if (!wheels) Object.assign(car, createCar({ ...NOWHERE, spec: car.spec }));
  else if (car.spec.id !== wheels || !isHere(car)) Object.assign(car, createCar({ ...(isHere(car) ? car : nest.car()), spec: carSpec(wheels) }));
}
const busy = (kind: "bike" | "car") => useWorld.getState().mode === (kind === "bike" ? "riding" : "driving") || live.board?.into === (kind === "bike" ? "ride" : "car");

/** At the edge of the road closest to `near`. A car stands a little further from the kerb. */
export function besideRoad(near: Spot, kind: "bike" | "car"): Spot {
  const { scooter, person } = curbside(near);
  if (kind === "bike") return scooter;
  const [dx, dz] = [scooter.x - person.x, scooter.z - person.z];
  const far = Math.hypot(dx, dz) || 1;
  return { x: scooter.x + (dx / far) * 0.7, z: scooter.z + (dz / far) * 0.7, heading: scooter.heading };
}
/** One of the player's own comes out: at `at`, or at the kerb closest to them. False while they sit in one of that kind, or do not own it. */
export function takeOut(id: VehicleId, at?: Spot): boolean {
  const kind = isBike(id) ? "bike" : "car";
  if (!has(id) || busy(kind) || live.duty) return false;
  const spot = at ?? besideRoad(whereabouts(), kind);
  if (isBike(id)) {
    useFleet.setState({ bike: id, lentBike: null });
    Object.assign(live.ride, spot, { spec: bikeSpec(id), speed: 0, steer: 0 });
  } else {
    useFleet.setState({ car: id, lentCar: null });
    Object.assign(live.car, createCar({ ...spot, spec: carSpec(id) }));
  }
  keep();
  return true;
}

/** Where the own one stood before something was lent, to go back to. */
const before: { bike: Spot | null; car: Spot | null } = { bike: null, car: null };
/** Lends a vehicle, for a mission or from a base. The own one waits where it is meanwhile. */
export function lend(id: VehicleId, at?: Spot): boolean {
  const kind = isBike(id) ? "bike" : "car";
  if (busy(kind)) return false;
  const fleet = useFleet.getState();
  const own = kind === "bike" ? live.ride : live.car;
  if (!(kind === "bike" ? fleet.lentBike : fleet.lentCar)) before[kind] = isHere(own) ? { x: own.x, z: own.z, heading: own.heading } : null;
  const spot = at ?? besideRoad(whereabouts(), kind);
  if (isBike(id)) {
    useFleet.setState({ lentBike: id });
    Object.assign(live.ride, spot, { spec: BIKES[id], speed: 0, steer: 0 });
  } else {
    useFleet.setState({ lentCar: id });
    Object.assign(live.car, createCar({ ...spot, spec: CARS[id] }));
  }
  keep();
  return true;
}
/** Takes back what was lent. Whoever still sits in it has to get out first. */
export function giveBack(kind: "bike" | "car"): boolean {
  if (busy(kind)) return false;
  useFleet.setState(kind === "bike" ? { lentBike: null } : { lentCar: null });
  const spot = before[kind] ?? NOWHERE;
  before[kind] = null;
  if (kind === "bike") Object.assign(live.ride, spot, { speed: 0, steer: 0 });
  else Object.assign(live.car, createCar({ ...spot, spec: live.car.spec }));
  settle();
  keep();
  return true;
}

/** The chain has said what is theirs: whatever is not goes, and the first one they have comes out. */
export function recount(sure: boolean) {
  const { bike, car } = useFleet.getState();
  const next: Partial<Fleet> = {};
  if (sure && bike && !has(bike)) next.bike = null;
  if (sure && car && !has(car)) next.car = null;
  const best = (kind: "bike" | "car") => (isDeveloper() ? (kind === "bike" ? "twin" : "coupe") : (mine(kind).at(-1)?.id ?? null));
  if (!bike && next.bike === undefined && !busy("bike")) next.bike = best("bike") as BikeId | null;
  if (!car && next.car === undefined && !busy("car")) next.car = best("car") as CarId | null;
  if ((next.bike === undefined || next.bike === bike) && (next.car === undefined || next.car === car)) return;
  useFleet.setState(next);
  keep();
  if (!live.duty) settle();
}
usePerks.subscribe((now, then) => now.developer !== then.developer && recount(false));
