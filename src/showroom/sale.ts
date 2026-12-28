// What is for sale in the showroom, where it stands, and which one the player looks at.
import { create } from "zustand";
import { besideRoad, type ForSale, SALE, saleOf, takeOut } from "../game/fleet.ts";
import type { Point } from "../game/roads.ts";
import { BIKES, CARS, isBike, type VehicleId } from "../game/vehicles.ts";
import { live, stopKeys, useWorld } from "../game/world.ts";
import { closePhone } from "../online/open.ts";
import { bikeStands, carStands, fromShowroom, gapTo, sameSide, SHOWROOM, showroomDoor, type Stand, toShowroom } from "./place.ts";

export interface Shown { one: ForSale; stand: Stand }
const cheapFirst = (kind: ForSale["kind"]) => SALE.filter((one) => one.kind === kind).sort((a, b) => a.price - b.price);
export const SPORTS: readonly VehicleId[] = ["kutilang", "brantas", "coupe", "volt", "kelud"];
/** The sports cars get the places that show best: outside for the dearest, then the middle of the row, seen through the door. */
function cars(): Shown[] {
  const list = cheapFirst("car");
  const best = carStands(list.length).map((stand) => ({ stand, rank: stand.z > 0 ? -1 : Math.abs(stand.x) })).sort((a, b) => a.rank - b.rank).map(({ stand }) => stand);
  const sporty = list.filter(({ id }) => SPORTS.includes(id)).reverse();
  const rest = best.slice(sporty.length).sort((a, b) => a.x - b.x);
  return list.map((one) => ({ one, stand: SPORTS.includes(one.id) ? best[sporty.indexOf(one)]! : rest.shift()! }));
}
/** Motorbikes first, each kind from cheap to dear. */
export const SHOWN: readonly Shown[] = [...cheapFirst("bike").map((one, i, { length }) => ({ one, stand: bikeStands(length)[i]! })), ...cars()];

export const useSale = create<{ id: VehicleId | null }>(() => ({ id: null }));
export function openSale(id: VehicleId) {
  if (globalThis.document?.pointerLockElement) document.exitPointerLock();
  stopKeys();
  closePhone();
  useSale.setState({ id });
}
export const closeSale = () => useSale.setState({ id: null });
/** The next one along, round the hall. */
export function turnTo(by: 1 | -1) {
  const at = SHOWN.findIndex(({ one }) => one.id === useSale.getState().id);
  if (at >= 0) useSale.setState({ id: SHOWN[(at + by + SHOWN.length) % SHOWN.length]!.one.id });
}

const REACH = 1.15;
/** What E does beside a vehicle in the hall. */
export function atSale(p: Point = live.walker): { id: string; text: string; run: () => unknown } | null {
  const here = toShowroom(p);
  if (Math.abs(here.x) > 14 || here.z > 6 || here.z < -14) return null;
  let [best, found]: [number, ForSale | null] = [REACH, null];
  for (const { one, stand } of SHOWN) {
    const gap = gapTo(stand, one.kind, here);
    if (gap < best && sameSide(here, stand)) [best, found] = [gap, one];
  }
  const one = found;
  return one && { id: `sale-${one.id}`, text: `Look at the ${one.name}`, run: () => openSale(one.id) };
}

/** Where a bought one waits: at the kerb before the door, a car and a motorbike side by side. */
export const pickUp = (kind: ForSale["kind"]) => besideRoad({ ...fromShowroom(kind === "car" ? -3.5 : 2.5, 4), heading: SHOWROOM.facing + Math.PI / 2 }, kind);
export function bringOut(id: VehicleId): boolean {
  if (useWorld.getState().mode !== "walking") return false;
  return takeOut(id, pickUp(saleOf(id).kind));
}

/** Whether the one that is out stands before the door right now. */
export function atDoor(kind: ForSale["kind"]): boolean {
  const { x, z } = kind === "bike" ? live.ride : live.car;
  const door = showroomDoor();
  return Math.hypot(x - door.x, z - door.z) < 14;
}

export interface Figures {
  /** Horsepower at its best, and km/h. */
  power: number;
  top: number;
  /** Kilometres on a full tank or battery, by distance alone. */
  range: number;
  rain: "Sure" | "Fair" | "Slippery";
  /** Seconds from standing to 60 km/h on a dry road. */
  sprint: number;
  bends: string;
}
/** Worked out from the same numbers that move it in car.ts and ride.ts. */
export function figuresOf(id: VehicleId): Figures {
  let watts: number;
  let bends: string;
  let push: (v: number) => number;
  if (isBike(id)) {
    const { mass, pull, top } = BIKES[id];
    const v = Math.min(top, pull / 0.54);
    watts = mass * (pull - 0.27 * v) * v;
    push = (at) => pull - 0.27 * at;
    const { turn } = BIKES[id];
    bends = turn >= 2.1 ? "Nimble" : turn < 1.8 ? "Wants room" : "Steady";
  } else {
    const { pull, fade, top, mass, hold = 1, grip: [front, rear], yaw } = CARS[id];
    const share = 1 / (1 + fade);
    watts = pull * (1 - share) * top * share ** (1 / fade);
    // The tyres hold back whatever they cannot put on the road.
    push = (at) => Math.min(11.4 * hold, (pull / mass) * (1 - (at / top) ** fade));
    bends = rear < front - 0.1 ? "Slides on purpose" : rear < front ? "Loose tail" : front >= 1.2 ? "Holds on tight" : yaw > 2.3 ? "Wants room" : "Steady";
  }
  let sprint = 0;
  for (let v = 0; v < 60 / 3.6; v += push(v) / 100) sprint += 0.01;
  const { top, tank, slick } = isBike(id) ? BIKES[id] : CARS[id];
  return { power: Math.round(watts / 745.7), top: Math.round(top * 3.6), range: Math.round(tank.size / tank.perKm), rain: slick <= 0.85 ? "Sure" : slick <= 1.05 ? "Fair" : "Slippery", sprint, bends };
}
