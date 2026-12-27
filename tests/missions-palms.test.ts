import { existsSync } from "node:fs";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { fingersOf, wristOf } from "../src/missions/films/acting.ts";
import { FILMS } from "../src/missions/films/catalog.ts";
import { skinOf } from "../src/missions/films/skin.ts";
import { createStage, settle, stepStage } from "../src/missions/films/stage.ts";
import { say, stepSaying } from "../src/missions/films/voice.ts";
import RECORDED from "../src/missions/films/voices.json";

/** Something like a bonnet: round to the sides, falling to the front, with a slit in it. */
function bonnet() {
  const shape = new THREE.PlaneGeometry(1.96, 2.4, 49, 60).rotateX(-Math.PI / 2).translate(0, 0, -1.1);
  const at = shape.getAttribute("position");
  for (let i = 0; i < at.count; i++) at.setY(i, 0.82 - 0.09 * at.getX(i) ** 2 - 0.05 * (at.getZ(i) + 0.2) ** 2);
  const index = Array.from(shape.index!.array);
  const slit = (i: number) => Math.abs(at.getX(i) - 0.71) < 0.025;
  shape.setIndex(index.filter((_, k) => { const f = k - (k % 3); return !(slit(index[f]!) && slit(index[f + 1]!) && slit(index[f + 2]!)); }));
  return shape;
}

describe("a car under somebody's hands", () => {
  it("is as high as its bodywork, with narrow gaps closed", () => {
    const skin = skinOf(bonnet());
    for (const [x, z] of [[0, -1], [0.71, -1.3], [-0.6, -0.4]] as const) expect(Math.abs(skin(x, z) - (0.82 - 0.09 * x ** 2 - 0.05 * (z + 0.2) ** 2))).toBeLessThan(0.004);
    expect(skin(0, 2)).toBe(0);
  });

  it("carries palms and fingers from the first picture on", () => {
    const stage = createStage(FILMS["scene-2-fitted"]);
    stage.skins.set("mine", skinOf(bonnet()));
    settle(stage);
    const [deep, off, wrists, jolts]: number[][] = [[], [], [], []];
    const last = new Map<string, { at: THREE.Vector3; v: THREE.Vector3 }>();
    while (stage.time < 5.4) {
      stepStage(stage, 1 / 60);
      for (const [who, i] of [["raka", 0], ["raka", 1], ["darmo", 1]] as const) {
        const actor = stage.actors.get(who)!;
        const wrist = wristOf(actor, i, new THREE.Vector3());
        const room = fingersOf(actor, i).map((p) => p.y - stage.skin(p.x, p.z) - 0.0085).filter((_, k) => k % 3);
        deep!.push(-Math.min(...room));
        const was = last.get(who + i);
        const v = was ? wrist.clone().sub(was.at).multiplyScalar(60) : new THREE.Vector3();
        if (was && stage.time > 0.1) jolts!.push(v.distanceTo(was.v) * 60);
        last.set(who + i, { at: wrist, v });
        // Raka's right hand never lifts.
        if (who === "raka" && i === 0) {
          off!.push(Math.max(...room.filter((_, k) => k % 2)));
          wrists!.push(wrist.y - stage.skin(wrist.x, wrist.z));
        }
      }
    }
    const most = (list: number[]) => Math.max(...list);
    const all = JSON.stringify({ deep: most(deep!), off: most(off!), wrist: [Math.min(...wrists!), most(wrists!)], jolt: most(jolts!) });
    expect(most(deep!), all).toBeLessThan(0.007);
    expect(most(off!), all).toBeLessThan(0.012);
    expect(most(wrists!), all).toBeLessThan(0.05);
    expect(most(jolts!), all).toBeLessThan(60);
  });
});

describe("recorded voices", () => {
  const lines = Object.values(FILMS).flatMap(({ id, lines }) => lines.map((line) => ({ id, ...line })));
  it("exist for every line of every scene", () => {
    for (const { text } of lines) {
      const own = (RECORDED as Record<string, { file: string; seconds: number; loud: string }>)[text];
      expect(own, text).toBeTruthy();
      expect(existsSync(`public/missions/voices/${own!.file}.mp3`), own!.file).toBe(true);
      expect(Math.abs(own!.loud.length / 60 - own!.seconds)).toBeLessThan(0.1);
    }
  });
  it("fit into the time their scene has for them", () => {
    for (const { id, text, t, end } of lines) if (/^scene-[2-6]/.test(id) && id !== "scene-4-choose") expect((RECORDED as Record<string, { seconds: number }>)[text]!.seconds, text).toBeLessThan(end - t + 0.45);
  });
  it("follow the clock of the speakers when pictures come late", () => {
    const saying = say(lines[0]!.text, "darmo");
    let now = -0.05;
    saying.clock = () => now;
    stepSaying(saying, 0.016);
    expect(saying.time).toBe(0);
    now = 0.4;
    stepSaying(saying, 0.016);
    expect(saying.time).toBeCloseTo(0.4);
  });
});
