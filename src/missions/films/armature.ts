// Multi-armature glTF binder for M7 cutscenes.
// Strips GLTFLoader's duplicate-bone numeric suffixes (e.g. `hips_1` -> `hips`) inside each
// armature subtree and matching AnimationClip tracks so `readArmature()` from src/game/film.ts
// works cleanly on every actor in a multi-character GLB with isolated per-actor AnimationMixers.
import * as THREE from "three";
import { BONES } from "../../game/body.ts";
import { readArmature } from "../../game/film.ts";

const BONE_SET = new Set<string>(BONES);
const DUPLICATE_SUFFIX = /^([A-Za-z]+)_(\d+)$/;

/** Strips GLTFLoader's `_1`/`_2` duplicate suffix if the base name is one of the 16 canonical BONES. */
export function canonicalBoneName(name: string): string {
  if (BONE_SET.has(name)) return name;
  const m = DUPLICATE_SUFFIX.exec(name);
  if (m && BONE_SET.has(m[1]!)) return m[1]!;
  return name;
}

/** Normalizes a clip's track node names (e.g. `hips_1.quaternion` -> `hips.quaternion`) on a cloned clip. */
export function normalizeClipForArmature(clip: THREE.AnimationClip): THREE.AnimationClip {
  const cloned = clip.clone();
  for (const track of cloned.tracks) {
    const dot = track.name.indexOf(".");
    if (dot <= 0) continue;
    const nodeName = track.name.slice(0, dot);
    const prop = track.name.slice(dot);
    const clean = canonicalBoneName(nodeName);
    if (clean !== nodeName) track.name = `${clean}${prop}`;
  }
  return cloned;
}

export interface BoundArmature {
  role: string;
  armature: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  action: THREE.AnimationAction | null;
  read: ReturnType<typeof readArmature>;
}

export interface BoundSceneRig {
  actors: Map<string, BoundArmature>;
  shot: THREE.Object3D | null;
  aim: THREE.Object3D | null;
  cameraMixer: THREE.AnimationMixer | null;
  cameraActions: THREE.AnimationAction[];
  dispose(): void;
}

/**
 * Prepares a parsed GLTF scene (containing named armatures `owner`/`mechanic`/`player`/...
 * plus `shot` and `aim` empties) for deterministic time-based playback via `setTime(t)`.
 */
export function bindSceneRig(
  gltfScene: THREE.Object3D,
  animations: readonly THREE.AnimationClip[],
  roles: readonly string[],
  loop = false,
): BoundSceneRig {
  const actors = new Map<string, BoundArmature>();
  const clipByName = new Map<string, THREE.AnimationClip>();
  for (const clip of animations) clipByName.set(clip.name, clip);

  // 1. Normalize bone names per armature subtree BEFORE calling readArmature() at rest pose
  for (const role of roles) {
    const armature = gltfScene.getObjectByName(role);
    if (!armature) continue;

    armature.traverse((obj) => {
      if (obj === armature) return;
      const clean = canonicalBoneName(obj.name);
      if (clean !== obj.name) obj.name = clean;
    });

    // Record rest-pose inverse quaternions while armature is STILL untouched at rest pose!
    const read = readArmature(armature);
    const mixer = new THREE.AnimationMixer(armature);
    const rawClip = clipByName.get(role);
    let action: THREE.AnimationAction | null = null;
    if (rawClip) {
      const normalized = normalizeClipForArmature(rawClip);
      action = mixer.clipAction(normalized);
      action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
      action.clampWhenFinished = !loop;
      action.play();
    }
    actors.set(role, { role, armature, mixer, action, read });
  }

  // 2. Bind `shot` and `aim` camera empties on their own mixer
  const shot = gltfScene.getObjectByName("shot") ?? null;
  const aim = gltfScene.getObjectByName("aim") ?? null;
  let cameraMixer: THREE.AnimationMixer | null = null;
  const cameraActions: THREE.AnimationAction[] = [];
  const shotClip = clipByName.get("shot");
  const aimClip = clipByName.get("aim");
  if ((shot || aim) && (shotClip || aimClip)) {
    cameraMixer = new THREE.AnimationMixer(gltfScene);
    for (const clip of [shotClip, aimClip]) {
      if (!clip) continue;
      const act = cameraMixer.clipAction(clip);
      act.setLoop(THREE.LoopOnce, 1);
      act.clampWhenFinished = true;
      act.play();
      cameraActions.push(act);
    }
  }

  return {
    actors,
    shot,
    aim,
    cameraMixer,
    cameraActions,
    dispose: () => {
      for (const a of actors.values()) a.mixer.stopAllAction();
      cameraMixer?.stopAllAction();
    },
  };
}

/**
 * Evaluates the bound rig at exact timestamp `actorTime` (for characters) and `camTime` (for camera).
 * Unpauses clamped LoopOnce actions before seeking so bidirectional scrubbing (Scene 4) and
 * repeated sampling work identically at 30, 60, and 120 FPS.
 */
export function sampleSceneRig(rig: BoundSceneRig, actorTime: number, camTime: number) {
  for (const actor of rig.actors.values()) {
    if (actor.action) actor.action.paused = false;
    actor.mixer.setTime(actorTime);
  }
  if (rig.cameraMixer) {
    for (const act of rig.cameraActions) act.paused = false;
    rig.cameraMixer.setTime(camTime);
  }
}
