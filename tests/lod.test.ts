import { expect, test } from "vitest";
import { HOUSE_ERRORS, lightness } from "../src/game/lod.ts";

test("what is near keeps its full shape, and a sharper picture keeps it for longer", () => {
  const [coarse, sharp] = [400, 1200];
  expect(lightness(HOUSE_ERRORS, 5, coarse)).toBe(0);
  expect(lightness(HOUSE_ERRORS, 40, coarse)).toBe(1);
  expect(lightness(HOUSE_ERRORS, 40, sharp)).toBe(0);
  expect(lightness(HOUSE_ERRORS, 900, sharp)).toBe(2);
});

test("a copy only takes over where its moved edges are smaller than a dot", () => {
  for (const dots of [300, 700, 1500])
    for (let metres = 1; metres < 800; metres += 3) {
      const level = lightness(HOUSE_ERRORS, metres, dots);
      if (level) expect((HOUSE_ERRORS[level - 1]! * dots) / metres).toBeLessThan(1);
    }
});
