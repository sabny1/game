import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { FILMS } from "../src/missions/films/catalog.ts";
import { lipsOf, LOUD_RATE, soundsOf, VOWELS } from "../src/missions/films/lips.ts";
import { cutMouth, moved } from "../src/missions/films/mouth.ts";
import { createStage, stepStage } from "../src/missions/films/stage.ts";
import { say, stepSaying } from "../src/missions/films/voice.ts";

const TEXT = "Nice museum, old man! Malam Roda Teduh is for cars that actually run.";

/** The front of a head: large flat pieces, bent like a face. */
function face() {
  const shape = new THREE.PlaneGeometry(0.12, 0.16, 9, 11);
  const at = shape.getAttribute("position");
  for (let i = 0; i < at.count; i++) at.setXYZ(i, -at.getX(i), at.getY(i) + 1.525, -(0.088 - 11 * at.getX(i) ** 2));
  return shape;
}

describe("mouths", () => {
  it("cuts the lips apart without leaving a gap while they are shut", () => {
    const whole = face();
    const made = cutMouth(whole)!;
    const area = (shape: THREE.BufferGeometry) => {
      const [at, index] = [shape.getAttribute("position"), shape.index!];
      const [a, b, c] = [0, 0, 0].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
      let sum = 0;
      for (let i = 0; i < index.count; i += 3) sum += new THREE.Triangle(a.fromBufferAttribute(at, index.getX(i)), b.fromBufferAttribute(at, index.getX(i + 1)), c.fromBufferAttribute(at, index.getX(i + 2))).getArea();
      return sum;
    };
    expect(area(made)).toBeCloseTo(area(whole), 6);
    expect(cutMouth(new THREE.BoxGeometry(0.4, 0.5, 0.2).translate(0, 1.1, 0))).toBeNull();
  });

  it("opens in the middle, stays shut at the corners, and tears nowhere else", () => {
    const made = cutMouth(face())!;
    const [at, jaw] = [made.getAttribute("position"), made.getAttribute("jaw")];
    // Corners that are in one spot while it is shut.
    const spots = new Map<string, { x: number; ys: number[] }>();
    for (let i = 0; i < at.count; i++) {
      const p = [at.getX(i), at.getY(i), at.getZ(i)] as const;
      const key = p.map((v) => Math.round(v * 2e5)).join();
      const spot = spots.get(key) ?? { x: p[0], ys: [] };
      spot.ys.push(moved(p, [0, 1, 2, 3].map((k) => jaw.getComponent(i, k)), 1, 0)[1]);
      spots.set(key, spot);
    }
    let [middle, corner, elsewhere] = [0, 0, 0];
    for (const { x, ys } of spots.values()) {
      const gap = Math.max(...ys) - Math.min(...ys);
      if (Math.abs(x) < 0.004) middle = Math.max(middle, gap);
      else if (Math.abs(x) > 0.0224) corner = Math.max(corner, gap);
      if (Math.abs(x) > 0.024) elsewhere = Math.max(elsewhere, gap);
    }
    expect(middle).toBeGreaterThan(0.012);
    expect(middle).toBeLessThan(0.024);
    expect(corner).toBeLessThan(0.001);
    expect(elsewhere).toBeLessThan(1e-5);
  });

  it("shuts for m, b and p, is round for oo and wide for ee", () => {
    expect(soundsOf("mama").map(({ open }) => open > 0.3)).toEqual([false, true, false, true]);
    expect(soundsOf("moon")[1]!.wide).toBeLessThan(-0.5);
    expect(soundsOf("seen")[1]!.wide).toBeGreaterThan(0.5);
    expect(soundsOf("...")).toEqual([]);
    // The five vowels are far enough apart to be told from each other.
    const all = Object.values(VOWELS);
    all.forEach((one, i) => all.slice(i + 1).forEach((other) => expect(Math.hypot(one.open - other.open, (one.wide - other.wide) / 2)).toBeGreaterThan(0.25)));
  });

  it("follows the sound: shut in a silence, open when it is loud", () => {
    const saying = say(TEXT, "galang", "teasing");
    saying.seconds = 3;
    // Loud, half a second of nothing, loud.
    saying.loud = Array.from({ length: 3 * LOUD_RATE }, (_, i) => (i > 70 && i < 100 ? 0 : 0.9));
    const seen: { t: number; open: number }[] = [];
    while (saying.time < 2.95) {
      stepSaying(saying, 1 / 60);
      seen.push({ t: saying.time, open: lipsOf(saying).open });
    }
    expect(Math.max(...seen.filter(({ t }) => t > 1.25 && t < 1.6).map(({ open }) => open))).toBe(0);
    const talks = seen.filter(({ t }) => t < 1.1);
    expect(Math.max(...talks.map(({ open }) => open))).toBeGreaterThan(0.5);
    // It goes up and down all the time, a few times a second.
    let turns = 0;
    talks.forEach(({ open }, i) => i && open > 0.3 !== talks[i - 1]!.open > 0.3 && turns++);
    expect(turns).toBeGreaterThan(4);
  });

  it("moves only the mouth of whoever talks, and shuts it afterwards", () => {
    const stage = createStage(FILMS["scene-1-shutter"]);
    const most: Record<string, number> = {};
    let jump = 0;
    let was = 0;
    while (!stage.done && stage.real < 40) {
      stepStage(stage, 1 / 60);
      for (const [id, { lips }] of stage.actors) {
        const talks = stage.line?.who === id;
        if (talks) most[id] = Math.max(most[id] ?? 0, lips.open);
        else if (!stage.line) expect(lips.open).toBeLessThan(0.75);
      }
      const { open } = stage.actors.get("darmo")!.lips;
      jump = Math.max(jump, Math.abs(open - was));
      was = open;
    }
    for (const id of ["darmo", "galang", "raka"]) expect(most[id], id).toBeGreaterThan(0.45);
    expect(most.player).toBeUndefined();
    // Even a quick mouth takes a few pictures to open.
    expect(jump).toBeLessThan(0.36);
    for (const { lips } of stage.actors.values()) expect(lips.open).toBeLessThan(0.1);
  });
});
