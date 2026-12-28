// Builds many coloured primitives into one geometry, so they cost one draw call.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Triple = [number, number, number];

export interface Placement {
  at: Triple;
  rotate?: Triple;
  colour: THREE.ColorRepresentation;
}

const scratchColour = new THREE.Color();

export class ShapeSet {
  private readonly parts: THREE.BufferGeometry[] = [];
  private readonly base: THREE.Matrix4;

  constructor(base = new THREE.Matrix4()) {
    this.base = base;
  }

  add(geometry: THREE.BufferGeometry, { at, rotate = [0, 0, 0], colour }: Placement): this {
    const part = geometry.index ? geometry.toNonIndexed() : geometry;
    part.applyMatrix4(
      new THREE.Matrix4()
        .makeRotationFromEuler(new THREE.Euler(...rotate))
        .setPosition(...at)
        .premultiply(this.base),
    );
    const { r, g, b } = scratchColour.set(colour);
    const count = part.getAttribute("position").count;
    const colours = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colours.set([r, g, b], i * 3);
    part.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    part.deleteAttribute("uv");
    this.parts.push(part);
    return this;
  }

  box(size: Triple, placement: Placement): this {
    return this.add(new THREE.BoxGeometry(...size), placement);
  }

  cylinder(top: number, bottom: number, height: number, placement: Placement, sides = 10): this {
    return this.add(new THREE.CylinderGeometry(top, bottom, height, sides), placement);
  }

  sphere(radius: number, placement: Placement, detail = 1): this {
    return this.add(new THREE.IcosahedronGeometry(radius, detail), placement);
  }

  capsule(radius: number, length: number, placement: Placement): this {
    return this.add(new THREE.CapsuleGeometry(radius, length, 4, 10), placement);
  }

  /** Adds everything from a set that was built around another origin. */
  include(other: ShapeSet): this {
    this.parts.push(...other.parts);
    return this;
  }

  build(): THREE.BufferGeometry {
    const merged = mergeGeometries(this.parts);
    this.parts.forEach((part) => part.dispose());
    merged.computeBoundingSphere();
    return merged;
  }
}

/**
 * Cuts a merged mesh into map squares, so whatever lies outside the view or the
 * shadow costs nothing.
 */
export function splitByPlace(source: THREE.BufferGeometry, size = 130): THREE.BufferGeometry[] {
  const position = source.getAttribute("position");
  const count = source.index?.count ?? position.count;
  const cells = new Map<string, number[]>();
  for (let i = 0; i < count; i += 3) {
    const corners = [0, 1, 2].map((k) => source.index?.getX(i + k) ?? i + k);
    const key = `${Math.floor(position.getX(corners[0]!) / size)},${Math.floor(position.getZ(corners[0]!) / size)}`;
    const list = cells.get(key);
    if (list) list.push(...corners);
    else cells.set(key, corners);
  }
  return [...cells.values()].map((corners) => {
    // Corners shared between triangles stay shared.
    const slots = new Map<number, number>();
    for (const corner of corners) if (!slots.has(corner)) slots.set(corner, slots.size);
    const piece = new THREE.BufferGeometry();
    piece.setIndex(corners.map((corner) => slots.get(corner)!));
    for (const [name, from] of Object.entries(source.attributes)) {
      const { itemSize } = from;
      const values = new Float32Array(slots.size * itemSize);
      for (const [corner, slot] of slots) {
        for (let c = 0; c < itemSize; c++) values[slot * itemSize + c] = from.getComponent(corner, c);
      }
      piece.setAttribute(name, new THREE.BufferAttribute(values, itemSize));
    }
    piece.computeBoundingSphere();
    return piece;
  });
}

/** Sends only the copies in use to the graphics card, not the whole list. */
export function sendFirst(mesh: THREE.InstancedMesh) {
  for (const values of [mesh.instanceMatrix, mesh.instanceColor]) {
    if (!values) continue;
    values.clearUpdateRanges();
    values.addUpdateRange(0, mesh.count * values.itemSize);
    values.needsUpdate = true;
  }
}

/** Where the numbers of an attribute lie, whether it shares its list with others or not, and what one of them is worth. */
function rawOf(from: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  const mixed = from instanceof THREE.InterleavedBufferAttribute;
  const array = mixed ? from.data.array : from.array;
  const worth = !from.normalized ? 1 : array instanceof Int8Array ? 1 / 127 : array instanceof Uint8Array ? 1 / 255 : array instanceof Int16Array ? 1 / 32767 : array instanceof Uint16Array ? 1 / 65535 : 0;
  // Anything else is left to three itself.
  return worth ? { array, worth, stride: mixed ? from.data.stride : from.itemSize, offset: mixed ? from.offset : 0 } : null;
}

