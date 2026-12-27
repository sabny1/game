// What the shop in the city sells, and what a new seller may start with.
import { KIND, type Kind, type Product, type Size } from "../chain/toko.ts";
import { INK } from "./prints.ts";

const NAMES = ["S", "M", "L", "XL", "XXL"];
/** Chest or waist, and length, in centimetres. */
const chart = (rows: readonly (readonly [around: number, length: number])[]): Size[] => rows.map(([around, length], i) => ({ name: NAMES[i]!, around, length }));
/** Size charts to start from, by what it is. */
export const CHARTS: Record<Kind, Size[]> = {
  [KIND.Tee]: chart([[104, 68], [110, 70], [116, 72], [122, 74], [128, 76]]),
  [KIND.Shirt]: chart([[108, 70], [114, 72], [120, 74], [126, 76], [132, 78]]),
  [KIND.Sweater]: chart([[108, 66], [114, 68], [120, 70], [126, 72], [132, 74]]),
  [KIND.Trousers]: chart([[74, 98], [80, 100], [86, 102], [92, 104], [100, 106]]),
};
const product = (name: string, kind: Kind, price: bigint, colours: Record<string, number>, each: number): Product => ({
  name,
  kind,
  price,
  colours: Object.entries(colours).map(([label, rgb]) => ({ name: label, rgb })),
  sizes: CHARTS[kind],
  stock: Object.keys(colours).flatMap(() => [each - 4, each, each + 2, each, each - 5]),
});
export const SAMPLE_RACKS: Product[] = [
  product("Masuk Gang Tee", KIND.Tee, 90_000_000n, { Soot: 0x2a2b2f, Bone: 0xe2dac6, Moss: 0x58623f, Brick: 0x93452f }, 12),
  product("Kotak Overshirt", KIND.Shirt, 140_000_000n, { Rust: 0xa8552f, Forest: 0x46644a, Navy: 0x3b4d72 }, 8),
  product("Kabut Hoodie", KIND.Sweater, 160_000_000n, { Fog: 0x9a9da1, Soot: 0x303136, Cream: 0xdccfb2, Plum: 0x5f3446 }, 9),
  product("Gombrong Trousers", KIND.Trousers, 120_000_000n, { Khaki: 0xa68f68, Black: 0x26262a, Denim: 0x4b6183 }, 10),
];
/** The shop in the city, with the owner's own prints on the stand in the middle. */
export const SHOP_NAME = "Baselo";
export const SHOP_RACKS: Product[] = [
  ...SAMPLE_RACKS,
  product("Favourite Thing Tee", KIND.Tee, 110_000_000n, INK.smoking, 12),
  product("Morning News Tee", KIND.Tee, 110_000_000n, INK.news, 12),
  product("Handstand Dream Tee", KIND.Tee, 120_000_000n, INK.dream, 14),
];
