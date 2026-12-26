// Where the workshop stands, and what of it stops people. plan.json comes from scripts/blender/workshop.py.
import type { Obstacle } from "../game/ride.ts";
import plan from "./plan.json" with { type: "json" };

/** Middle of the front wall. At `facing` 0 the front would look towards +z. */
export const SITE = { x: 218.6, z: 908.5, facing: 0.868 } as const;

const [cos, sin] = [Math.cos(SITE.facing), Math.sin(SITE.facing)];
export const fromSite = (x: number, z: number) => ({ x: SITE.x + cos * x + sin * z, z: SITE.z - sin * x + cos * z });

/** The hall with its yard and the tank tower beside it. Nothing else of the town is built or planted here. */
export const WORKSHOP_PLOT = ([[-9, -9.4], [7.4, -9.4], [7.4, 5.4], [-9, 5.4]] as const).map(([x, z]) => fromSite(x, z));

const box = (x0: number, z0: number, x1: number, z1: number): Obstacle => ({
  ...fromSite((x0 + x1) / 2, (z0 + z1) / 2),
  heading: SITE.facing,
  halfWidth: Math.max(0.09, Math.abs(x1 - x0) / 2),
  halfLength: Math.max(0.09, Math.abs(z1 - z0) / 2),
});

/** A shutter that is not two metres up keeps people out. */
export function toObstacles(open: readonly [number, number]): Obstacle[] {
  const shut = plan.bays.filter((_, i) => open[i]! < 0.68).map(([a, b]) => box(a!, -0.12, b!, -0.12));
  return [...plan.walls, ...plan.boxes].map(([x0, z0, x1, z1]) => box(x0!, z0!, x1!, z1!)).concat(shut);
}
