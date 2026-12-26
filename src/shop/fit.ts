// Which size to take. Everything here is in centimetres, stays in this browser and is
// forgotten when the tab closes.
import { KIND, type Kind, type Product, type Size } from "../chain/toko.ts";

export interface Body {
  height: number;
  /** Kilograms. */
  weight: number;
  chest: number;
  waist: number;
}
/** What a person can sensibly enter. */
export const RANGES: Record<keyof Body, readonly [least: number, most: number]> = {
  height: [140, 210],
  weight: [35, 160],
  chest: [70, 150],
  waist: [55, 150],
};
/** The build of the character as it was modelled. */
export const MODEL: Body = { height: 172, weight: 62, chest: 92, waist: 76 };

export const isBody = (body: Body) =>
  (Object.entries(RANGES) as [keyof Body, readonly [number, number]][]).every(([key, [least, most]]) => body[key] >= least && body[key] <= most);

/** A rough guess for people without a tape at hand. Nothing beats measuring. */
export function guessBody(height: number, weight: number): Body {
  const bmi = weight / (height / 100) ** 2;
  const keep = (key: "chest" | "waist", value: number) => Math.round(Math.max(RANGES[key][0], Math.min(RANGES[key][1], value)));
  return { height, weight, chest: keep("chest", bmi * 1.9 + height * 0.3), waist: keep("waist", bmi * 3 + height * 0.07) };
}

/** Room between chest and cloth that these cuts are meant to have, all the way around. */
const ROOM: Record<Exclude<Kind, 3>, number> = { [KIND.Tee]: 22, [KIND.Shirt]: 20, [KIND.Sweater]: 24 };
/** Less than this and it does not close, or pulls across the back. */
const LEAST = 8;

export const room = (kind: Kind, size: Size, body: Body) => size.around - (kind === KIND.Trousers ? body.waist : body.chest);

/** The size that comes closest to the cut's own idea of roomy, or -1 when none fits. */
export function bestSize({ kind, sizes }: Pick<Product, "kind" | "sizes">, body: Body): number {
  let best = -1;
  let least = Infinity;
  sizes.forEach((size, i) => {
    const free = room(kind, size, body);
    // Trousers have a drawstring, so a centimetre less still goes.
    const off = kind === KIND.Trousers ? (free < -1 ? Infinity : free) : free < LEAST ? Infinity : Math.abs(free - ROOM[kind]);
    if (off < least) [best, least] = [i, off];
  });
  return best;
}

/** How one size would sit, in a few words. */
export function sits(kind: Kind, size: Size, body: Body): string {
  const free = room(kind, size, body);
  if (kind === KIND.Trousers) return free < -1 ? "too tight at the waist" : free <= 5 ? "sits at the waist" : free <= 12 ? "loose, needs the drawstring" : "too wide at the waist";
  return free < LEAST ? "too tight" : free < 14 ? "close to the body" : free < 26 ? "roomy, as it is cut" : free < 36 ? "very roomy" : "swims on you";
}

/** The build of the player: as tall as they say, and a little broader or narrower. */
export const buildOf = ({ height, chest }: Body) => {
  const tall = height / MODEL.height;
  return { tall, broad: tall * Math.min(1.4, Math.max(0.85, chest / MODEL.chest)) ** 0.45 };
};
