// The two people to choose from have to fit where player.glb fits: same pieces, same size,
// and the arm and leg weights the game's skeleton is worked out from.
import { existsSync, statSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { MeshoptDecoder } from "meshoptimizer";
import { describe, expect, it } from "vitest";

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });

async function measure(name: string) {
  await MeshoptDecoder.ready;
  const document = await io.read(`public/models/${name}.glb`);
  return Object.fromEntries(
    document.getRoot().listNodes().filter((node) => node.getMesh()).map((node) => {
      const primitive = node.getMesh()!.listPrimitives()[0]!;
      const matrix = node.getWorldMatrix();
      const position = primitive.getAttribute("POSITION")!;
      const rig = primitive.getAttribute("TEXCOORD_1")!;
      const low = [Infinity, Infinity, Infinity];
      const high = [-Infinity, -Infinity, -Infinity];
      const most = [0, 0];
      for (let i = 0; i < position.getCount(); i++) {
        const [x, y, z] = position.getElement(i, [0, 0, 0]) as [number, number, number];
        for (let k = 0; k < 3; k++) {
          const at = matrix[k]! * x + matrix[4 + k]! * y + matrix[8 + k]! * z + matrix[12 + k]!;
          low[k] = Math.min(low[k]!, at);
          high[k] = Math.max(high[k]!, at);
        }
        rig.getElement(i, []).forEach((value, k) => (most[k] = Math.max(most[k]!, value)));
      }
      return [node.getName(), { low, high, most, triangles: primitive.getIndices()!.getCount() / 3 }];
    }),
  );
}

describe.each(["player-man", "player-woman"])("%s", (name) => {
  it("has the pieces, the size and the weights of the first player", async () => {
    expect(existsSync(`public/models/${name}.glb`)).toBe(true);
    const [first, own] = await Promise.all([measure("player"), measure(name)]);
    expect(Object.keys(own).sort()).toEqual(["own-bottom", "own-top", "self"]);
    for (const piece of Object.keys(first)) {
      const [a, b] = [first[piece]!, own[piece]!];
      expect(Math.abs(b.high[1]! - a.high[1]!), `${piece} height`).toBeLessThan(0.06);
      expect(Math.abs(b.low[1]! - a.low[1]!), `${piece} foot`).toBeLessThan(0.16);
      expect(b.triangles).toBeLessThan(a.triangles * 1.3);
      a.most.forEach((most, k) => expect(Math.abs(b.most[k]! - most), `${piece} weight ${k}`).toBeLessThan(0.1));
    }
    // The nose, not the back of the head, points along -z.
    expect(-own.self!.low[2]!).toBeGreaterThan(0.08);
    expect(statSync(`public/models/${name}.glb`).size).toBeLessThan(statSync("public/models/player.glb").size * 1.4);
  });
});