/**
 * A shape in its place, small enough for a phone: floats for the corners only. Directions and
 * paints take a byte for each number, which the graphics card turns back into the same values.
 */
export function compact(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4): THREE.BufferGeometry {
  const small = new THREE.BufferGeometry().setIndex(geometry.index);
  small.setAttribute("position", toFloats(geometry, ["position"]).applyMatrix4(matrix).getAttribute("position"));
  const [normal, colour, shut] = ["normal", "color", "_shut"].map((name) => geometry.getAttribute(name));
  const turn = new THREE.Matrix3().getNormalMatrix(matrix);
  const { count } = normal!;
  const [ways, paints, shade] = [new Int8Array(count * 4), new Uint8Array(count * 4), new Uint8Array(count * 4)];
  const way = new THREE.Vector3();
  const raw = rawOf(normal!);
  for (let i = 0; i < count; i++) {
    if (raw) way.fromArray(raw.array as unknown as number[], i * raw.stride + raw.offset);
    else way.fromBufferAttribute(normal!, i);
    way.applyNormalMatrix(turn);
    ways[i * 4] = Math.round(way.x * 127);
    ways[i * 4 + 1] = Math.round(way.y * 127);
    ways[i * 4 + 2] = Math.round(way.z * 127);
  }
  const bytes = (from: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, to: Uint8Array) => {
    const raw = rawOf(from);
    for (let i = 0; i < count; i++) for (let c = 0; c < from.itemSize; c++) to[i * 4 + c] = Math.round((raw ? raw.array[i * raw.stride + raw.offset + c]! * raw.worth : from.getComponent(i, c)) * 255);
  };
  bytes(colour!, paints);
  bytes(shut!, shade);
  small.setAttribute("normal", new THREE.BufferAttribute(ways, 4, true));
  small.setAttribute("color", new THREE.BufferAttribute(paints, 4, true));
  small.setAttribute("shut", new THREE.BufferAttribute(shade, 4, true));
  return small;
}

/** Compressed models store small integers. Merging and transforming need floats. */
export function toFloats(geometry: THREE.BufferGeometry, keep: string[]): THREE.BufferGeometry {
  const plain = new THREE.BufferGeometry();
  plain.setIndex(geometry.index);
  for (const name of keep) {
    const from = geometry.getAttribute(name);
    const { count, itemSize } = from;
    const values = new Float32Array(count * itemSize);
    const raw = rawOf(from);
    // Read straight from the list: asking three for every number takes a phone seconds.
    if (raw) for (let i = 0, at = raw.offset; i < count; i++, at += raw.stride) for (let c = 0; c < itemSize; c++) values[i * itemSize + c] = from.normalized ? Math.max(-1, raw.array[at + c]! * raw.worth) : raw.array[at + c]!;
    else for (let i = 0; i < count; i++) for (let c = 0; c < itemSize; c++) values[i * itemSize + c] = from.getComponent(i, c);
    plain.setAttribute(name, new THREE.BufferAttribute(values, from.itemSize));
  }
  return plain;
}

/**
 * One shape for each kind of surface in a piece of a model, in metres (packing left its scale on
 * the nodes). Paints go into the corners, and `codeOf` into the fourth channel of the colour, so
 * a piece takes a few draw calls. `uv` keeps the places in a picture instead of the paint.
 */
export function fuse<K>(node: THREE.Object3D, kindOf: (name: string) => K, codeOf: (name: string, from: THREE.MeshStandardMaterial) => number, uv = false) {
  const lists = new Map<K, THREE.BufferGeometry[]>();
  node.updateMatrixWorld(true);
  node.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const from = mesh.material as THREE.MeshStandardMaterial;
    const shape = toFloats(mesh.geometry, uv ? ["position", "normal", "uv"] : ["position", "normal"]).applyMatrix4(mesh.matrixWorld);
    const { count } = shape.getAttribute("position");
    const colour = new Float32Array(count * 4);
    const { r, g, b } = uv ? { r: 1, g: 1, b: 1 } : from.color;
    const code = codeOf(from.name, from);
    for (let i = 0; i < count; i++) colour.set([r, g, b, code], i * 4);
    shape.setAttribute("color", new THREE.BufferAttribute(colour, 4));
    const kind = kindOf(from.name);
    lists.set(kind, [...(lists.get(kind) ?? []), shape]);
  });
  return [...lists].map(([kind, shapes]) => [kind, mergeGeometries(shapes)!] as const);
}
