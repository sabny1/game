// What whoever works on the game gets, to be able to try everything out: breath and health that
// never run out, free fuel and food, and the other car wherever they are. Who that is stands in
// the Griya contract, not here; src/online/purse.ts asks it. Houses are free there as well.
import { create } from "zustand";
import type { Feel } from "./feel.ts";

export const usePerks = create<{ developer: boolean; /** Signed up with Kera Ride. */ driver: boolean }>(() => ({ developer: false, driver: false }));
export const isDeveloper = () => usePerks.getState().developer;
export const neverTired = (feel: Feel) => Object.assign(feel, { stamina: 1, tired: 0, hurt: 0 });
