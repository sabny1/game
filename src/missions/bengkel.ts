// Workshop layout, coordinate transforms, collision boxes for live.placed,
// and state bridge for the upcoming workshop model built by the game agent.
import { useEffect } from "react";
import { type Point, roadDistance } from "../game/layout.ts";
import type { Obstacle } from "../game/ride.ts";
import { live } from "../game/world.ts";
import type { MissionState } from "./engine.ts";
import { WORKSHOP_SITE, WORKSHOP_STYLES, type WorkshopStyle } from "./quests.ts";

const COS = Math.cos(WORKSHOP_SITE.facing);
const SIN = Math.sin(WORKSHOP_SITE.facing);

/**
 * Converts workshop-local metres (origin at front-wall center, +x right, +z towards street)
 * into Malang world coordinates.
 */
export function fromWorkshop(lx: number, lz: number): Point {
  return {
    x: +(WORKSHOP_SITE.x + COS * lx + SIN * lz).toFixed(2),
    z: +(WORKSHOP_SITE.z - SIN * lx + COS * lz).toFixed(2),
  };
}

/** Metres of forecourt between the hall and the street, more than when the scenes were staged. */
export const STREET = (() => {
  let z = 5;
  for (; z < 20; z += 0.05) {
    const p = fromWorkshop(2.1, z);
    if (roadDistance(p.x, p.z) < 0) break;
  }
  return z - 6.75;
})();
/** The middle of Jalan Kawi in front of the door: start and finish of the race. */
export const START: Point = fromWorkshop(2.1, 13.15 + STREET);

/** Converts a workshop-local heading (0 faces -z into bay; PI faces +z towards street) to world heading. */
export const workshopHeading = (localHeading: number) => WORKSHOP_SITE.facing + localHeading;

/**
 * Collision walls registered into `live.placed` so the player cannot walk/drive through walls,
 * while both 3.3m rolling-door bays (lx -5.0..-1.7 and -1.2..2.1) stay open to walk in and out.
 */
export function workshopObstacles(doorsClosed: boolean): Obstacle[] {
  const box = (x0: number, z0: number, x1: number, z1: number): Obstacle => ({
    ...fromWorkshop((x0 + x1) / 2, (z0 + z1) / 2),
    heading: WORKSHOP_SITE.facing,
    halfWidth: Math.abs(x1 - x0) / 2,
    halfLength: Math.abs(z1 - z0) / 2,
  });

  const walls: Obstacle[] = [
    // Back wall (lx: -5.5..5.5, lz: -9.0..-8.72)
    box(-5.5, -9.0, 5.5, -8.72),
    // Left wall (lx: -5.5..-5.22, lz: -9.0..0.0)
    box(-5.5, -9.0, -5.22, 0.0),
    // Right wall (lx: 5.22..5.5, lz: -9.0..0.0)
    box(5.22, -9.0, 5.5, 0.0),
    // Front wall right office section (lx: 2.1..5.5, lz: -0.26..0.02)
    box(2.1, -0.26, 5.5, 0.02),
    // Center pier between Door A and Door B (lx: -1.7..-1.2, lz: -0.26..0.02)
    box(-1.7, -0.26, -1.2, 0.02),
    // Left corner pier (lx: -5.5..-5.0, lz: -0.26..0.02)
    box(-5.5, -0.26, -5.0, 0.02),
  ];

  // Before reopening, Door B is shut; Door A stays half-closed.
  if (doorsClosed) {
    walls.push(box(-1.2, -0.22, 2.1, -0.06));
  }
  return walls;
}

/** Registers workshop solid walls into `live.placed` and cleans them up on unmount or state change. */
export function useWorkshopCollisions(doorsClosed: boolean) {
  useEffect(() => {
    const boxes = workshopObstacles(doorsClosed);
    for (const b of boxes) live.placed.push(b);
    return () => {
      for (const b of boxes) {
        const idx = live.placed.indexOf(b);
        if (idx >= 0) live.placed.splice(idx, 1);
      }
    };
  }, [doorsClosed]);
}

export interface WorkshopVisualState {
  open: boolean;
  done: boolean;
  style: WorkshopStyle | null;
  neonColour: string;
}

/** Derived visual state ready to pass into the game agent's final workshop model once connected. */
export function getWorkshopVisualState(state: MissionState): WorkshopVisualState {
  const done = state.main.stage === "done" && state.main.style !== null;
  const def = WORKSHOP_STYLES.find((s) => s.id === state.main.style);
  return {
    open: done,
    done,
    style: state.main.style,
    neonColour: def?.neonColour ?? "#ffae2b",
  };
}

/** Key character & prop placements relative to the workshop origin. */
export const WORKSHOP_SPOTS = {
  // Pak Darmo stands under the canopy outside Bay A before reopening (clear of crates z<=1.42), and inside Bay B once open
  ownerBefore: { ...fromWorkshop(-2.9, 2.0), facing: workshopHeading(Math.PI) },
  ownerAfter: { ...fromWorkshop(0.3, -1.8), facing: workshopHeading(Math.PI * 0.92) },
  // Raka stands beside Bay B / test-drive staging area
  mechanicBefore: { ...fromWorkshop(0.8, 1.8), facing: workshopHeading(Math.PI * 1.08) },
  mechanicAfter: { ...fromWorkshop(-3.1, -2.1), facing: workshopHeading(Math.PI * 0.85) },
  // Neighbor Bu Ratna at the right edge of the plot
  neighbor: { ...fromWorkshop(6.2, 2.2), facing: workshopHeading(Math.PI * 1.15) },
  // Project car parked in the front yard (clear of canopy posts, pots, street tree at -1.8, 7.1 and lamp at 5.2, 7.1)
  projectCar: { ...fromWorkshop(1.4, 3.2), heading: workshopHeading(Math.PI * 0.88) },
  // Single neon accent point light (no shadows)
  neonLight: fromWorkshop(-0.6, 1.8),
} as const;
