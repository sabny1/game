// Streams the town: fetches the map squares around the player, nearest first, and lets go
// of those left behind. The squares are made by scripts/bake-city.mjs.
import * as THREE from "three";
import type { Placed } from "./facades.ts";
import { type Layer, type LayerName, LAYERS } from "./layers.ts";
import type { Thing } from "./kayutangan.ts";
import type { Planted } from "./gardens.ts";
import { layGround, type PackedSolid, type Point } from "./layout.ts";
import { quality } from "./pace.ts";
import type { Bay, Market, Spot, Zebra } from "./spots.ts";
import type { RoadSign } from "./street.ts";
import { decodeParts, type Part } from "./tileFormat.ts";
import type { TreeKind } from "./trees.ts";
import { fetchZip, insist } from "./unzip.ts";
import type { Post } from "./walk.ts";

/** [scale and turn (three numbers), x, z, colour or 0] of one copy of a model. */
export type PackedCopy = [number, number, number, number, number, string | 0];
export interface Street {
  things: Partial<Record<Thing, Planted[]>>;
  gardens: Partial<Record<Thing, Planted[]>>;
  trees: Record<TreeKind, PackedCopy[]>;
  lamps: PackedCopy[];
  signs: RoadSign[];
  /** Lines along which people stroll. */
  walks: Point[][];
  spots: Spot[];
  zebras: Zebra[];
  market: Market;
  bays: Bay[];
  solid: PackedSolid;
  posts: Post[];
}
export interface CityFiles {
  folder: string;
  tile: number;
  /** Column, row, and whether there is something to see near by and from afar. */
  squares: [number, number, 0 | 1, 0 | 1][];
  street: Street;
  ground: Part[];
}

// ---- Fetching ----

let worker: Worker | undefined;
let asked = 0;
/** Set once the worker turns out not to run here: the page then does its work. */
let idle = false;
/** Some phones stop a worker without a word. */
const PATIENCE = 15_000;
const waiting = new Map<number, (parts: Part[] | null) => void>();
function fetchParts(url: string): Promise<Part[] | null> {
  if (idle) return Promise.resolve(null);
  if (!worker) {
    worker = new Worker(new URL("./tiles.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data: { id, parts, why } }: MessageEvent<{ id: number; parts: Part[] | null; why?: string }>) => {
      if (why) console.warn("A piece of the town did not come:", why);
      waiting.get(id)?.(parts);
      waiting.delete(id);
    };
    // A worker that cannot start answers nobody.
    worker.onerror = () => {
      idle = true;
      for (const answer of waiting.values()) answer(null);
      waiting.clear();
    };
  }
  return new Promise((answer) => {
    const id = ++asked;
    waiting.set(id, answer);
    worker!.postMessage({ id, url });
    setTimeout(() => {
      if (waiting.delete(id)) answer(null);
    }, PATIENCE);
  });
}

const json = async (url: string, options?: RequestInit) => {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`The town is missing: ${url} gave ${response.status}`);
  return response.json();
};
/** Through the worker, and on the page itself when that fails. */
const fetchGround = (url: string) => insist(async (options, turn) => (turn === 0 && (await fetchParts(url))) || decodeParts(await fetchZip(url, options)));
const fetchStreet = (url: string) => insist(async (options) => JSON.parse(new TextDecoder().decode(await fetchZip(url, options))) as Street);
let files: Promise<CityFiles> | undefined;
/** What the whole town shares. Asked for once. */
export const cityFiles = () =>
  (files ??= insist(async () => {
    const { made, tile, squares } = (await json("/city/index.json", { cache: "no-cache" })) as Pick<CityFiles, "tile" | "squares"> & { made: string };
    const folder = `/city/${made}/`;
    const [street, ground] = await Promise.all([fetchStreet(`${folder}street.bin`), fetchGround(`${folder}base.bin`)]).catch((error: unknown) => {
      throw new Error(`The ground of the town could not be loaded (${error instanceof Error ? error.message : String(error)})`);
    });
    layGround(street.solid);
    return { folder, tile, squares, street, ground };
    // Once more from the top: a new version of the town may have come in between.
  }, [0, 1500]));

export function shapeOf({ columns, index, ball: [x, y, z, radius] }: Part): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  for (const [name, { size, unit, array }] of Object.entries(columns)) geometry.setAttribute(name, new THREE.BufferAttribute(array, size, unit));
  if (index) geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), radius);
  return geometry;
}

// ---- Streaming ----

/** Metres to a square at which it is fetched. It goes again a little further out. */
const FETCH = { near: 230, far: 700 } as const;
const LINGER = 110;
/** What must be there before the first picture. */
const FIRST = { near: 90, far: 330 } as const;
/** Files on their way at once. */
const BUSY = 6;
type Tier = keyof typeof FETCH;

