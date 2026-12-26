// Thousands of small solid shapes gathered into a few meshes, one per map square.
import * as THREE from "three";
import type { Point } from "./roads.ts";

export type Triple = readonly [number, number, number];
export const TILE = 160;

/** Growing lists of corners and triangles for one map square. */
class Batch {
  position: number[] = [];
  normal: number[] = [];
  /** Red, green, blue, and how clean the paint still is. */
  colour: number[] = [];
  index: number[] = [];
  get count() {
    return this.position.length / 3;
  }
}

const cache = new Map<string, Triple>();
const tint = new THREE.Color();
/** Linear red, green and blue from 0 to 255. */
export function shade(colour: string): Triple {
  let found = cache.get(colour);
  if (!found) {
    tint.set(colour);
    found = [tint.r * 255, tint.g * 255, tint.b * 255].map(Math.round) as unknown as Triple;
    cache.set(colour, found);
  }
  return found;
}

/** A position and a rotation about y. */
export interface Frame extends Point {
  y: number;
  facing: number;
}

export class Solids {
  private readonly batches = new Map<string, Batch>();
  private batch!: Batch;
  private cos = 1;
  private sin = 0;
  private origin: Frame = { x: 0, y: 0, z: 0, facing: 0 };

  /** Everything added next is placed in this frame. */
  at(frame: Frame): this {
    this.origin = frame;
    this.cos = Math.cos(frame.facing);
    this.sin = Math.sin(frame.facing);
    const key = `${Math.floor(frame.x / TILE)},${Math.floor(frame.z / TILE)}`;
    const found = this.batches.get(key);
    this.batch = found ?? new Batch();
    if (!found) this.batches.set(key, this.batch);
    return this;
  }

  /**
   * A flat face. Corners run anticlockwise as seen from outside.
   * The town has hundreds of thousands, so this avoids making short-lived lists.
   */
  face(corners: readonly Triple[], colour: string): this {
    const { batch, cos, sin, origin } = this;
    const { position, normal, colour: paint, index } = batch;
    const start = position.length / 3;
    const a = corners[0]!;
    const b = corners[1]!;
    const c = corners[2]!;
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const size = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= size;
    ny /= size;
    nz /= size;
    const rgb = shade(colour);
    // Rain washes soot down from every upper edge; the lower the cleaner.
    let low = Infinity;
    let high = -Infinity;
    for (let i = 0; i < corners.length; i++) {
      const y = corners[i]![1];
      if (y < low) low = y;
      if (y > high) high = y;
    }
    const tall = high - low;
    const upright = Math.abs(ny) < 0.5;
    for (let i = 0; i < corners.length; i++) {
      const corner = corners[i]!;
      const x = corner[0];
      const y = corner[1];
      const z = corner[2];
      position.push(origin.x + cos * x + sin * z, origin.y + y, origin.z - sin * x + cos * z);
      normal.push(cos * nx + sin * nz, ny, -sin * nx + cos * nz);
      paint.push(rgb[0], rgb[1], rgb[2], upright ? 255 - Math.round(210 * Math.max(0, tall < 0.02 ? 1 : 1 - (tall - (y - low)) / 1.7)) : 150);
    }
    for (let k = 1; k + 1 < corners.length; k++) index.push(start, start + k, start + k + 1);
    return this;
  }

