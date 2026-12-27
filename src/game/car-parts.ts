// What the workshop can do to a car. A part is bought once, with OJIR, and may be fitted and
// taken off as often as one likes. Numbers never change: the Griya contract knows parts by them.
import { create } from "zustand";
import { CARS, type CarSpec } from "./vehicles.ts";

export type Slot = "engine" | "tyres" | "brakes" | "springs" | "paint";
export interface Part {
  id: number;
  slot: Slot;
  name: string;
  /** Whole OJIR. */
  price: number;
  /** What it changes, for the player. */
  does: string;
  tune?: (spec: CarSpec) => CarSpec;
  /** Paint of the own car, and as others see it: they are lit in another way. */
  colour?: readonly [own: string, seen: string];
}
const engine = (pull: number, top: number) => (s: CarSpec): CarSpec => ({ ...s, pull: s.pull * pull, top: s.top * top, gears: s.gears.map((g) => g * top) });
const tyres = (front: number, rear: number, hold: number, slick: number) => (s: CarSpec): CarSpec => ({ ...s, grip: [s.grip[0] * front, s.grip[1] * rear], hold: (s.hold ?? 1) * hold, slick: s.slick * slick });
export const PARTS: readonly Part[] = [
  { id: 0, slot: "engine", name: "Sport", price: 40, does: "5% faster, pulls 14% harder", tune: engine(1.14, 1.05) },
  { id: 1, slot: "engine", name: "Race", price: 90, does: "11% faster, pulls 28% harder", tune: engine(1.28, 1.11) },
  { id: 2, slot: "tyres", name: "Sport", price: 25, does: "5% more grip, better in the rain", tune: tyres(1.05, 1.05, 1.05, 0.8) },
  { id: 3, slot: "tyres", name: "Race", price: 60, does: "11% more grip on a dry road", tune: tyres(1.11, 1.11, 1.11, 1) },
  { id: 4, slot: "tyres", name: "Drift", price: 25, does: "The back lets go sooner", tune: tyres(1.04, 0.92, 1, 1) },
  { id: 5, slot: "brakes", name: "Big discs", price: 20, does: "Brakes up to 25% harder", tune: (s) => ({ ...s, brakes: s.brakes * 1.25 }) },
  { id: 6, slot: "springs", name: "Low and stiff", price: 30, does: "Leans less, answers sooner", tune: (s) => ({ ...s, lean: s.lean * 0.55, stiff: s.stiff * 1.2, shift: s.shift * 0.7 }) },
  { id: 8, slot: "paint", name: "Sky blue", price: 10, does: "", colour: ["#0b4f86", "#1668a8"] },
  { id: 9, slot: "paint", name: "Tea green", price: 10, does: "", colour: ["#0c4a2c", "#14693f"] },
  { id: 10, slot: "paint", name: "Turmeric", price: 10, does: "", colour: ["#a85f04", "#cf7c0a"] },
  { id: 11, slot: "paint", name: "Pearl", price: 10, does: "", colour: ["#a9a69c", "#d2cfc4"] },
  { id: 12, slot: "paint", name: "Night", price: 10, does: "", colour: ["#08090b", "#121417"] },
];
export const SLOTS: readonly { slot: Slot; name: string; plain: string }[] = [
  { slot: "engine", name: "Engine", plain: "Standard" },
  { slot: "tyres", name: "Tyres", plain: "Standard" },
  { slot: "brakes", name: "Brakes", plain: "Standard" },
  { slot: "springs", name: "Suspension", plain: "Standard" },
  { slot: "paint", name: "Paint", plain: "As it came" },
];
export const partOf = (id: number | null | undefined) => PARTS.find((part) => part.id === id) ?? null;

/** Which part sits where. Nothing means the one it came with. */
export type Fit = Partial<Record<Slot, number>>;
interface Tuning {
  fit: Fit;
  /** One bit for each part that was bought. */
  owned: number;
}
export const useTuning = create<Tuning>(() => ({ fit: {}, owned: 0 }));

export const owns = (owned: number, id: number) => (owned & (1 << id)) !== 0;
/** Reads what was stored: only parts that exist, in their own place, and that were bought. */
export function parseTuning(text: string | null): Tuning {
  try {
    const { fit, owned } = (JSON.parse(text ?? "null") ?? {}) as { fit?: Record<string, unknown>; owned?: unknown };
    const bits = Number.isInteger(owned) ? (owned as number) >>> 0 : 0;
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
export const tuned = (spec: CarSpec, fit: Fit): CarSpec => SLOTS.reduce((s, { slot }) => partOf(fit[slot])?.tune?.(s) ?? s, spec);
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
