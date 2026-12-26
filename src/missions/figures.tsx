// Single wrapper around the game's character / townsfolk models (Actor.tsx, people.ts, film.ts).
// Keeps mission NPCs isolated from any changes to people.ts / Player.tsx / body.ts.
import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef } from "react";
import * as THREE from "three";
import { Actor } from "../game/Actor.tsx";
import { BONES, REST } from "../game/body.ts";
import { createSkeleton } from "../game/film.ts";
import { CURB_HEIGHT } from "../game/layout.ts";
import { whereabouts } from "../game/world.ts";

const IDX_CHEST = BONES.indexOf("chest");
const IDX_HEAD = BONES.indexOf("head");
const IDX_ARM_R = BONES.indexOf("upperArmR");
const IDX_ARM_L = BONES.indexOf("upperArmL");

const SHOW_DISTANCE = 120;
const LOOK_DISTANCE = 10;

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

function NpcBody({ who, colour, x, z, facing, beacon = false, beaconColour = "#ffb627", lift = 0 }: MissionNpcProps) {
  const group = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const skeleton = useMemo(() => createSkeleton(), []);
  const phase = useMemo(() => Math.abs(x * 0.17 + z * 0.31) % 6.28, [x, z]);
  const euler = useMemo(() => new THREE.Euler(), []);
  const quat = useMemo(() => new THREE.Quaternion(), []);

  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    const me = whereabouts();
    const dx = me.x - x;
    const dz = me.z - z;
    const dist = Math.hypot(dx, dz);
    const visible = dist < SHOW_DISTANCE;
    if (g.visible !== visible) g.visible = visible;
    if (!visible) return;

    const t = clock.elapsedTime + phase;
    const chest = skeleton.bones[IDX_CHEST];
    const head = skeleton.bones[IDX_HEAD];
    const armR = skeleton.bones[IDX_ARM_R];
    const armL = skeleton.bones[IDX_ARM_L];

    if (chest) {
      chest.position.y = REST[IDX_CHEST]![1] + Math.sin(t * 2.1) * 0.006;
    }
    if (armR && armL) {
      const sway = Math.sin(t * 1.4) * 0.035;
      euler.set(sway, 0, 0.06);
      armR.quaternion.setFromEuler(euler);
      euler.set(-sway, 0, -0.06);
      armL.quaternion.setFromEuler(euler);
    }
    if (head) {
      let yaw = Math.sin(t * 0.7) * 0.14;
      if (dist < LOOK_DISTANCE && dist > 0.3) {
        const toPlayer = Math.atan2(-dx, -dz);
        const rel = Math.atan2(Math.sin(toPlayer - facing), Math.cos(toPlayer - facing));
        yaw = THREE.MathUtils.clamp(rel, -0.75, 0.75);
      }
      euler.set(Math.sin(t * 1.1) * 0.03, yaw, 0);
      quat.setFromEuler(euler);
      head.quaternion.slerp(quat, 0.12);
    }
    if (ring.current && beacon) {
      const s = 1 + Math.sin(t * 3.2) * 0.08;
      ring.current.scale.set(s, s, 1);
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