/** False until the player's surroundings are there. */
export const arrival = { done: false, here: false };

interface Square {
  key: string;
  tier: Tier;
  x: number;
  z: number;
  gap: number;
  state: "away" | "coming" | "here";
  meshes: (THREE.Object3D & { geometry: THREE.BufferGeometry })[];
  /** Not asked for again before this moment, after it failed. */
  rest: number;
}

export function createStream(
  { folder, tile, squares }: CityFiles,
  materials: Record<Exclude<LayerName, "pieces">, THREE.Material>,
  pieces: { add(key: string, placed: Placed): void; remove(key: string): void },
) {
  const group = new THREE.Group();
  const all: Square[] = squares.flatMap(([i, j, near, far]) =>
    ([["near", near], ["far", far]] as const).flatMap(([tier, there]) =>
      there ? [{ key: `${i}_${j}`, tier, x: (i + 0.5) * tile, z: (j + 0.5) * tile, gap: Infinity, state: "away" as const, meshes: [], rest: 0 }] : [],
    ),
  );
  let coming = 0;
  const landed: { square: Square; parts: Part[] }[] = [];
  let tick = 0;
  let at = folder;

  function place({ square, parts }: (typeof landed)[number]) {
    square.state = "here";
    for (const part of parts) {
      if (part.layer === "pieces") {
        pieces.add(square.key, { place: part.columns.position!.array as Float32Array, turn: part.columns.turn!.array as Float32Array, look: part.columns.look!.array as Uint8Array });
        continue;
      }
      const name = part.layer as Exclude<LayerName, "pieces">;
      const layer: Layer = LAYERS[name];
      const geometry = shapeOf(part);
      const mesh = name === "wires" ? new THREE.LineSegments(geometry, materials[name]) : new THREE.Mesh(geometry, materials[name]);
      mesh.castShadow = layer.shadow ?? false;
      mesh.receiveShadow = name !== "tubes" && name !== "bulbs" && name !== "wires";
      mesh.name = name;
      mesh.userData.range = layer.range;
      // Nothing in the town moves, so its place needs no working out.
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
      square.meshes.push(mesh);
    }
  }
  function drop(square: Square) {
    square.state = "away";
    for (const mesh of square.meshes) {
      group.remove(mesh);
      mesh.geometry.dispose();
    }
    square.meshes = [];
    if (square.tier === "near") pieces.remove(square.key);
  }
  async function ask(square: Square) {
    square.state = "coming";
    coming++;
    let parts = await fetchParts(`${at}${square.key}.${square.tier}.bin`);
    if (!parts) {
      // The town was built again while this page was open: its files have moved to a new folder.
      const now = await json("/city/index.json", { cache: "no-cache" }).catch(() => null);
      if (now?.made && at !== `/city/${now.made}/`) {
        at = `/city/${now.made}/`;
        parts = await fetchParts(`${at}${square.key}.${square.tier}.bin`);
      }
      // Without the worker, then.
      parts ??= await fetchZip(`${at}${square.key}.${square.tier}.bin`, { cache: "reload" }).then(decodeParts).catch(() => null);
    }
    coming--;
    if (parts) landed.push({ square, parts });
    else Object.assign(square, { state: "away", rest: performance.now() + 4000 });
  }

  /** Call it every frame. */
  function update({ position }: THREE.Camera) {
    // One at a time while riding, so no single frame has much to do.
    for (let k = arrival.done ? 1 : 12; k > 0 && landed.length; k--) place(landed.shift()!);
    if (tick++ % 8) return;
    const now = performance.now();
    const wanted: Square[] = [];
    let ready = true;
    for (const square of all) {
      square.gap = Math.hypot(Math.max(0, Math.abs(position.x - square.x) - tile / 2), Math.max(0, Math.abs(position.z - square.z) - tile / 2));
      const reach = FETCH[square.tier] * quality.reach;
      if (square.state === "here") {
        if (square.gap > reach + LINGER) drop(square);
      } else {
        if (square.gap < Math.min(FIRST[square.tier], reach)) ready = false;
        if (square.state === "away" && square.gap < reach && now > square.rest) wanted.push(square);
      }
    }
    arrival.here = ready;
    if (ready) arrival.done = true;
    // What is under the player's feet comes first, then the view, then the rest.
    const turn = (s: Square) => s.gap * (s.tier === "near" ? 2.5 : 1);
    wanted.sort((a, b) => turn(a) - turn(b));
    for (const square of wanted.slice(0, BUSY - coming)) void ask(square);
    for (const mesh of group.children as Square["meshes"]) {
      const { center, radius } = mesh.geometry.boundingSphere!;
      mesh.visible = center.distanceTo(position) - radius < (mesh.userData.range as number) * quality.reach;
    }
  }
  return { group, update };
}
