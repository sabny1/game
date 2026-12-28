// Whoever was half way through the three missions of before The Night Job goes on from there.
import { describe, expect, it, vi } from "vitest";
import { collectPart, createInitialState, getActiveObjective, meetWorkshop, stateToMemoryBits, type MissionState } from "../src/missions/engine.ts";
import { nextPart, type PartId, SPARE_PARTS } from "../src/missions/quests.ts";

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
const IDS: PartId[] = ["manifold", "coilovers", "harness"];
const save = (done: PartId[]): MissionState => done.reduce((s, id) => collectPart(s, id), meetWorkshop(createInitialState()));

describe("progress from before The Night Job", () => {
  for (let mask = 0; mask < 8; mask += 1) {
    const done = IDS.filter((_, i) => mask & (1 << i));
    it(`goes on with ${done.join(" and ") || "nothing"} done`, () => {
      let state = save(done);
      const before = stateToMemoryBits(state);
      const told: PartId[] = [];
      while (state.main.stage === "parts") {
        const next = nextPart(state.main.parts)!;
        expect(getActiveObjective(state).pin?.name).toContain(next.npcName);
        told.push(next.id);
        state = collectPart(state, next.id);
      }
      // What was done stays done, and each of the others is asked for once.
      expect(told).toEqual(IDS.filter((id) => !done.includes(id)));
      expect(state.main.stage).toBe("coffee");
      expect(stateToMemoryBits(state) & before).toBe(before);
    });
  }
  it("keeps the names the old saves and the token know", () => expect(SPARE_PARTS.map((p) => p.id)).toEqual(IDS));
});
