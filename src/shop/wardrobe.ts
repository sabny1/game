// What the player is wearing and owns, and the measurements it is drawn with. The clothes
// they bought are part of their saved game, see src/memory; the measurements never leave.
import { create } from "zustand";
import { MAX_CLOTHES, parseClothing } from "../chain/memori.ts";
import { KIND, type Kind, type Size } from "../chain/toko.ts";
import { type Body, MODEL } from "./fit.ts";

export interface Garment {
  kind: Kind;
  rgb: number;
  size: Size;
}
export const PIECES = { [KIND.Tee]: "boxy", [KIND.Shirt]: "overshirt", [KIND.Sweater]: "sweater", [KIND.Trousers]: "baggy" } as const satisfies Record<Kind, string>;

interface WardrobeState {
  body: Body;
  /** False until somebody typed in their own numbers. */
  measured: boolean;
  top: Garment | null;
  bottom: Garment | null;
  /** Bought, oldest first. */
  owned: Garment[];
  setBody(body: Body): void;
  putOn(garment: Garment): void;
  takeOff(kind: Kind): void;
  own(garments: readonly Garment[]): void;
  /** Puts on something of their own, which may be another size of what they have. */
  wear(garment: Garment): void;
  /** Sent back or cancelled. */
  disown(garments: readonly Garment[]): void;
}
export const sameGarment = (a: Garment, b: Garment) =>
  a.kind === b.kind && a.rgb === b.rgb && a.size.name === b.size.name && a.size.around === b.size.around && a.size.length === b.size.length;
/** The same piece in the game, where every size comes with it. */
export const sameLook = (a: Pick<Garment, "kind" | "rgb">, b: Pick<Garment, "kind" | "rgb">) => a.kind === b.kind && a.rgb === b.rgb;

export const useWardrobe = create<WardrobeState>((set) => ({
  body: MODEL,
  measured: false,
  top: null,
  bottom: null,
  owned: [],
  setBody: (body) => set({ body, measured: true }),
  putOn: (garment) => set(garment.kind === KIND.Trousers ? { bottom: garment } : { top: garment }),
  takeOff: (kind) => set(kind === KIND.Trousers ? { bottom: null } : { top: null }),
  own: (garments) =>
    set(({ owned }) => {
      // A shop may use size names that the saved game has no room for.
      const more = garments.filter((garment, i) => parseClothing(garment) && ![...owned, ...garments.slice(0, i)].some((other) => sameGarment(garment, other)));
      // A full wardrobe lets go of the oldest.
      return more.length ? { owned: [...owned, ...more].slice(-MAX_CLOTHES) } : {};
    }),
  wear: (garment) =>
    set(({ owned }) => ({
      owned: parseClothing(garment) ? [...owned.filter((other) => !sameLook(garment, other)), garment].slice(-MAX_CLOTHES) : owned,
      ...(garment.kind === KIND.Trousers ? { bottom: garment } : { top: garment }),
    })),
  disown: (garments) => set(({ owned }) => ({ owned: owned.filter((garment) => !garments.some((other) => sameGarment(garment, other))) })),
}));
