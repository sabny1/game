// What is left in the tanks and batteries, and the play money that pays for more. Nobody is
// ever stranded: an empty vehicle still crawls to the next station. Kept in the browser.
import { BIKES, CARS, type Tank, type VehicleId } from "./vehicles.ts";

export type Owned = VehicleId;
const ALL = { ...CARS, ...BIKES };
const TANKS = Object.fromEntries(Object.values(ALL).map(({ id, tank }) => [id, tank])) as Record<Owned, Tank>;
/** Metres per second with nothing left. */
export const CRAWL = 5;
/** Below this share the meter warns. */
export const LOW = 0.15;
/** Play rupiah for a litre or a kilowatt hour. */
export const PRICE: Record<Tank["kind"], number> = { petrol: 10_000, battery: 2_500 };
/** Pocket money, topped up each morning of the game. */
export const POCKET = 500_000;
/** Nobody carries more: what a taxi driver earns stays theirs. */
export const PURSE = 10_000_000;

export interface Stock {
  /** Share of each tank, 0 to 1. */
  left: Record<Owned, number>;
  cash: number;
}
export const createStock = (): Stock => ({ left: Object.fromEntries(Object.keys(ALL).map((id) => [id, 0.8])) as Record<Owned, number>, cash: POCKET });

const MEMORY = "mampir.garage";
/** Reads what was stored, and ignores whatever makes no sense. */
export function readStock(text: string | null): Stock {
  const stock = createStock();
  try {
    const stored = JSON.parse(text ?? "null") as { left?: Record<string, unknown>; cash?: unknown } | null;
    for (const id of Object.keys(stock.left) as Owned[]) {
      const value = stored?.left?.[id];
      if (typeof value === "number" && value >= 0 && value <= 1) stock.left[id] = value;
    }
    if (typeof stored?.cash === "number" && stored.cash >= 0 && stored.cash <= PURSE) stock.cash = stored.cash;
  } catch {
    // Damaged: start with a fresh tank.
  }
  return stock;
}
const remembered = () => {
  try {
    return readStock(localStorage.getItem(MEMORY));
  } catch {
    return createStock();
  }
};
export const stock = remembered();
export function keepStock() {
  try {
    localStorage.setItem(MEMORY, JSON.stringify(stock));
  } catch {
    // Private windows may refuse; it still holds for this visit.
  }
}

export function earn(amount: number) {
  stock.cash = Math.min(PURSE, stock.cash + amount);
  keepStock();
}
/** False when there is not enough. */
export function spend(amount: number): boolean {
  if (stock.cash < amount) return false;
  stock.cash -= amount;
  keepStock();
  return true;
}

/** Uses up what these metres and seconds take. `least` is what never goes, such as during a mission; `tank` is thirstier once the engine was bored out. */
export function burn(from: Stock, id: Owned, metres: number, seconds: number, least = 0, tank: Tank = TANKS[id]) {
  const { size, perKm, perMinute } = tank;
  const used = ((metres / 1000) * perKm + (seconds / 60) * perMinute) / size;
  from.left[id] = Math.max(Math.min(from.left[id], least), from.left[id] - used);
}
/** Fills for this long. Free at home. Returns what was paid; nothing once it is full or the money is gone. */
export function fill(into: Stock, id: Owned, seconds: number, free = false): number {
  const { size, fill: rate, kind } = TANKS[id];
  const wanted = Math.min(rate * seconds, size * (1 - into.left[id]));
  const units = free ? wanted : Math.min(wanted, into.cash / PRICE[kind]);
  const paid = free ? 0 : units * PRICE[kind];
  into.left[id] = Math.min(1, into.left[id] + units / size);
  into.cash = Math.max(0, into.cash - paid);
  return units > 0 ? Math.max(paid, 1e-9) : 0;
}
/** Kilometres until it is empty, at a steady pace. */
export const range = (from: Stock, id: Owned) => (from.left[id] * TANKS[id].size) / TANKS[id].perKm;
export const tankOf = (id: Owned) => TANKS[id];
export const rupiah = (value: number) => `Rp ${Math.round(value / 100) * 100}`.replace(/\B(?=(\d{3})+$)/g, ".");
