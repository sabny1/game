// Single wrapper around the game's character / townsfolk models (Actor.tsx, people.ts, film.ts).
// Animates every mission NPC with full upper-body forward kinematics (zero per-frame allocations):
// - Idle: natural breathing, gentle weight shift, head glance toward nearby player.
// - Talking: body & head turn toward player, expressive hand/forearm gestures, torso emphasis & weight shift.
// - Listening (player picking a choice): attentive posture, relaxed arms, gentle head nods.
// - Handover: clear forward arm reach + lean when handing over parts, thermos, or deliveries.
import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef } from "react";
import * as THREE from "three";
import { Actor } from "../game/Actor.tsx";
import { BONES, REST } from "../game/body.ts";
import { createSkeleton } from "../game/film.ts";
import { CURB_HEIGHT } from "../game/layout.ts";
import { whereabouts } from "../game/world.ts";
import { useMissions } from "./store.ts";

const IDX_HIPS = BONES.indexOf("hips");
const IDX_SPINE = BONES.indexOf("spine");
const IDX_CHEST = BONES.indexOf("chest");
const IDX_HEAD = BONES.indexOf("head");
const IDX_ARM_R = BONES.indexOf("upperArmR");
const IDX_FORE_R = BONES.indexOf("foreArmR");
const IDX_ARM_L = BONES.indexOf("upperArmL");
const IDX_FORE_L = BONES.indexOf("foreArmL");

const SHOW_DISTANCE = 120;
const LOOK_DISTANCE = 11;

export interface MissionNpcProps {
  /** Model name from LOOKS in src/game/crowd.ts (e.g. "slamet", "raka", "sari", "bima", "wati", "yati"). */
  who: string;
  colour: string;
  x: number;
  z: number;
  /** Facing angle in radians (same convention as game: 0 faces -z). */
  facing: number;
  /** Subtle ground ring when this NPC is active for the current step. */
  beacon?: boolean;
  beaconColour?: string;
  /** Optional height offset above CURB_HEIGHT (default 0). */
  lift?: number;
}

const restVec = (idx: number) => new THREE.Vector3(...REST[idx]!);
const OFF_SPINE = restVec(IDX_SPINE).sub(restVec(IDX_HIPS));
const OFF_CHEST = restVec(IDX_CHEST).sub(restVec(IDX_SPINE));
const OFF_HEAD = restVec(IDX_HEAD).sub(restVec(IDX_CHEST));
const OFF_ARM_R = restVec(IDX_ARM_R).sub(restVec(IDX_CHEST));
const OFF_FORE_R = restVec(IDX_FORE_R).sub(restVec(IDX_ARM_R));
const OFF_ARM_L = restVec(IDX_ARM_L).sub(restVec(IDX_CHEST));
const OFF_FORE_L = restVec(IDX_FORE_L).sub(restVec(IDX_ARM_L));

function shortestAngle(a: number, b: number) {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}

