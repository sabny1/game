// Houses are kept small for phones: the same shape and paint, in fewer bytes.
import * as THREE from "three";
import { expect, it } from "vitest";
import { compact, toFloats } from "../src/game/shapes.ts";

/** Four corners as the files have them: whole numbers, all of a corner in one row. */
function packed() {
  const rows = new THREE.InterleavedBuffer(new Int16Array([0, 0, 0, 0, 32767, 0, 0, 0, 32767, -16384, 8192, 0, 0, 32767, 0, 0, -32767, 0, 32767, 0, 0, 0, -32767, 0]), 8);
  const shape = new THREE.BufferGeometry().setIndex([0, 1, 2]);
  shape.setAttribute("position", new THREE.InterleavedBufferAttribute(rows, 3, 0, true));
  shape.setAttribute("normal", new THREE.InterleavedBufferAttribute(rows, 3, 4, true));
  shape.setAttribute("color", new THREE.BufferAttribute(new Uint8Array([255, 0, 128, 255, 10, 20, 30, 40, 0, 0, 0, 0]), 4, true));
  shape.setAttribute("_shut", new THREE.BufferAttribute(new Uint8Array([0, 128, 255]), 1, true));
  return shape;
}

it("reads packed numbers as three does", () => {
  const shape = packed();
  const plain = toFloats(shape, ["position", "normal", "color"]);
  for (const name of ["position", "normal", "color"]) {
    const [from, to] = [shape.getAttribute(name), plain.getAttribute(name)];
    for (let i = 0; i < from.count; i++) for (let c = 0; c < from.itemSize; c++) expect(to.getComponent(i, c)).toBeCloseTo(from.getComponent(i, c), 6);
  }
});

it("keeps places, directions, paints and shade", () => {
  const shape = packed();
  const at = new THREE.Matrix4().compose(new THREE.Vector3(5, 1, -3), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.7), new THREE.Vector3(12, 12, 12));
  const small = compact(shape, at);
  const plain = toFloats(shape, ["position", "normal"]).applyMatrix4(at);
  for (let i = 0; i < 3; i++) {
    for (let c = 0; c < 3; c++) {
      expect(small.getAttribute("position").getComponent(i, c)).toBeCloseTo(plain.getAttribute("position").getComponent(i, c), 5);
      expect(Math.abs(small.getAttribute("normal").getComponent(i, c) - plain.getAttribute("normal").getComponent(i, c))).toBeLessThan(0.006);
    }
    for (let c = 0; c < 4; c++) expect(small.getAttribute("color").getComponent(i, c)).toBeCloseTo(shape.getAttribute("color").getComponent(i, c), 5);
    expect(small.getAttribute("shut").getX(i)).toBeCloseTo(shape.getAttribute("_shut").getX(i), 5);
  }
  const bytes = Object.values(small.attributes).reduce((all, { array }) => all + array.byteLength, 0);
  expect(bytes / 3).toBe(24);
});
