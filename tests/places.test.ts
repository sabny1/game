import { describe, expect, it } from "vitest";
import { onPlot } from "../src/game/cafe.ts";
import { GATE } from "../src/game/kayutangan.ts";
import { contains, planTown, roadDistance } from "../src/game/layout.ts";
import { RING_GATES, RING_HOUSES, RING_YARDS } from "../src/game/ring.ts";
import art from "../src/game/row-art.json" with { type: "json" };
import { BOARDS, ROW } from "../src/game/row.ts";

const middle = (points: readonly { x: number; z: number }[]) => ({
  x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
  z: points.reduce((sum, p) => sum + p.z, 0) / points.length,
});

describe("houses built from photographs", () => {
  const town = planTown();

  it("take the place of the plain ones instead of standing inside them", () => {
    for (const site of [...RING_HOUSES, ...ROW.map((h) => h.points)]) {
      const at = middle(site);
      expect(town.buildings.filter((b) => contains(b.points, at.x, at.z))).toEqual([]);
    }
  });

  it("leave the street and the coffee shop free", () => {
    for (const { name, points } of ROW) {
      for (const p of points) expect([name, roadDistance(p.x, p.z) > -0.5 && !onPlot(p, 0)]).toEqual([name, true]);
    }
    for (const { x, z, art } of BOARDS) expect([art, roadDistance(x, z) > 1]).toEqual([art, true]);
  });

  it("cannot be walked through", () => {
    // One of them has a shop with an open door: see distro.test.ts.
    for (const { name, points } of ROW) if (name !== "dark-front") expect(town.solid((points[0]!.x + points[1]!.x) / 2, (points[0]!.z + points[1]!.z) / 2, 0.3)).toBe(true);
  });

  it("have gates wide enough to enter, with no tree in the way", () => {
    for (const gate of [...RING_GATES, { ...GATE, width: 4 }]) expect(town.solid(gate.x, gate.z, 1)).toBe(false);
    for (const { x, z } of town.trees) expect(RING_YARDS.some((yard) => contains(yard, x, z))).toBe(false);
  });

  it("hang each picture upright on a part of the sheet", () => {
    for (const spot of art) {
      expect(spot).toHaveLength(16);
      const [ay, dy, u0, v0, u1, v1] = [spot[1]!, spot[10]!, spot[12]!, spot[13]!, spot[14]!, spot[15]!];
      expect(dy).toBeGreaterThan(ay);
      expect(Math.min(u0, v0) >= 0 && u1 <= 1 && v1 <= 1 && u1 > u0 && v1 > v0).toBe(true);
    }
  });
});
