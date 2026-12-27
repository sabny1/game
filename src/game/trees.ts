// Kinds of trees, and how copies of one model are sorted over the map.
import * as THREE from "three";
import { CURB_HEIGHT } from "./layout.ts";

export const TREE_KINDS = ["rain", "street", "tall", "slim", "young", "blossom", "fig", "banyan", "coco", "palm", "mahogany", "bare", "round", "pine", "pillar"] as const;
export type TreeKind = (typeof TREE_KINDS)[number];

/** How each kind of tree is drawn: metres to which it is drawn in full, and the room it takes. */
export const TREES: Record<TreeKind, { full: number; room: number; trunk: number }> = {
  rain: { full: 42, room: 17, trunk: 0.58 }, street: { full: 30, room: 12, trunk: 0.24 }, tall: { full: 36, room: 17, trunk: 0.34 }, slim: { full: 30, room: 16, trunk: 0.2 },
  young: { full: 24, room: 8, trunk: 0.14 },
  blossom: { full: 24, room: 8, trunk: 0.14 }, fig: { full: 60, room: 16, trunk: 0.95 }, banyan: { full: 50, room: 16, trunk: 2 }, coco: { full: 30, room: 11, trunk: 0.2 }, palm: { full: 40, room: 18, trunk: 0.36 },
  mahogany: { full: 34, room: 19, trunk: 0.5 }, bare: { full: 34, room: 18, trunk: 0.48 }, round: { full: 26, room: 9, trunk: 0.2 }, pine: { full: 32, room: 16, trunk: 0.28 }, pillar: { full: 28, room: 11, trunk: 0.17 },
};

export interface Copy {
  matrix: THREE.Matrix4;
  colour?: THREE.ColorRepresentation;
}

/** What scripts/bake-city.mjs kept of a copy, as a copy again. */
export const unpackCopy = ([across, aside, tall, x, z, colour]: readonly [number, number, number, number, number, string | 0]): Copy => ({
  // prettier-ignore
  matrix: new THREE.Matrix4().set(across, 0, -aside, x, 0, tall, 0, CURB_HEIGHT, aside, 0, across, z, 0, 0, 0, 1),
  colour: colour || undefined,
});

/** Copies sorted by map square, so far-off parts of town are never even looked at. */
export interface Copies {
  count: number;
  coloured: boolean;
  squares: { x: number; z: number; list: Copy[] }[];
}
export const SQUARE = 64;
export function sortCopies(items: Copy[]): Copies {
  const squares = new Map<string, Copies["squares"][number]>();
  for (const item of items) {
    const i = Math.floor(item.matrix.elements[12]! / SQUARE);
    const j = Math.floor(item.matrix.elements[14]! / SQUARE);
    const found = squares.get(`${i},${j}`);
    if (found) found.list.push(item);
    else squares.set(`${i},${j}`, { x: (i + 0.5) * SQUARE, z: (j + 0.5) * SQUARE, list: [item] });
  }
  return { count: items.length, coloured: items.some(({ colour }) => colour), squares: [...squares.values()] };
}

