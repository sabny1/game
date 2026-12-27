// The light on whoever and whatever moves about at a petrol station: under its roof at night and
// in its shop. Rooms work out light for every spot on a wall; for a person or a car one value
// in the middle of them will do. Everything else keeps the light of the street.
import * as THREE from "three";
import { day } from "./light.ts";
import { MART, stationNear, toStation } from "./stations.ts";
import type { Point } from "./layout.ts";

/** Lamplight, and in w the share of the sky. */
export type Shelter = { value: THREE.Vector4 };
const create = (): Shelter => ({ value: new THREE.Vector4(0, 0, 0, 1) });
export const shelters = { me: create(), car: create(), ride: create() };
/** How strong the lamps in the shop are. Their tubes never go out. */
export const martLamp = { value: 0.6 };

type Lamps = readonly (readonly [x: number, y: number, z: number, power: number])[];
const grid = (xs: number[], zs: number[], y: number, power: number): Lamps => xs.flatMap((x) => zs.map((z) => [x, y, z, power] as const));
export const LAMPS = {
  mart: grid([-7.6, -4.6, -1.6, 1.6], [-6.3, -9.0], MART.top - 0.35, 0.5),
  roof: grid([-5.2, 0, 5.2], [3.0, -1.6], 5.0, 1.05),
  solar: grid([-2.85, 2.85], [-0.2, -3.0], 3.7, 0.62),
};
export const BOUNCE = { mart: 0.85, roof: 0.2, solar: 0.12 };

const goal = new THREE.Vector4();
export function stepShelter({ value }: Shelter, p: Point, dt: number) {
  goal.set(0, 0, 0, 1);
  const s = stationNear(p, 16);
  if (s) {
    const { x, z } = toStation(s, p);
    const shop = s.kind === "petrol" && x > MART.x0 && x < MART.x1 && z > MART.z0 && z < MART.z1;
    const roof = !shop && (s.kind === "petrol" ? Math.abs(x) < 8.3 && z > -4.3 && z < 6.1 : Math.abs(x) < 6.3 && z > -5.1 && z < 2.6);
    if (shop || roof) {
      const which = shop ? "mart" : s.kind === "petrol" ? "roof" : "solar";
      // Seen from chest height, half turned to each lamp.
      const light = LAMPS[which].reduce((sum, [lx, ly, lz, power]) => sum + (power * 5) / ((lx - x) ** 2 + (ly - 1.1) ** 2 + (lz - z) ** 2 + 0.6), BOUNCE[which]) * (shop ? martLamp.value : day.lampsOn.value);
      goal.set(light * 0.93, light * 0.95, light, shop ? 0.3 : 1.5);
    }
  }
  value.lerp(goal, 1 - Math.exp(-dt * 7));
}

/** Makes a material take that light. */
export function sheltered<M extends THREE.MeshStandardMaterial>(material: M, shelter: Shelter = shelters.me): M {
  const [compile, key] = [material.onBeforeCompile, material.customProgramCacheKey()];
  material.onBeforeCompile = (shader, gl) => {
    compile.call(material, shader, gl);
    shader.uniforms.shelter = shelter;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec4 shelter;")
      .replace("#include <lights_fragment_end>", "irradiance = irradiance * shelter.w + shelter.rgb;\nradiance = radiance * min(1.0, shelter.w * 1.3) + shelter.rgb * 0.1;\n#include <lights_fragment_end>");
  };
  material.customProgramCacheKey = () => `${key} sheltered`;
  return material;
}
