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

/** Compressed models store small integers. Merging and transforming need floats. */
export function toFloats(geometry: THREE.BufferGeometry, keep: string[]): THREE.BufferGeometry {
  const plain = new THREE.BufferGeometry();
  plain.setIndex(geometry.index);
  for (const name of keep) {
    const from = geometry.getAttribute(name);
    const values = new Float32Array(from.count * from.itemSize);
    for (let i = 0; i < from.count; i++) {
      for (let c = 0; c < from.itemSize; c++) values[i * from.itemSize + c] = from.getComponent(i, c);
    }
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
