import { expect, test } from "vitest";
import { KERBS, mainDistance } from "../src/game/layout.ts";
import { DEEP, kerbDistance, planPavement } from "../src/game/pavement.ts";

const wanted = ({ x, z }: { x: number; z: number }) => mainDistance(x, z) <= 3.4;

test("pavements all over town stay on their own side of the land", () => {
  const distance = kerbDistance(KERBS);
  const pieces = planPavement(KERBS, wanted);
  expect(pieces.length).toBeGreaterThan(5000);
  // Halfway along the far edge of every piece no other kerb is closer than this one.
  const wrong = pieces.filter(([a, b]) => {
    const deep = Math.min(a.deep, b.deep);
    return deep > 0.5 && distance((a.outer.x + b.outer.x) / 2, (a.outer.z + b.outer.z) / 2) < deep * 0.8;
  });
  expect(wrong.length).toBe(0);
});

test("on a narrow strip of land both bands meet in the middle", () => {
  const strip = [{ x: 0, z: 0 }, { x: 40, z: 0 }, { x: 40, z: 3 }, { x: 0, z: 3 }];
  const pieces = planPavement([strip], () => true);
  for (const { outer } of pieces.flat()) {
    expect(outer.x).toBeGreaterThan(-0.01);
    expect(outer.x).toBeLessThan(40.01);
    expect(outer.z).toBeGreaterThan(-0.01);
    expect(outer.z).toBeLessThan(3.01);
  }
  const halfway = pieces.flat().filter(({ outer }) => Math.abs(outer.x - 20) < 5);
  expect(halfway.every(({ deep }) => deep < 1.62 && deep > 1.3)).toBe(true);
  expect(DEEP).toBeGreaterThan(2);
});
