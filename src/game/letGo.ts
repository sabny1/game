// Phones keep every shape twice: in the page, and on the graphics card. An iPhone shuts a page that
// keeps too much, so there the page's own copy goes. Afterwards nobody can read or clone the shape.
import type { BufferAttribute, BufferGeometry, Mesh, Object3D } from "three";
import { isLowPower } from "./world.ts";

function forget(this: BufferAttribute) {
  (this as { array: unknown }).array = new (this.array.constructor as Uint8ArrayConstructor)(0);
}

/** Only for a shape that is nobody else's: once it is on the graphics card, its corners leave the page. */
export function letGo<T extends BufferGeometry>(shape: T, phone = isLowPower): T {
  if (!phone) return shape;
  // The last moment to measure it.
  if (!shape.boundingBox) shape.computeBoundingBox();
  if (!shape.boundingSphere) shape.computeBoundingSphere();
  for (const corners of [...Object.values(shape.attributes), shape.index] as (BufferAttribute & { isInstancedBufferAttribute?: true; isInterleavedBufferAttribute?: true } | null)[]) {
    // What changes with every picture stays.
    if (corners && !corners.isInstancedBufferAttribute && !corners.isInterleavedBufferAttribute) corners.onUpload(forget);
  }
  return shape;
}

/** The numbers as they came from the file, once all of it has been read into shapes of our own. Things may share them, so not before. */
export function dropRaw(scene: Object3D) {
  scene.traverse((object) => {
    const { geometry } = object as Mesh;
    for (const key of Object.keys(geometry?.attributes ?? {})) geometry.deleteAttribute(key);
  });
}
