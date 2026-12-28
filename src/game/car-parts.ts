// What the workshop can do to a car or a motorbike. What boring out does, and what it costs in
// petrol and heat, follows the sources in docs/workshop-parts.md. A part is bought once, with OJIR, and may be fitted and
// taken off as often as one likes. Numbers never change: the Griya contract knows parts by them.
import { create } from "zustand";
import { type BikeId, BIKES, type BikeSpec, CARS, type CarSpec } from "./vehicles.ts";

export type Slot = "engine" | "tyres" | "brakes" | "springs" | "paint" | "bore" | "bikeBore" | "bikeTyres" | "bikeBrakes";
export interface Part {
  id: number;
  slot: Slot;
  name: string;
  /** Whole OJIR. */
  price: number;
  /** What it changes, for the player. */
  does: string;
  tune?: (spec: CarSpec) => CarSpec;
  ride?: (spec: BikeSpec) => BikeSpec;
  /** Paint of the own car, and as others see it: they are lit in another way. */
  colour?: readonly [own: string, seen: string];
}
const engine = (pull: number, top: number) => (s: CarSpec): CarSpec => ({ ...s, pull: s.pull * pull, top: s.top * top, gears: s.gears.map((g) => g * top) });
const tyres = (front: number, rear: number, hold: number, slick: number) => (s: CarSpec): CarSpec => ({ ...s, grip: [s.grip[0] * front, s.grip[1] * rear], hold: (s.hold ?? 1) * hold, slick: s.slick * slick });
/** Wider cylinders: more air and fuel in every stroke, so it pulls harder everywhere, and drinks more. */
const bore = <T extends CarSpec | BikeSpec>(pull: number, top: number, thirst: number) => (s: T): T => ({
  ...s, pull: s.pull * pull, top: s.top * top, tank: { ...s.tank, perKm: s.tank.perKm * thirst, perMinute: s.tank.perMinute * thirst }, ...("gears" in s && { gears: s.gears.map((g) => g * top) }),
});
export const PARTS: readonly Part[] = [
  { id: 0, slot: "engine", name: "Sport", price: 40, does: "5% faster, pulls 14% harder", tune: engine(1.14, 1.05) },
  { id: 1, slot: "engine", name: "Race", price: 90, does: "11% faster, pulls 28% harder", tune: engine(1.28, 1.11) },
  { id: 2, slot: "tyres", name: "Sport", price: 25, does: "5% more grip, better in the rain", tune: tyres(1.05, 1.05, 1.05, 0.8) },
  { id: 3, slot: "tyres", name: "Race", price: 60, does: "11% more grip on a dry road", tune: tyres(1.11, 1.11, 1.11, 1) },
  { id: 4, slot: "tyres", name: "Drift", price: 25, does: "The back lets go sooner", tune: tyres(1.04, 0.92, 1, 1) },
  { id: 5, slot: "brakes", name: "Big discs", price: 20, does: "Brakes up to 25% harder", tune: (s) => ({ ...s, brakes: s.brakes * 1.25 }) },
  { id: 6, slot: "springs", name: "Low and stiff", price: 30, does: "Leans less, answers sooner", tune: (s) => ({ ...s, lean: s.lean * 0.55, stiff: s.stiff * 1.2, shift: s.shift * 0.7 }) },
  { id: 31, slot: "bore", name: "Stage 1", price: 45, does: "Pistons 1 mm wider: pulls 10% harder, drinks 10% more", tune: bore(1.1, 1.02, 1.1) },
  { id: 32, slot: "bore", name: "Stage 2", price: 85, does: "3 mm wider, bigger injectors: pulls 20% harder, 4% faster, drinks 25% more", tune: bore(1.2, 1.04, 1.25) },
  { id: 33, slot: "bore", name: "Stage 3", price: 150, does: "New sleeves and a big radiator: pulls 32% harder, 7% faster, drinks 45% more", tune: bore(1.32, 1.07, 1.45) },
  { id: 34, slot: "bikeBore", name: "Stage 1", price: 20, does: "Wider piston: pulls 10% harder, 3% faster, drinks 12% more", ride: bore(1.1, 1.03, 1.12) },
  { id: 35, slot: "bikeBore", name: "Stage 2", price: 45, does: "Bigger block and an oil cooler: pulls 20% harder, 8% faster, drinks 30% more", ride: bore(1.2, 1.08, 1.3) },
  { id: 36, slot: "bikeTyres", name: "Soft", price: 15, does: "Leans in quicker, better in the rain", ride: (s) => ({ ...s, turn: s.turn * 1.08, slick: s.slick * 0.8 }) },
  { id: 37, slot: "bikeBrakes", name: "Big disc", price: 12, does: "Brakes 25% harder", ride: (s) => ({ ...s, brakes: s.brakes * 1.25 }) },
  { id: 8, slot: "paint", name: "Sky blue", price: 10, does: "", colour: ["#0b4f86", "#1668a8"] },
  { id: 9, slot: "paint", name: "Tea green", price: 10, does: "", colour: ["#0c4a2c", "#14693f"] },
  { id: 10, slot: "paint", name: "Turmeric", price: 10, does: "", colour: ["#a85f04", "#cf7c0a"] },
  { id: 11, slot: "paint", name: "Pearl", price: 10, does: "", colour: ["#a9a69c", "#d2cfc4"] },
  { id: 12, slot: "paint", name: "Night", price: 10, does: "", colour: ["#08090b", "#121417"] },
];
export const SLOTS: readonly { slot: Slot; name: string; plain: string; bike?: boolean }[] = [
  { slot: "engine", name: "Engine", plain: "Standard" },
  { slot: "bore", name: "Bore up", plain: "As built" },
  { slot: "tyres", name: "Tyres", plain: "Standard" },
  { slot: "brakes", name: "Brakes", plain: "Standard" },
  { slot: "springs", name: "Suspension", plain: "Standard" },
  { slot: "paint", name: "Paint", plain: "As it came" },
  { slot: "bikeBore", name: "Bore up", plain: "As built", bike: true },
  { slot: "bikeTyres", name: "Tyres", plain: "Standard", bike: true },
  { slot: "bikeBrakes", name: "Brakes", plain: "Standard", bike: true },
];
export const partOf = (id: number | null | undefined) => PARTS.find((part) => part.id === id) ?? null;