function NpcBody({ who, colour, x, z, facing, beacon = false, beaconColour = "#ffb627", lift = 0 }: MissionNpcProps) {
  const group = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const skeleton = useMemo(() => createSkeleton(), []);
  const phase = useMemo(() => Math.abs(x * 0.17 + z * 0.31) % 6.28, [x, z]);

  // Pre-allocated scratch math objects (zero allocations inside useFrame!)
  const scratch = useRef({
    yaw: facing,
    talkBlend: 0,
    listenBlend: 0,
    handoverBlend: 0,
    euler: new THREE.Euler(0, 0, 0, "YXZ"),
    qHips: new THREE.Quaternion(),
    qSpine: new THREE.Quaternion(),
    qChest: new THREE.Quaternion(),
    qHead: new THREE.Quaternion(),
    qArmR: new THREE.Quaternion(),
    qForeR: new THREE.Quaternion(),
    qArmL: new THREE.Quaternion(),
    qForeL: new THREE.Quaternion(),
    qTmp: new THREE.Quaternion(),
    vTmp: new THREE.Vector3(),
  });

  useFrame(({ clock }, delta) => {
    const g = group.current;
    if (!g) return;
    const dt = Math.min(delta, 0.05);
    const me = whereabouts();
    const dx = me.x - x;
    const dz = me.z - z;
    const dist = Math.hypot(dx, dz);
    const visible = dist < SHOW_DISTANCE;
    if (g.visible !== visible) g.visible = visible;
    if (!visible) return;

    const s = scratch.current;
    const t = clock.elapsedTime + phase;
    const ms = useMissions.getState();
    const dlg = ms.dialog;
    const ho = ms.handover;

    // Determine whether THIS NPC is currently talking, listening (at choices), or handing over an item
    const isThisDialog =
      Boolean(dlg) &&
      (dlg!.npcPos
        ? Math.hypot(dlg!.npcPos.x - x, dlg!.npcPos.z - z) < 2.2
        : dist < 6.5);
    const atChoices =
      isThisDialog &&
      Boolean(dlg?.choices && dlg.choices.length > 0 && dlg.index === dlg.lines.length - 1);
    const isTalking = isThisDialog && !atChoices;
    const isListening = isThisDialog && atChoices;
    const isHandover =
      Boolean(ho) &&
      performance.now() < ho!.until &&
      Math.hypot(ho!.x - x, ho!.z - z) < 2.4;

    const smooth = 1 - Math.exp(-dt * 7.5);
    s.talkBlend += ((isTalking ? 1 : 0) - s.talkBlend) * smooth;
    s.listenBlend += ((isListening ? 1 : 0) - s.listenBlend) * smooth;
    s.handoverBlend += ((isHandover ? 1 : 0) - s.handoverBlend) * (1 - Math.exp(-dt * 9.0));

    // Smoothly turn entire body to face player while conversing or handing over
    const engage = Math.max(s.talkBlend, s.listenBlend, s.handoverBlend);
    const toPlayer = dist > 0.25 ? Math.atan2(-dx, -dz) : facing;
    const wantYaw = engage > 0.05 ? toPlayer : facing;
    s.yaw += shortestAngle(s.yaw, wantYaw) * (1 - Math.exp(-dt * 6.5));
    g.rotation.y = s.yaw;

    // Breathing & conversational weight shift
    const breath = Math.sin(t * 2.0);
    const sway = Math.sin(t * 0.95) * (0.012 + 0.016 * engage);
    const talkCadence = Math.sin(t * 4.4);
    const talkAlt = Math.sin(t * 3.1 + 1.1);
    const listenNod = Math.sin(t * 3.6) * s.listenBlend;

    // Game local axes: +x right, +y up, -z forward.
    // Right-hand rule around +x: NEGATIVE X pitches +y forward toward -z; POSITIVE X swings hanging arm (-y) forward toward -z!
    const hipsX = -0.02 * s.talkBlend - 0.05 * s.handoverBlend;
    const hipsZ = -0.025 * Math.sin(t * 0.95) * (0.4 + engage);
    const hipsY = 0.04 * Math.sin(t * 1.6) * s.talkBlend;

    const spineX = -0.04 * s.talkBlend - 0.07 * s.handoverBlend - 0.02 * s.listenBlend;
    const chestX = -0.02 * breath - 0.03 * s.talkBlend - 0.04 * s.handoverBlend;
    const chestY = 0.07 * talkAlt * s.talkBlend;

    // Head looks directly at player with subtle conversational tilt & listening nods
    let headYaw = Math.sin(t * 0.7) * 0.12 * (1 - engage);
    if (dist < LOOK_DISTANCE && dist > 0.3) {
      const rel = shortestAngle(s.yaw, toPlayer);
      headYaw = THREE.MathUtils.clamp(rel, -0.7, 0.7);
    }
    const headPitch = -0.03 * breath - 0.09 * listenNod - 0.04 * talkCadence * s.talkBlend;
    const headRoll = 0.06 * talkAlt * s.talkBlend + 0.04 * s.listenBlend;

    // Right arm & forearm: talking gesture, relaxed listening, or clear item handover reach!
    // Positive X swings hanging arm (-y) forward toward -z; negative Z abducts right arm outward (+x).
    const rArmPitch =
      0.04 * Math.sin(t * 1.4) +
      (0.46 + 0.24 * talkCadence) * s.talkBlend +
      0.16 * s.listenBlend +
      0.92 * s.handoverBlend;
    const rArmRoll = -0.06 - 0.14 * s.talkBlend - 0.08 * s.handoverBlend;
    const rArmYaw = 0.12 * s.talkBlend;
    const rForePitch =
      0.14 +
      (0.76 + 0.28 * talkAlt) * s.talkBlend +
      0.28 * s.listenBlend +
      0.42 * s.handoverBlend;

    // Left arm & forearm: counter-gestures while talking so body feels balanced and alive
    const lArmPitch =
      -0.04 * Math.sin(t * 1.4) +
      (0.32 - 0.20 * talkAlt) * s.talkBlend +
      0.14 * s.listenBlend +
      0.22 * s.handoverBlend;
    const lArmRoll = 0.06 + 0.12 * s.talkBlend;
    const lArmYaw = -0.10 * s.talkBlend;
    const lForePitch =
      0.14 +
      (0.62 - 0.22 * talkCadence) * s.talkBlend +
      0.24 * s.listenBlend +
      0.34 * s.handoverBlend;

    // Build flat model-space bone transforms via forward kinematics (matches Actor.tsx createSkeleton())
    const bHips = skeleton.bones[IDX_HIPS]!;
    const bSpine = skeleton.bones[IDX_SPINE]!;
    const bChest = skeleton.bones[IDX_CHEST]!;
    const bHead = skeleton.bones[IDX_HEAD]!;
    const bArmR = skeleton.bones[IDX_ARM_R]!;
    const bForeR = skeleton.bones[IDX_FORE_R]!;
    const bArmL = skeleton.bones[IDX_ARM_L]!;
    const bForeL = skeleton.bones[IDX_FORE_L]!;

    bHips.position.set(REST[IDX_HIPS]![0] + sway, REST[IDX_HIPS]![1] + 0.004 * breath, REST[IDX_HIPS]![2]);
    s.euler.set(hipsX, hipsY, hipsZ);
    s.qHips.setFromEuler(s.euler);
    bHips.quaternion.copy(s.qHips);

    s.euler.set(spineX, 0, -hipsZ * 0.6);
    s.qTmp.setFromEuler(s.euler);
    s.qSpine.copy(s.qHips).multiply(s.qTmp);
    bSpine.position.copy(OFF_SPINE).applyQuaternion(s.qHips).add(bHips.position);
    bSpine.quaternion.copy(s.qSpine);

    s.euler.set(chestX, chestY, 0);
    s.qTmp.setFromEuler(s.euler);
    s.qChest.copy(s.qSpine).multiply(s.qTmp);
    bChest.position.copy(OFF_CHEST).applyQuaternion(s.qSpine).add(bSpine.position);
    bChest.quaternion.copy(s.qChest);

    s.euler.set(headPitch, headYaw, headRoll);
    s.qTmp.setFromEuler(s.euler);
    s.qHead.copy(s.qChest).multiply(s.qTmp);
    bHead.position.copy(OFF_HEAD).applyQuaternion(s.qChest).add(bChest.position);
    bHead.quaternion.copy(s.qHead);

    // Right arm chain
    s.euler.set(rArmPitch, rArmYaw, rArmRoll);
    s.qTmp.setFromEuler(s.euler);
    s.qArmR.copy(s.qChest).multiply(s.qTmp);
    bArmR.position.copy(OFF_ARM_R).applyQuaternion(s.qChest).add(bChest.position);
    bArmR.quaternion.copy(s.qArmR);

    s.euler.set(rForePitch, 0.12 * s.talkBlend, 0);
    s.qTmp.setFromEuler(s.euler);
    s.qForeR.copy(s.qArmR).multiply(s.qTmp);
    bForeR.position.copy(OFF_FORE_R).applyQuaternion(s.qArmR).add(bArmR.position);
    bForeR.quaternion.copy(s.qForeR);

    // Left arm chain
    s.euler.set(lArmPitch, lArmYaw, lArmRoll);
    s.qTmp.setFromEuler(s.euler);
    s.qArmL.copy(s.qChest).multiply(s.qTmp);
    bArmL.position.copy(OFF_ARM_L).applyQuaternion(s.qChest).add(bChest.position);
    bArmL.quaternion.copy(s.qArmL);

    s.euler.set(lForePitch, -0.10 * s.talkBlend, 0);
    s.qTmp.setFromEuler(s.euler);
    s.qForeL.copy(s.qArmL).multiply(s.qTmp);
    bForeL.position.copy(OFF_FORE_L).applyQuaternion(s.qArmL).add(bArmL.position);
    bForeL.quaternion.copy(s.qForeL);

    if (ring.current && beacon) {
      const sc = 1 + Math.sin(t * 3.2) * 0.08;
      ring.current.scale.set(sc, sc, 1);
    }
  });

  return (
    <group ref={group} position={[x, CURB_HEIGHT + lift, z]} rotation={[0, facing, 0]}>
      <Actor who={who} skeleton={skeleton} colour={colour} />
      {beacon && (
        <mesh ref={ring} position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.58, 0.74, 24]} />
          <meshBasicMaterial color={beaconColour} transparent opacity={0.85} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/** Safe Suspense-wrapped mission NPC using the city's townsfolk models. */
export function MissionNpc(props: MissionNpcProps) {
  return (
    <Suspense fallback={null}>
      <NpcBody {...props} />
    </Suspense>
  );
}
