// The printed T-shirts: which colour of which tee carries which picture. A garment is only its
// kind and its colour, on the chain and in the saved game, so every printed one has a colour of
// its own that nothing else has. The pictures are made by scripts/prints.py.
import { KIND, type Kind } from "../chain/toko.ts";

export interface Print {
  /** In public/prints: on the left for white and blue cloth, on the right for black. */
  file: string;
  /** Metres across the picture, and how high its middle is on the figure that wears it. */
  wide: number;
  middle: number;
}
/** Of every picture, across and up. */
export const PRINT_SHAPE = 640 / 768;

const SMOKING: Print = { file: "/prints/smoking.webp", wide: 0.39, middle: 1.11 };
const NEWS: Print = { file: "/prints/news.webp", wide: 0.43, middle: 1.1 };
const DREAM: Print = { file: "/prints/dream.webp", wide: 0.48, middle: 1.1 };

export const INK = {
  smoking: { Black: 0x17171a, White: 0xf2f1ee, Blue: 0x2b4c9b },
  news: { White: 0xf3f2ee, Black: 0x16161a, Blue: 0x2a4c9c },
  dream: { White: 0xf1f0ec },
} as const;
const PRINTS = new Map<number, Print>(([[INK.smoking, SMOKING], [INK.news, NEWS], [INK.dream, DREAM]] as const).flatMap(([colours, print]) => Object.values(colours).map((rgb): [number, Print] => [rgb, print])));

export const printOf = (kind: Kind, rgb: number): Print | null => (kind === KIND.Tee ? (PRINTS.get(rgb) ?? null) : null);
