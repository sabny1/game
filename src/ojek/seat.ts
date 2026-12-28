// What everybody on a back seat has in common: how they get on, sit and get off, and their helmet.
import * as THREE from "three";
import { BONES } from "../game/body.ts";
import { groundAt } from "../game/walk.ts";
import { prefersStill } from "../game/world.ts";
import { besideBike, type Figure } from "./play.ts";
import { astride, onFoot, type Saddle } from "./pose.ts";

export const HEAD = BONES.indexOf("head");
/** Middle of the helmet, seen from the bone of the head: as in game/Rides.tsx. */
export const ON_HEAD = new THREE.Vector3(0, 0.157, -0.006);
export const seated = ({ stage }: Figure) => stage === "climbs" || stage === "sits" || stage === "down";
/** The helmet goes on before the first foot leaves the ground. */
export const covered = ({ stage, u }: Figure) => stage === "sits" || ((stage === "climbs" || stage === "down") && u > 0.06);
/** After Rider.tsx has moved the motorbike and the player, and before Finish.tsx draws the picture. */
export const AFTER = 0.5;
type Seat = { x: number; z: number; heading: number };
export const poseOf = (f: Figure, time: number, bike: Seat, floor: number, saddle: Saddle, speed: number) =>
  seated(f)
    ? astride(f.u, f.side, saddle, { floor: groundAt(besideBike(bike, saddle, f.side)) - floor, bump: prefersStill ? 0 : Math.sin(time * 9) * 0.0025 * Math.min(1, speed / 6), look: Math.sin(time * 0.5) * 0.35 * (f.u < 1 ? 0 : 1) })
    : onFoot({ far: f.far, much: f.much, time, wave: f.wave, look: Math.sin(time * 0.7) * 0.3 * (1 - f.much) });
