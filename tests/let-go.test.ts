import * as THREE from "three";
import { expect, it } from "vitest";
import { dropRaw, letGo } from "../src/game/letGo.ts";

const uploaded = (corners: THREE.BufferAttribute) => corners.onUploadCallback();

it("lets go of the corners once a phone's graphics card has them, and still knows their size", () => {
  const shape = letGo(new THREE.BoxGeometry(2, 2, 2), true);
  shape.setAttribute("roll", new THREE.InstancedBufferAttribute(new Float32Array(4), 2));
  const { position, roll } = shape.attributes as Record<string, THREE.BufferAttribute>;
  expect(position!.array.length).toBe(72);
  for (const corners of [position!, roll!, shape.index!]) uploaded(corners);
  expect([position!.array.length, position!.count, shape.index!.array.length, shape.index!.count]).toEqual([0, 24, 0, 36]);
  expect(roll!.array.length).toBe(4);
  expect(shape.boundingSphere!.radius).toBeCloseTo(Math.sqrt(3));
});

it("keeps everything on a computer", () => {
  const shape = letGo(new THREE.BoxGeometry(), false);
  uploaded(shape.attributes.position as THREE.BufferAttribute);
  expect((shape.attributes.position as THREE.BufferAttribute).array.length).toBe(72);
});

it("clears a file whose things share a shape", () => {
  const shape = new THREE.BoxGeometry();
  dropRaw(new THREE.Group().add(new THREE.Mesh(shape), new THREE.Mesh(shape)));
  expect(Object.keys(shape.attributes)).toEqual([]);
});
