import { describe, expect, it } from "vitest";
import { inKampung } from "../src/game/kampung.ts";
import { planGardens } from "../src/game/gardens.ts";
import { GATE, planKayutangan } from "../src/game/kayutangan.ts";
import { CROSSINGS, planTown, roadDistance } from "../src/game/layout.ts";

const town = planTown();
const street = planKayutangan(town.blocked);
const gardens = planGardens(town.blocked);

describe("what stands on Kayutangan, round the Tugu and along Jalan Ijen", () => {
  it("never stands on the road", () => {
    // The gate of the kampung spans its own lane.
    const gate = ({ x, z }: { x: number; z: number }) => Math.hypot(x - GATE.x, z - GATE.z) < 2.1;
    for (const post of [...street.posts, ...gardens.posts].filter((p) => !gate(p) && !inKampung(p.x, p.z))) expect(roadDistance(post.x, post.z), `${post.x}, ${post.z}`).toBeGreaterThan(-0.05);
  });
  it("never stands inside something else", () => {
    street.posts.forEach((a, i) => {
      // The two ends of one bench, and the length of the locomotive, belong together.
      for (const b of street.posts.slice(i + 1)) {
        const gap = Math.hypot(a.x - b.x, a.z - b.z);
        const together = a.radius === b.radius && [0.3, 1.35].includes(a.radius);
        if (!together) expect(gap, `${a.x}, ${a.z} and ${b.x}, ${b.z}`).toBeGreaterThan(a.radius + b.radius - 0.12);
      }
    });
    expect(street.things.phone).toHaveLength(1);
  });
  it("leaves the crossings on Kayutangan open", () => {
    for (const post of street.posts) for (const c of CROSSINGS) expect(Math.hypot(post.x - c.x, post.z - c.z)).toBeGreaterThan(post.radius + 1);
  });
  it("has lamps on both sides of Kayutangan, about as many as the city put up", () => {
    expect(street.things.lamp!.length).toBeGreaterThan(90);
    expect(street.things.lamp!.length).toBeLessThan(140);
  });
});
