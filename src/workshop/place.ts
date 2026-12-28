// Where the workshop stands, and what of it stops people. plan.json comes from scripts/blender/workshop.py.
import type { Obstacle } from "../game/ride.ts";
import type { Point } from "../game/roads.ts";
import plan from "./plan.json" with { type: "json" };

/** Middle of the front wall. At `facing` 0 the front would look towards +z. */
export const SITE = { x: 186.8, z: 934.5, facing: 0.868 } as const;

const [cos, sin] = [Math.cos(SITE.facing), Math.sin(SITE.facing)];
export const fromSite = (x: number, z: number) => ({ x: SITE.x + cos * x + sin * z, z: SITE.z - sin * x + cos * z });

const toSite = (p: Point): Point => {
  const [dx, dz] = [p.x - SITE.x, p.z - SITE.z];
  return { x: cos * dx - sin * dz, z: sin * dx + cos * dz };
};

/** Asphalt from the doors to the road, where cars pull in and park. `kerb` is where the road begins, and a ramp reaches `ramp` metres into it. */
export const APRON = { x0: -9, x1: 7.4, z0: 0.02, kerb: 14.7, ramp: 1.1, thick: 0.036 } as const;
/** The one street lamp of the yard, at its edge and out of the way of cars. */
export const YARD_LAMP = { ...fromSite(APRON.x1 - 0.2, 12), heading: SITE.facing + Math.PI / 2 };
/** No trees, lamps or poles where cars turn in. */
export const onApron = (p: Point, room = 0) => {
  const { x, z } = toSite(p);
  return x > APRON.x0 - room && x < APRON.x1 + room && z > 0 && z < APRON.kerb + 3;
};
/** Height of the ground there, or null anywhere else. `kerb` is how far the pavement lies above the road. */
export function apronFloor(p: Point, kerb: number): number | null {
  if (Math.abs(p.x - SITE.x) > 20 || Math.abs(p.z - SITE.z) > 20) return null;
  const { x, z } = toSite(p);
  if (x < APRON.x0 || x > APRON.x1 || z < APRON.z0 || z > APRON.kerb + APRON.ramp) return null;
  return (kerb + APRON.thick) * Math.min(1, (APRON.kerb + APRON.ramp - z) / APRON.ramp);
}
/** How far a circle at `p` sticks out of the yard, and the nearest place inside it. It reaches into the road by its own size, or wide cars would stop at a gap between the two. */
export function keepOnApron(p: Point, radius: number) {
  const at = toSite(p);
  const x = Math.max(APRON.x0 + radius, Math.min(APRON.x1 - radius, at.x));
  const z = Math.max(0.4 + radius, Math.min(APRON.kerb + 1.6 + radius, at.z));
  return { over: Math.hypot(x - at.x, z - at.z), spot: fromSite(x, z) };
}

/** The hall with its yard and the tank tower beside it. Nothing else of the town is built or planted here. */
export const WORKSHOP_PLOT = ([[-9, -9.4], [7.4, -9.4], [7.4, 11.3], [-9, 11.3]] as const).map(([x, z]) => fromSite(x, z));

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
