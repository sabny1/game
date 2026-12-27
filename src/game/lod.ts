// Lighter copies of a model for further away, made by scripts/lod.mjs. A copy takes over where the
// edges it moved are smaller than a dot on this screen, so a sharp picture keeps the full shape for
// longer than a coarse one and nobody sees the change.
import * as THREE from "three";

/** How far an edge may have moved in each copy, in metres. The same as in scripts/lod.mjs. */
export const HOUSE_ERRORS = [0.06, 0.22] as const;
export const CAR_ERRORS = [0.009] as const;
export const VEHICLE_ERRORS = [0.012] as const;
/** `dotsPerMetre` of the picture being drawn, for things that have no camera at hand. City.tsx keeps it. */
export const screen = { dots: 1000 };

/** Dots on the screen that one metre covers at one metre from the eye. */
export const dotsPerMetre = (camera: THREE.Camera, height: number) => (height / 2) * camera.projectionMatrix.elements[5]!;

/** Which copy to draw: 0 is the full shape. */
export function lightness(errors: readonly number[], distance: number, dots: number): number {
  let level = 0;
  while (level < errors.length && errors[level]! * dots < distance) level++;
  return level;
}

/** Which mesh of a model something is a copy of, and how light a copy. */
export function copyOf(geometry: THREE.BufferGeometry, name: string): { of: string; lod: number } {
  const { of = name, lod = 0 } = geometry.userData as { of?: string; lod?: number };
  return { of, lod };
}
