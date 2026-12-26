import { describe, expect, it } from "vitest";
import { alongLanes, inKampung, LANES, LOTS, neighbours } from "../src/game/kampung.ts";
import { planKayutangan } from "../src/game/kayutangan.ts";
import { planTown, roadDistance } from "../src/game/layout.ts";
import { clearWay, planWalls } from "../src/game/walk.ts";

const OLD = ["penghulu", "jengki", "eighteen-seventy", "rindu", "aisyah", "ndut", "jacoeb", "ningrat", "jamu", "kartini"];

describe("the kampung behind Kayutangan", () => {
  it("has a plot for each of the ten old houses, inside the kampung and clear of the lanes", () => {
    for (const name of OLD) expect(LOTS.some((lot) => lot.name === name)).toBe(true);
    for (const { points } of LOTS) {
      for (const p of points) {
        expect(inKampung(p.x, p.z)).toBe(true);
        expect(roadDistance(p.x, p.z)).toBeGreaterThan(-0.05);
      }
    }
  });

  it("can be walked from end to end", () => {
    const walls = planWalls();
    for (const { points } of LANES) points.slice(1).forEach((b, i) => expect(clearWay(points[i]!, b, walls, 0.6)).toBe(1));
  });

  it("leaves none of the made-up houses of the town between its own", () => {
    expect(planTown().buildings.filter((b) => inKampung(b.x, b.z))).toEqual([]);
  });

  it("leaves room to pass the neighbours", () => {
    const { posts } = planKayutangan(planTown().blocked);
    for (const { x, z, ux, uz, half } of alongLanes(1)) {
      const near = posts.filter((p) => Math.hypot(p.x - x, p.z - z) < 1.6);
      const free = Array.from({ length: 21 }, (_, k) => (k / 10 - 1) * (half - 0.3)).some((s) => near.every((p) => Math.hypot(p.x - (x - uz * s), p.z - (z + ux * s)) > p.radius + 0.3));
      expect(free).toBe(true);
    }
    expect(neighbours().length).toBeGreaterThan(10);
  });
});
