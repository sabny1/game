import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { BONES, REST } from "../src/game/body.ts";
import { createSkeleton, endFilm, readArmature, startFilm } from "../src/game/film.ts";
import { live, startOut, useWorld } from "../src/game/world.ts";

const PARENTS: Record<string, string> = { spine: "hips", chest: "spine", head: "chest", upperArmR: "chest", foreArmR: "upperArmR", upperArmL: "chest", foreArmL: "upperArmL", thighR: "hips", shinR: "thighR", footR: "shinR", toesR: "footR", thighL: "hips", shinL: "thighL", footL: "shinL", toesL: "footL" };

/** As a file from Blender has it: bones hanging from each other, each turned some way at rest. */
function armature() {
  const root = new THREE.Group();
  const spots = Object.fromEntries(BONES.map((name, i) => [name, new THREE.Vector3(...REST[i]!)]));
  const made: Record<string, THREE.Object3D> = {};
  for (const [i, name] of BONES.entries()) {
    const bone = (made[name] = new THREE.Object3D());
    bone.name = name;
    const world = new THREE.Matrix4().compose(spots[name]!, new THREE.Quaternion().setFromEuler(new THREE.Euler(i * 0.7, i * 0.3, -i * 0.5)), new THREE.Vector3(1, 1, 1));
    const parent = made[PARENTS[name] ?? ""] ?? root;
    parent.add(bone);
    root.updateMatrixWorld(true);
    world.premultiply(parent.matrixWorld.clone().invert()).decompose(bone.position, bone.quaternion, bone.scale);
  }
  root.position.set(40, 2, -7);
  root.rotation.y = 1.1;
  return { root, made };
}

describe("scenes", () => {
  it("lay the moves of an armature out flat, whichever way its bones point at rest", () => {
    const { root, made } = armature();
    const read = readArmature(root);
    const { bones } = createSkeleton();
    const [places, turns] = [bones.map((b) => b.position), bones.map((b) => b.quaternion)];
    read(places, turns);
    BONES.forEach((_, i) => {
      expect(places[i]!.distanceTo(new THREE.Vector3(...REST[i]!))).toBeLessThan(1e-5);
      expect(turns[i]!.angleTo(new THREE.Quaternion())).toBeLessThan(1e-3);
    });
    // The right upper arm swings straight forward: the elbow comes up in front, and the lower arm goes along.
    const arm = made.upperArmR!;
    const swing = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    const [own, above] = [new THREE.Quaternion(), new THREE.Quaternion()];
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    root.updateMatrixWorld(true);
    arm.getWorldQuaternion(own);
    arm.parent!.getWorldQuaternion(above);
    arm.quaternion.copy(above.invert().multiply(swing).multiply(own));
    read(places, turns);
    const [shoulder, elbow] = [places[BONES.indexOf("upperArmR")]!, places[BONES.indexOf("foreArmR")]!];
    expect(elbow.z).toBeLessThan(shoulder.z - 0.2);
    expect(turns[BONES.indexOf("foreArmR")]!.angleTo(swing)).toBeLessThan(1e-3);
    expect(turns[BONES.indexOf("chest")]!.angleTo(new THREE.Quaternion())).toBeLessThan(1e-3);
  });

  it("begin on foot only, one at a time, and give everything back", () => {
    startOut();
    const film = { shoot() {} };
    useWorld.setState({ mode: "driving" });
    expect(startFilm(film)).toBe(false);
    useWorld.setState({ mode: "walking" });
    live.controls.gas = true;
    expect(startFilm(film)).toBe(true);
    expect([useWorld.getState().filming, live.controls.gas, startFilm(film)]).toEqual([true, false, false]);
    endFilm();
    expect([useWorld.getState().filming, live.film]).toEqual([false, null]);
  });
});
