import { Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { BONES, HANDS_REST, REST } from "../src/game/body.ts";
import { astride, besideOf, CYCLE, lay, layHands, onFoot, type Pose, TURNED } from "../src/ojek/pose.ts";

const at = (name: (typeof BONES)[number]) => BONES.indexOf(name);
const bones = () => ({ places: REST.map(() => new Vector3()), turns: REST.map(() => new Quaternion()) });
const laid = (pose: Pose) => {
  const body = bones();
  lay(body, pose);
  return body;
};
const SADDLE = { high: 0.893, back: 0.28 };
const PARTS = [["thighR", "shinR"], ["shinR", "footR"], ["thighL", "shinL"], ["shinL", "footL"], ["upperArmR", "foreArmR"], ["upperArmL", "foreArmL"], ["spine", "chest"], ["chest", "head"]] as const;
const RESTS = REST.map((p) => new Vector3(...p));
const poses: [string, Pose][] = [
  ...Array.from({ length: 24 }, (_, i): [string, Pose] => [`walk ${i}`, onFoot({ far: (i / 24) * CYCLE, much: 1, time: i, wave: 0, look: 0 })]),
  ...Array.from({ length: 8 }, (_, i): [string, Pose] => [`wait ${i}`, onFoot({ far: 0, much: 0, time: i * 0.7, wave: i / 7, look: 0.3 })]),
  ...Array.from({ length: 41 }, (_, i): [string, Pose] => [`on ${i}`, astride(i / 40, i % 2 ? 1 : -1, SADDLE)]),
];

describe("a body that goes where it should", () => {
  it("keeps every bone as long as it is", () => {
    for (const [name, pose] of poses) {
      const { places } = laid(pose);
      for (const [a, b] of PARTS) expect(places[at(a)]!.distanceTo(places[at(b)]!), `${name} ${a}`).toBeCloseTo(RESTS[at(a)]!.distanceTo(RESTS[at(b)]!), 3);
    }
  });
  it("bends each joint where the skin of it hangs", () => {
    // The next bone hangs from the one before exactly as at rest, turned along.
    for (const [name, pose] of poses) {
      const { places, turns } = laid(pose);
      for (const [a, b] of PARTS.slice(0, 6)) {
        const end = RESTS[at(b)]!.clone().sub(RESTS[at(a)]!).applyQuaternion(turns[at(a)]!).add(places[at(a)]!);
        expect(end.distanceTo(places[at(b)]!), `${name} ${a}`).toBeLessThan(0.002);
      }
    }
  });
  it("reaches the pegs and the rider's waist, and stays above the street", () => {
    for (const [name, pose] of poses) {
      const { places, turns } = laid(pose);
      for (const [i, end] of (["R", "L"] as const).entries()) {
        expect(places[at(`foot${end}`)]!.distanceTo(new Vector3(...pose.feet[i]!)), `${name} foot ${end}`).toBeLessThan(name.startsWith("on") ? 0.08 : 0.03);
        expect(places[at(`foot${end}`)]!.y, name).toBeGreaterThan(0.07);
      }
      const [handPlaces, handTurns] = [HANDS_REST.map(() => new Vector3()), HANDS_REST.map(() => new Quaternion())];
      layHands({ places, turns }, handPlaces, handTurns);
      if (/on (3[4-9]|40)/.test(name)) for (const i of [0, 1]) expect(handPlaces[i * 3]!.distanceTo(new Vector3(...pose.hands[i]!)), `${name} hand ${i}`).toBeLessThan(0.09);
    }
  });
  it("never jumps from one picture to the next", () => {
    let last: Vector3[] | null = null;
    for (let u = 0; u <= 1.0001; u += 1 / 110) {
      const { places } = laid(astride(Math.min(1, u), 1, SADDLE));
      if (last) places.forEach((p, i) => expect(p.distanceTo(last![i]!), `${BONES[i]} at ${u.toFixed(2)}`).toBeLessThan(0.09));
      last = places.map((p) => p.clone());
    }
  });
  it("a foot on the ground does not slide while walking", () => {
    const seen: number[] = [];
    for (let far = 0.02; far < CYCLE * 0.45; far += 0.02) {
      const { feet } = onFoot({ far, much: 1, time: 0, wave: 0, look: 0 });
      seen.push(feet[0][2] - far);
    }
    expect(Math.max(...seen) - Math.min(...seen)).toBeLessThan(0.02);
  });
  it("stands beside the motorbike as the walk there ends", () => {
    const { out, back } = besideOf(SADDLE);
    const on = laid(astride(0, 1, SADDLE));
    const stood = laid(onFoot({ far: 0, much: 0, time: 0, wave: 0, look: 0 }));
    const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), TURNED);
    for (const [i, p] of stood.places.entries()) {
      p.applyQuaternion(turn).add(new Vector3(out, 0, back));
      expect(p.distanceTo(on.places[i]!), BONES[i]).toBeLessThan(0.07);
    }
  });
});
