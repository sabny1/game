// The light in the clothes shop, also for the player, who takes the street's light inside otherwise.
import * as THREE from "three";
import { DISTRO, ROOM } from "./distro.ts";
import { onLight } from "./light.ts";
import { createRooms } from "./rooms.ts";

export const place = { value: new THREE.Vector4(DISTRO.x, DISTRO.z, Math.cos(DISTRO.facing), Math.sin(DISTRO.facing)) };
const lamp = { value: 0.6 };
onLight((lamps) => void (lamp.value = 0.56 + lamps * 0.4));
/** Lamps as they hang in the model, by scripts/blender/distro.py. */
export const inShop = createRooms(
  place,
  lamp,
  `abs(p.x) > ${ROOM.side} || p.z > ${ROOM.front.toFixed(1)} || p.z < ${ROOM.back.toFixed(1)} || p.y > ${ROOM.top} ? 1.0 : -1.0`,
  [
    {
      lamps: [
        [-2.9, 2.75, -2.2, 0.55], [2.9, 2.75, -2.2, 0.55], [-2.9, 2.75, -5.4, 0.55], [2.9, 2.75, -5.4, 0.55],
        [-2.1, 2.6, -8.4, 0.5], [0.3, 2.5, -10.2, 0.75], [2.6, 2.7, -9.6, 0.6], [0, 2.9, -4.4, 0.45],
      ],
      colour: "#ffe7cc",
      bounce: 0.5,
      openings: [[0, 1.8, ROOM.front, 25]],
    },
  ],
);