  /** A box around `middle`. Faces nobody can see may be left out. */
  box([w, h, d]: Triple, [x, y, z]: Triple, colour: string, skip = ""): this {
    const [x0, x1, y0, y1, z0, z1] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2];
    if (!skip.includes("f")) this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], colour);
    if (!skip.includes("b")) this.face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], colour);
    if (!skip.includes("l")) this.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], colour);
    if (!skip.includes("r")) this.face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], colour);
    if (!skip.includes("t")) this.face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], colour);
    if (!skip.includes("d")) this.face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], colour);
    return this;
  }

  /** An upright round shape such as a tank or a post. */
  drum(radius: number, height: number, [x, y, z]: Triple, colour: string, sides = 10): this {
    const rim = Array.from({ length: sides }, (_, i) => {
      const a = (i / sides) * Math.PI * 2;
      return [x + Math.sin(a) * radius, z + Math.cos(a) * radius] as const;
    });
    rim.forEach(([ax, az], i) => {
      const [bx, bz] = rim[(i + 1) % sides]!;
      this.face([[ax, y, az], [bx, y, bz], [bx, y + height, bz], [ax, y + height, az]], colour);
    });
    this.face(rim.map(([ax, az]) => [ax, y + height, az] as const), colour);
    return this;
  }

  /** A roof sloping to all four sides, or to two with walls of `gable` colour. */
  roof(w: number, d: number, y: number, height: number, colour: string, gable?: string): this {
    // The ridge runs along the longer side.
    const long = w >= d;
    const [x, z] = [w / 2, d / 2];
    const cut = gable ? 0 : Math.min(x, z);
    const [a, b]: [Triple, Triple] = long ? [[-x + cut, y + height, 0], [x - cut, y + height, 0]] : [[0, y + height, -z + cut], [0, y + height, z - cut]];
    const [n, e, s, t]: Triple[] = [[-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z]];
    if (long) {
      this.face([t!, s!, b, a], colour).face([e!, n!, a, b], colour);
      this.face([n!, t!, a], gable ?? colour).face([s!, e!, b], gable ?? colour);
    } else {
      this.face([n!, t!, b, a], colour).face([s!, e!, a, b], colour);
      this.face([t!, s!, b], gable ?? colour).face([e!, n!, a], gable ?? colour);
    }
    return this;
  }

  /** Upright walls along a loop in town metres, optionally closed on top. */
  prism(points: readonly Point[], y0: number, y1: number, colour: string, top?: string): this {
    // Loops run with the outside on their left.
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length]!;
      this.face([[b.x, y0, b.z], [a.x, y0, a.z], [a.x, y1, a.z], [b.x, y1, b.z]], colour);
    });
    if (top) this.lid(points, y1, top);
    return this;
  }

  /** A flat surface of any outline, facing up. */
  lid(points: readonly Point[], y: number, colour: string): this {
    const { batch } = this;
    const start = batch.count;
    const rgb = shade(colour);
    for (const { x, z } of points) {
      batch.position.push(this.origin.x + x, this.origin.y + y, this.origin.z + z);
      batch.normal.push(0, 1, 0);
      batch.colour.push(...rgb, 150);
    }
    const flat = points.map(({ x, z }) => new THREE.Vector2(x, z));
    for (const [p, q, r] of THREE.ShapeUtils.triangulateShape(flat, []) as [number, number, number][]) {
      const [a, b, c] = [flat[p]!, flat[q]!, flat[r]!];
      const up = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 0;
      batch.index.push(start + p, start + (up ? q : r), start + (up ? r : q));
    }
    return this;
  }

  build(): THREE.BufferGeometry[] {
    return [...this.batches].map(([key, { position, normal, colour, index }]) => {
      const geometry = new THREE.BufferGeometry();
      // The map square it stands on.
      geometry.name = key;
      geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(position), 3));
      // Bytes are precise enough for flat faces, and three times smaller.
      geometry.setAttribute("normal", new THREE.BufferAttribute(padded(normal), 4, true));
      geometry.setAttribute("color", new THREE.BufferAttribute(new Uint8Array(colour), 4, true));
      geometry.setIndex(position.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(index), 1) : new THREE.BufferAttribute(new Uint16Array(index), 1));
      geometry.computeBoundingSphere();
      return geometry;
    });
  }
}

/** Three numbers per corner become four bytes, which graphics cards prefer. */
function padded(values: number[]): Int8Array {
  const bytes = new Int8Array((values.length / 3) * 4);
  for (let i = 0, k = 0; i < values.length; i += 3, k += 4) {
    for (let c = 0; c < 3; c++) bytes[k + c] = Math.round(values[i + c]! * 127);
  }
  return bytes;
}
