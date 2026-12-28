import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { cutSleeves } from "../src/missions/films/sleeves.ts";

/** A shirt as the streets have it: one bag round the body and both arms, and two bare hands under it. */
function shirt(sleeves: number) {
  const [AROUND, ROWS] = [48, 24];
  const [position, normal, uv, rig, bare, index]: number[][] = [[], [], [], [], [], []] as number[][];
  const tube = (from: number, to: number, x: number, wide: number, deep: number, hand: number) => {
    const first = position!.length / 3;
    for (let row = 0; row <= ROWS; row++)
      for (let k = 0; k <= AROUND; k++) {
        const a = (k / AROUND) * Math.PI * 2;
        const [px, y] = [x + Math.cos(a) * wide, from + ((to - from) * row) / ROWS];
        position!.push(px, y, 0.02 + Math.sin(a) * deep);
        normal!.push(Math.cos(a), 0, Math.sin(a));
        uv!.push(k / AROUND, row / ROWS);
        // Arms are the outer part of the bag as far down as the sleeves reach.
        rig!.push(hand || (Math.abs(px) > 0.19 && y > sleeves) ? 1 : 0, 0);
        bare!.push(hand);
        if (row && k) index!.push(first + row * (AROUND + 1) + k, first + (row - 1) * (AROUND + 1) + k - 1, first + row * (AROUND + 1) + k - 1);
        if (row && k) index!.push(first + row * (AROUND + 1) + k, first + (row - 1) * (AROUND + 1) + k, first + (row - 1) * (AROUND + 1) + k - 1);
      }
  };
  tube(1.45, 0.86, 0, 0.26, 0.09, 0);
  for (const side of [1, -1]) tube(1.15, 0.74, 0.235 * side, 0.035, 0.035, 1);
  const shape = new THREE.BufferGeometry();
  for (const [name, values, size] of [["position", position, 3], ["normal", normal, 3], ["uv", uv, 2], ["rig", rig, 2], ["bare", bare, 1]] as const) shape.setAttribute(name, new THREE.Float32BufferAttribute(values!, size));
  return shape.setIndex(index!);
}

describe("sleeves", () => {
  it.each([["short", 1.1], ["long", 0.9]] as const)("cuts %s sleeves loose from the shirt, and closes both", (_, hem) => {
    const made = cutSleeves(shirt(hem)).toNonIndexed();
    const [at, rig, bare] = ["position", "rig", "bare"].map((name) => made.getAttribute(name)) as [THREE.BufferAttribute, THREE.BufferAttribute, THREE.BufferAttribute];
    const flips = { mixed: 0, sleeve: 0, ribs: 0 };
    for (let i = 0; i < at.count; i += 3) {
      const three = [0, 1, 2].map((k) => ({ x: Math.abs(at.getX(i + k)), y: at.getY(i + k), z: at.getZ(i + k), arm: rig.getX(i + k), bare: bare.getX(i + k) }));
      if (three.some((c) => c.bare || c.y > 1.235)) continue;
      // Nothing that belongs to an arm holds on to the body any more: that was what tore.
      if (three.some((c) => c.arm > 0.5) && three.some((c) => c.arm < 0.5)) flips.mixed++;
      const middle = three.every((c) => Math.abs(c.z - 0.02) < 0.035);
      if (middle && three.every((c) => c.arm > 0.9 && c.x < 0.19 && c.y > hem)) flips.sleeve++;
      if (middle && three.every((c) => c.arm < 0.1 && c.x > 0.12 && c.x < 0.21)) flips.ribs++;
    }
    expect(flips.mixed).toBe(0);
    expect(flips.sleeve).toBeGreaterThan(10);
    expect(flips.ribs).toBeGreaterThan(10);
  });

  it("leaves the arm alone that is in one piece with a bag", () => {
    const shape = shirt(1.1);
    const [at, bare] = [shape.getAttribute("position"), shape.getAttribute("bare")];
    for (let i = 0; i < at.count; i++) if (at.getX(i) < 0) bare.setX(i, 0);
    const made = cutSleeves(shape).toNonIndexed();
    const far = (side: number) => {
      const spots = made.getAttribute("position");
      let count = 0;
      for (let i = 0; i < spots.count; i++) if (spots.getX(i) * side > 0.24 && spots.getY(i) < 1.05 && spots.getY(i) > 0.96 && !made.getAttribute("bare").getX(i)) count++;
      return count;
    };
    expect(far(-1)).toBeGreaterThan(0);
    expect(far(1)).toBe(0);
  });

  it("keeps corners shared between triangles, so that a phone has less to draw", () => {
    const made = cutSleeves(shirt(1.1));
    expect(made.getAttribute("position").count).toBeLessThan(made.index!.count * 0.6);
    expect(Math.max(...made.index!.array)).toBe(made.getAttribute("position").count - 1);
  });
});
