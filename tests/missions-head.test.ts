import { Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { FILMS } from "../src/missions/films/catalog.ts";
import { PUPPET } from "../src/missions/films/hands.ts";
import { createStage, stepStage } from "../src/missions/films/stage.ts";

const HEAD = PUPPET.findIndex(({ name }) => name === "head");
const CHEST = PUPPET.findIndex(({ name }) => name === "chest");
const spread = (list: number[]) => {
  const mean = list.reduce((a, b) => a + b, 0) / list.length;
  return Math.sqrt(list.reduce((a, b) => a + (b - mean) ** 2, 0) / list.length);
};

describe("heads", () => {
  // Every picture of the scene: which way a head and a chest look, and how fast that changes.
  const stage = createStage(FILMS["scene-1-shutter"]);
  const seen = new Map<string, { bow: number; yaw: number; roll: number; neck: number; fast: number; talks: boolean; time: number }[]>();
  const was = new Map<string, { turn: Quaternion; cut: number }>();
  while (!stage.done && stage.real < 45) {
    stepStage(stage, 1 / 60);
    for (const [id, actor] of stage.actors) {
      const own = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), actor.body.root.yaw);
      const turn = own.clone().multiply(actor.turns[HEAD]!);
      const f = new Vector3(0, 0, -1).applyQuaternion(turn);
      const before = was.get(id);
      const fast = before && before.cut === actor.snapped ? before.turn.angleTo(turn) * 60 : 0;
      const list = seen.get(id) ?? [];
      list.push({ bow: -Math.asin(f.y), yaw: Math.atan2(-f.x, -f.z), roll: Math.asin(new Vector3(1, 0, 0).applyQuaternion(turn).y), neck: actor.turns[HEAD]!.angleTo(actor.turns[CHEST]!), fast, talks: stage.line?.who === id, time: stage.time });
      seen.set(id, list);
      was.set(id, { turn, cut: actor.snapped });
    }
  }

  it("move while somebody talks, but never like a whip", () => {
    const report: string[] = [];
    for (const id of ["darmo", "galang", "raka"]) {
      const list = seen.get(id)!.filter(({ talks }) => talks);
      const bow = spread(list.map((p) => p.bow));
      const roll = spread(list.map((p) => p.roll));
      const fastest = Math.max(...list.map((p) => p.fast));
      const calm = list.filter((p) => p.fast < 0.05).length / list.length;
      report.push(`${id} bow ${bow.toFixed(3)} roll ${roll.toFixed(3)} fastest ${fastest.toFixed(2)} calm ${calm.toFixed(2)} neck ${Math.max(...list.map((p) => p.neck)).toFixed(2)}`);
      expect(bow, report.join("\n")).toBeGreaterThan(0.03);
      expect(roll, report.join("\n")).toBeGreaterThan(0.015);
      expect(fastest, report.join("\n")).toBeLessThan(4.5);
      expect(calm, report.join("\n")).toBeLessThan(0.3);
    }
    if (process.env.SHOW) expect(report.join("\n")).toBe("");
  });

  it("stay on a neck", () => {
    for (const [id, list] of seen) for (const { neck, time } of list) expect(neck, `${id} ${time}`).toBeLessThan(1.5);
  });
});
