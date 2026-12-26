import { describe, expect, it } from "vitest";
import { HOME_PLOT } from "../src/game/home.ts";
import { contains, layGround, packSolid, planTown, townGround } from "../src/game/layout.ts";
import { decodeParts, encodeParts, type Part } from "../src/game/tileFormat.ts";

describe("the town on disk", () => {
  it("keeps shapes within a few millimetres", () => {
    const corners = 400;
    const position = Float32Array.from({ length: corners * 3 }, (_, i) => Math.sin(i * 1.7) * (i % 3 === 1 ? 12 : 170) + 900);
    const colour = Uint8Array.from({ length: corners * 4 }, (_, i) => (i * 97) % 256);
    const normal = Int8Array.from({ length: corners * 4 }, (_, i) => ((i * 53) % 255) - 127);
    const index = Uint32Array.from({ length: 900 }, (_, i) => (i * 7919) % corners);
    const part: Part = { layer: "walls", ball: [900, 900, 900, 300], index, columns: { position: { size: 3, unit: false, array: position }, color: { size: 4, unit: true, array: colour }, normal: { size: 4, unit: true, array: normal } } };
    const [back] = decodeParts(encodeParts([part]));
    expect(back!.index).toEqual(index);
    expect(back!.columns.color!.array).toEqual(colour);
    expect(back!.columns.normal!.array).toEqual(normal);
    back!.columns.position!.array.forEach((value, i) => expect(Math.abs(value - position[i]!)).toBeLessThan(0.004));
  });

  it("blocks the same spots as the full plan, and leaves the plot of the house free", () => {
    const town = planTown();
    expect(town.buildings.some(({ points }) => points.some(({ x, z }) => contains(HOME_PLOT, x, z)))).toBe(false);
    layGround(JSON.parse(JSON.stringify(packSolid(town))));
    const ground = townGround();
    expect(ground).not.toBe(town);
    let [blocked, differ] = [0, 0];
    for (let x = -900; x < 1100; x += 7.3) {
      for (let z = -700; z < 1800; z += 7.7) {
        const was = town.solid(x, z, 0.4);
        if (was) blocked++;
        if (was !== ground.solid(x, z, 0.4)) differ++;
      }
    }
    expect(blocked).toBeGreaterThan(5000);
    // Rounding to a centimetre may tip a spot that lies exactly on the edge.
    expect(differ).toBeLessThan(blocked * 0.01);
  });
});
