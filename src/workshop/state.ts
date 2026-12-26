// How the workshop on Jalan Kawi stands at the moment. The missions change it; Workshop.tsx draws it.
import { create } from "zustand";

export interface WorkshopState {
  /** How far each roller shutter is up, from 0 to 1. The left bay first, as seen from the street. */
  open: readonly [number, number];
  /** "before" is a workshop that lost its customers, "after" one that has them back. */
  look: "before" | "after";
  /** What it has become. Only shown "after". */
  style: "race" | "restore" | "daily" | null;
}

export const useWorkshop = create<WorkshopState>(() => ({ open: [0.42, 0], look: "before", style: null }));
export const setWorkshop = (now: Partial<WorkshopState>) => useWorkshop.setState(now);
if (import.meta.env?.DEV) Object.assign(globalThis, { setWorkshop });
