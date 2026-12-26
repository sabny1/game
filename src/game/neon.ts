// The town after dark: warm light under balconies and ledges, coloured tubes along
// roofs and corners, and strings of bulbs in the palms. All of it is one mesh per
// map square, which simply disappears by day.
import * as THREE from "three";
import { streetBeside } from "./buildings.ts";
import { type Building, CURB_HEIGHT, FLOOR_HEIGHT, type Point } from "./layout.ts";
import { onLight } from "./light.ts";
import { Solids } from "./solids.ts";

const WARM = "#ff8a2a";
export const TUBES = ["#ff2d8e", "#19d3ff", "#8a4dff", "#ff5a1f", "#2f7bff", "#ff2d8e", "#19d3ff"];

/** The colour of a building's tubes, or nothing for those that keep to warm light. */
export const tubeOf = (b: Building): string | undefined => (streetBeside(b).heritage ? undefined : b.style === "shop" || b.sign % 100 < 70 ? TUBES[b.colour % TUBES.length] : undefined);

/** Newer buildings show off at night, most of them. */
export const lit = (b: Building) => ((b.style === "modern" || b.style === "tower") && b.colour % 7 !== 0) || (b.style === "shop" && b.colour % 5 < 2);

export function planNeon(buildings: readonly Building[], palms: readonly Point[]) {
  const glow = new Solids();
  for (const b of buildings) {
    if (!lit(b)) continue;
    const old = b.style === "shop";
    const h = b.floors * FLOOR_HEIGHT;
    const tube = tubeOf(b);
    for (const wall of b.walls) {
      if (wall.role !== 2 || wall.hidden >= b.floors || wall.length < 3) continue;
      const w = wall.length - 0.3;
      glow.at({ x: (wall.ax + wall.bx) / 2, y: CURB_HEIGHT, z: (wall.az + wall.bz) / 2, facing: wall.facing });
      if (old) {
        // Shopkeepers run a tube along the canopy, and some a second one above.
        glow.box([w, 0.045, 0.045], [0, FLOOR_HEIGHT - 0.02, 0.2], tube ?? WARM, "b");
        if (b.sign % 2 === 0) glow.box([w, 0.045, 0.045], [0, h - 0.1, 0.2], tube ?? WARM, "b");
        continue;
      }
      // Hidden strips under the ledges, on every floor or only below the roof.
      const every = b.sign % 3 !== 0;
      for (let floor = 1; floor <= b.floors; floor++) {
        if (every || floor === b.floors || floor === 1) glow.box([w, 0.035, 0.05], [0, floor * FLOOR_HEIGHT - 0.17, 0.13], WARM, "");
      }
      if (!tube) continue;
      if (b.sign % 4 === 1) glow.box([wall.length + 0.04, 0.05, 0.05], [0, h + 0.46, 0.2], tube, "");
      if (b.sign % 4 > 1) {
        const side = b.colour % 2 === 0 ? 1 : -1;
        const from = FLOOR_HEIGHT + 0.2;
        const lines = b.sign % 5 === 0 ? 3 : 1;
        for (let k = 0; k < lines; k++) glow.box([0.05, h - from, 0.05], [side * (wall.length / 2 - 0.12 - k * 0.3), (h + from) / 2, 0.44], tube, "");
      }
    }
  }
  // Bulbs wound around the trunks.
  for (const { x, z } of palms) {
    glow.at({ x, y: CURB_HEIGHT, z, facing: 0 });
    for (let k = 0; k < 34; k++) {
      const a = k * 0.95;
      const r = 0.33 - k * 0.003;
      glow.box([0.034, 0.034, 0.034], [Math.cos(a) * r, 0.5 + k * 0.13, Math.sin(a) * r], "#ffa04a", "");
    }
  }
  return glow.build();
}

/** Brighter than white, so Finish.tsx lets it spill, but not so bright that film turns it white. */
export function neonMaterial() {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true });
  // Nobody switches it on before sunset, and then every shop at its own moment.
  onLight((lamps) => (material.visible = lamps > 0.36));
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float lampsOn;\nvarying float vOn;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat turn = 0.36 + 0.5 * fract(sin(dot(floor((position.xz + 3.0) / 7.0), vec2(12.98, 78.23))) * 43758.5);\nvOn = 2.3 * smoothstep(turn, turn + 0.03, lampsOn) * mix(0.6, 1.0, lampsOn);");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vOn;").replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= vOn;");
  };
  return material;
}