/** Which part sits where. Nothing means the one it came with. */
export type Fit = Partial<Record<Slot, number>>;
interface Tuning {
  fit: Fit;
  /** One bit for each part that was bought. More than 32, so no bitwise sums. */
  owned: number;
}
export const useTuning = create<Tuning>(() => ({ fit: {}, owned: 0 }));

export const owns = (owned: number, id: number) => Math.floor(owned / 2 ** id) % 2 === 1;
export const withPart = (owned: number, id: number) => (owns(owned, id) ? owned : owned + 2 ** id);
/** Reads what was stored: only parts that exist, in their own place, and that were bought. */
export function parseTuning(text: string | null): Tuning {
  try {
    const { fit, owned } = (JSON.parse(text ?? "null") ?? {}) as { fit?: Record<string, unknown>; owned?: unknown };
    const bits = Number.isSafeInteger(owned) && (owned as number) >= 0 ? (owned as number) : 0;
    const good: Fit = {};
    for (const { slot } of SLOTS) {
      const part = PARTS.find((p) => p.id === fit?.[slot] && p.slot === slot);
      if (part && owns(bits, part.id)) good[slot] = part.id;
    }
    return { fit: good, owned: bits };
  } catch {
    return { fit: {}, owned: 0 };
  }
}
/** Nobody bores out a battery. */
const fits = (part: Part | null, spec: CarSpec) => !(part?.slot === "bore" && spec.tank.kind === "battery");
export const tuned = (spec: CarSpec, fit: Fit): CarSpec => SLOTS.reduce((s, { slot }) => { const part = partOf(fit[slot]); return (fits(part, s) && part?.tune?.(s)) || s; }, spec);
export const bikeSpec = (id: BikeId): BikeSpec => SLOTS.reduce((s, { slot }) => partOf(useTuning.getState().fit[slot])?.ride?.(s) ?? s, BIKES[id]);
/** The player's car with everything that is fitted. */
export const carSpec = (id: CarSpec["id"]) => tuned(CARS[id], useTuning.getState().fit);

let slot: string | null = null;
/** Each account has a car of its own. Guests drive the standard one. */
export function openGarage(next: string | null) {
  if (next === slot) return;
  slot = next;
  let text: string | null = null;
  try {
    text = slot && localStorage.getItem(slot);
  } catch {
    // Private windows may refuse.
  }
  useTuning.setState(parseTuning(text));
}
export function changeTuning(next: Partial<Tuning>) {
  useTuning.setState(next);
  if (!slot) return;
  try {
    localStorage.setItem(slot, JSON.stringify(useTuning.getState()));
  } catch {
    // It still holds for this visit.
  }
}
/** Fits a part, or with null the one the car came with. */
export function fitPart(where: Slot, id: number | null) {
  const { [where]: _, ...rest } = useTuning.getState().fit;
  changeTuning({ fit: id === null ? rest : { ...rest, [where]: id } });
}
