// Short scenes that tell a part of a story. While one runs it holds the camera, and may hold
// the player's body too. Player.tsx and Actor.tsx draw whatever the bones are given here.
import * as THREE from "three";
import { type Body, BONES, HANDS, HANDS_REST, REST } from "./body.ts";
import { live, standUp, stopKeys, useWorld } from "./world.ts";

export interface Film {
  /** Every picture, after everything else: put the camera where it belongs. It may change `fov` as well. */
  shoot(camera: THREE.PerspectiveCamera, dt: number): void;
  /** Every picture, before `shoot`: may overwrite `root`, `places` and `turns` of the player. */
  act?(body: Body, dt: number): void;
  /** False leaves the player out of the picture. */
  player?: boolean;
}

/** Begins a scene. Only on foot, outside of menus; says whether it began. */
export function startFilm(film: Film): boolean {
  const { mode, mapOpen, away, travelling } = useWorld.getState();
  if (mode !== "walking" || mapOpen || away || travelling || live.board || live.film) return false;
  stopKeys();
  standUp();
  Object.assign(live.walker, { vx: 0, vz: 0 });
  live.film = film;
  useWorld.setState({ filming: true, settingsOpen: false });
  return true;
}

/** Gives the camera and the keys back. The player stands where live.walker is. */
export function endFilm() {
  if (!live.film) return;
  live.film = null;
  live.body.own.fresh = true;
  useWorld.setState({ filming: false });
}

/** Bones side by side instead of one hanging from another, each with its place in the model. `hands` adds palms and fingers. */
export function createSkeleton(hands = false) {
  const rest = hands ? [...REST, ...HANDS_REST] : REST;
  const bones = rest.map((place, i) => {
    const bone = new THREE.Bone();
    bone.name = [...BONES, ...HANDS][i]!;
    bone.position.set(...place);
    return bone;
  });
  const inverses = rest.map(([x, y, z]) => new THREE.Matrix4().makeTranslation(-x, -y, -z));
  return new THREE.Skeleton(bones, inverses);
}

/**
 * Takes the moves of an armature from a file, with bones named as in BONES hanging from each
 * other in any way, and lays them out flat. Call it while `armature` still stands at rest;
 * then, after each step of its AnimationMixer, call what it returns.
 */
export function readArmature(armature: THREE.Object3D) {
  const joints = BONES.map((name) => {
    const joint = armature.getObjectByName(name);
    if (!joint) throw new Error(`The armature has no bone called ${name}`);
    return joint;
  });
  const [toModel, at, size, now] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Vector3(), new THREE.Quaternion()];
  const look = (joint: THREE.Object3D, place: THREE.Vector3, turn: THREE.Quaternion) => at.multiplyMatrices(toModel, joint.matrixWorld).decompose(place, turn, size);
  const start = () => {
    armature.updateMatrixWorld(true);
    toModel.copy(armature.matrixWorld).invert();
  };
  start();
  // Bones in a file point along their own length even at rest; ours do not.
  const rest = joints.map((joint) => {
    const turn = new THREE.Quaternion();
    look(joint, new THREE.Vector3(), turn);
    return turn.invert();
  });
  return (places: readonly THREE.Vector3[], turns: readonly THREE.Quaternion[]) => {
    start();
    joints.forEach((joint, i) => {
      look(joint, places[i]!, now);
      turns[i]!.multiplyQuaternions(now, rest[i]!);
    });
  };
}
