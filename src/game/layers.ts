// The layers of a map square: how far each is drawn, and whether its square is fetched
// only near the player. Everything else about them is in Tiles.tsx.
export interface Layer {
  /** Fetched only when the player is close. */
  near?: boolean;
  /** Metres at which the haze, or their size, hides them. */
  range: number;
  shadow?: boolean;
}

export const LAYERS = {
  walls: { range: 720, shadow: true },
  roofs: { range: 720, shadow: true },
  distant: { range: 620 },
  walk: { range: 620 },
  promenade: { range: 620 },
  avenue: { range: 620 },
  tubes: { range: 620 },
  signs: { range: 420 },
  water: { range: 400 },
  banks: { range: 400, shadow: true },
  parkGround: { range: 400 },
  parkRoofs: { range: 400, shadow: true },
  trim: { near: true, range: 240, shadow: true },
  detail: { near: true, range: 190, shadow: true },
  gardenWalls: { near: true, range: 240, shadow: true },
  gardenBars: { near: true, range: 130 },
  curb: { near: true, range: 240 },
  plainCurb: { near: true, range: 160 },
  roadPaint: { near: true, range: 200 },
  rails: { near: true, range: 160 },
  paths: { near: true, range: 190 },
  soil: { near: true, range: 150 },
  gardenPaint: { near: true, range: 150 },
  beds: { near: true, range: 120, shadow: true },
  poles: { near: true, range: 190, shadow: true },
  wires: { near: true, range: 190 },
  parkLines: { near: true, range: 120 },
  parkBuilt: { near: true, range: 150, shadow: true },
  bulbs: { near: true, range: 170 },
  cloth: { near: true, range: 200, shadow: true },
  steel: { near: true, range: 160, shadow: true },
  /** Real windows and doors, put together by facades.ts. */
  pieces: { near: true, range: 60 },
} satisfies Record<string, Layer>;
export type LayerName = keyof typeof LAYERS;
