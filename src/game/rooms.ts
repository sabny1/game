// Rooms you can walk into: light that stays between their walls, and the surfaces
// inside them. Used by the player's house and by the coffee shop.
import * as THREE from "three";
import { CURB_HEIGHT } from "./layout.ts";
import { onLight } from "./light.ts";
import { surface } from "./materials.ts";
import { isLowPower } from "./world.ts";

/** Where a building stands: x, z, and the cosine and sine of the way it faces. */
export type Frame = { value: THREE.Vector4 };
export const WARM = "#ffdcae";
export const WHITE = "#f6f9ff";

export interface Room {
  /** GLSL that is true for a spot `p` in this room. The first match counts; leave it out for the rest. */
  where?: string;
  /** Middle of each lamp, and how strong it is. */
  lamps: readonly (readonly [x: number, y: number, z: number, power: number])[];
  colour: string;
  /** Lamplight that walls and ceiling throw back. */
  bounce: number;
  /** Openings that let in the sky: middle, and size in square metres. */
  openings: readonly (readonly [x: number, y: number, z: number, size: number])[];
  /** Its lamps are only on after dark, as street lamps are. */
  dark?: boolean;
  /** GLSL for the share of sky, for a terrace or a yard with lamps of its own. */
  sky?: string;
}

const v3 = (x: number, y: number, z: number) => `vec3(${[x, y, z].map((n) => n.toFixed(2)).join(", ")})`;

/**
 * Light worked out per room, so none of it leaks through a wall: the sky through
 * the windows, the lamps, and what the walls throw back.
 * `outside` is GLSL giving the share of sky where `p` is not in any room, or -1 inside.
 */
let sorts = 0;
export function createRooms(frame: Frame, lamp: { value: number }, outside: string, rooms: readonly Room[]) {
  // Each has a program of its own: the walls and lamps are written into it.
  const sort = ++sorts;
  const ROOMS = /* glsl */ `
    uniform float lamp;
    float through(vec3 p, vec3 n, vec3 at, float size) {
      vec3 gap = at - p;
      float far = dot(gap, gap);
      return size * (0.35 + 0.65 * max(dot(n, gap) / sqrt(far), 0.0)) / (3.2 * far + size * 1.6);
    }
    float bulb(vec3 p, vec3 n, vec3 at) {
      vec3 gap = at - p;
      float far = dot(gap, gap);
      // Soft, because the shade spreads the light.
      return max(dot(n, gap / sqrt(far)) * 0.8 + 0.2, 0.0) * 9.0 / (far + 0.6);
    }
    /** Returns the lamps' light; w is the share of sky that gets in. */
    vec4 roomLight(vec3 p, vec3 n) {
      p += n * 0.07;
      float open = ${outside};
      if (open >= 0.0) return vec4(0.0, 0.0, 0.0, open);
      ${rooms
        .map(({ where, lamps, colour, bounce, openings, dark: late, sky: open }) => {
          const sky = openings.map(([x, y, z, size]) => `through(p, n, ${v3(x, y, z)}, ${size.toFixed(2)})`).join(" + ");
          const light = lamps.map(([x, y, z, power]) => `bulb(p, n, ${v3(x, y, z)}) * ${power.toFixed(2)}`).join(" + ");
          return `${where ? `if (${where}) ` : ""}return vec4(${rgb(colour)} * (${light} + ${bounce.toFixed(2)}) * ${late ? "lampsOn" : "lamp"}, ${open ?? `min(0.85, 0.13 + ${sky})`});`;
        })
        .join("\n      ")}
    }
  `;
  /** Makes a material obey the light of the room it is in. */
  return function inRoom<T extends THREE.MeshStandardMaterial>(material: T): T {
    const before = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, gl) => {
      before(shader, gl);
      Object.assign(shader.uniforms, { frame, lamp });
      // Patterned surfaces already know where the building is.
      const known = shader.fragmentShader.includes("uniform vec4 frame;") ? "" : "uniform vec4 frame;";
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${known}`)
        // After all that light.ts declares.
        .replace("#include <clipping_planes_pars_fragment>", `#include <clipping_planes_pars_fragment>\n${ROOMS}`)
        .replace(
          "#include <lights_fragment_end>",
          /* glsl */ `
          vec3 at = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
          vec3 face = (vec4(normal, 0.0) * viewMatrix).xyz;
          vec2 gap = at.xz - frame.xy;
          vec4 room = roomLight(
            vec3(frame.z * gap.x - frame.w * gap.y, at.y - ${CURB_HEIGHT}, frame.w * gap.x + frame.z * gap.y),
            vec3(frame.z * face.x - frame.w * face.z, face.y, frame.w * face.x + frame.z * face.z));
          irradiance *= room.w;
          radiance *= min(1.0, room.w * 1.4);
          irradiance += room.rgb;
          radiance += room.rgb * 0.12;
          ${isLowPower ? "if (room.w < 0.61) reflectedLight.directDiffuse = reflectedLight.directSpecular = vec3(0.0);" : ""}
          #include <lights_fragment_end>`,
        );
    };
    material.customProgramCacheKey = () => `room ${sort} ${key}`;
    return material;
  };
}

// ---- Surfaces ----

/** Position in the building, so tiles and patterns run along its walls. */
const OWN = /* glsl */ `
  uniform vec4 frame;
  vec3 ownPlace(vec3 p) { vec2 g = p.xz - frame.xy; return vec3(frame.z * g.x - frame.w * g.y, p.y, frame.w * g.x + frame.z * g.y); }
`;
export const rgb = (colour: string) => `vec3(${new THREE.Color(colour).toArray().map((v) => v.toFixed(4)).join(", ")})`;

/** Painted plaster, clean indoors. */
export const painted = (colour: string, wear = 0.3) =>
  surface("plaster", {
    metres: 2.6,
    finish: `diffuseColor.rgb = ${rgb(colour)} * (1.0 + (sampledDiffuseColor.g * 4.13 - 1.0) * ${wear.toFixed(2)}) * (0.95 + broad * 0.2);`,
    settings: { normalScale: new THREE.Vector2(0.22, 0.22) },
  });
export const woven = (frame: Frame, colour: string, pattern = "") =>
  surface("plaster", {
    metres: 0.5,
    header: OWN,
    uniforms: { frame },
    finish: /* glsl */ `
      vec3 own = ownPlace(vWorld);
      vec3 dye = ${rgb(colour)};
      ${pattern}
      // Threads, seen from nearby only.
      vec2 weave = (abs(vFace.y) > 0.6 ? own.xz : vec2(own.x + own.z, own.y)) * 420.0;
      float near = 1.0 - smoothstep(0.6, 2.2, vViewPosition.z);
      diffuseColor.rgb = dye * (0.9 + fine * 0.5) * (1.0 + sin(weave.x) * sin(weave.y) * 0.22 * near);
    `,
    settings: { normalScale: new THREE.Vector2(0.35, 0.35), side: THREE.DoubleSide },
  });
/** Glazed tiles with grout, on floors or on walls. */
export const tiled = (frame: Frame, metres: number, colour: string, vary: number, upright: boolean) =>
  surface("plaster", {
    metres: 1.7,
    header: `${OWN}\nfloat joint;\nfloat chance(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`,
    uniforms: { frame },
    finish: /* glsl */ `
      vec3 own = ownPlace(vWorld);
      vec2 q = ${upright ? "vec2(abs(vFace.x) > 0.7 ? own.z : own.x, own.y - 0.27)" : "own.xz"} / ${metres.toFixed(2)};
      vec2 cut = min(fract(q), 1.0 - fract(q)) * ${metres.toFixed(2)};
      float blur = clamp(vViewPosition.z * 0.0012, 0.0008, 0.02);
      joint = 1.0 - smoothstep(0.0012, 0.0022 + blur, min(cut.x, cut.y));
      // Faint veins, turned differently in every tile.
      float turn = floor(chance(floor(q)) * 4.0) * 1.5708;
      vec2 v = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * vWorld.xz;
      float vein = texture2D(map, v * 0.31 + chance(floor(q))).g * 4.13 - 1.0;
      diffuseColor.rgb = ${rgb(colour)} * (1.0 + vein * ${vary.toFixed(2)} + (chance(floor(q) + 3.0) - 0.5) * 0.05);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.185, 0.16), joint * 0.75 * (1.0 - smoothstep(5.0, 14.0, vViewPosition.z) * 0.6));
    `,
    relief: "normal = nonPerturbedNormal;\nroughnessFactor = mix(0.2, 0.9, joint);",
  });

/** Old red bricks in running bond, never plastered over. */
export const bricks = (frame: Frame) =>
  surface("plaster", {
    metres: 1.3,
    header: `${OWN}\nfloat joint;\nfloat chance(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`,
    uniforms: { frame },
    finish: /* glsl */ `
      vec3 own = ownPlace(vWorld);
      vec2 q = vec2(abs(vFace.x) > 0.7 ? own.z : own.x, own.y) / vec2(0.235, 0.075);
      q.x += 0.5 * mod(floor(q.y), 2.0);
      // Worn edges: the joints wander a little.
      float rough = texture2D(map, own.zy * 1.7 + own.x).g * 4.13 - 1.0;
      vec2 cut = min(fract(q), 1.0 - fract(q)) * vec2(0.235, 0.075) + rough * 0.0035;
      float blur = clamp(vViewPosition.z * 0.0015, 0.002, 0.03);
      joint = 1.0 - smoothstep(0.004, 0.006 + blur, min(cut.x, cut.y));
      float tone = chance(floor(q));
      vec3 clay = mix(vec3(0.3, 0.085, 0.045), vec3(0.47, 0.19, 0.1), tone);
      clay = mix(clay, vec3(0.17, 0.07, 0.05), step(0.88, chance(floor(q) + 7.0)));
      diffuseColor.rgb = mix(clay * (1.0 + rough * 0.5) * (0.8 + broad * 0.9), vec3(0.42, 0.38, 0.32), joint * 0.85);
    `,
    relief: "roughnessFactor = 0.92;",
    settings: { normalScale: new THREE.Vector2(0.7, 0.7) },
  });

/** Chips of marble in cement, ground flat. */
export const terrazzo = () =>
  surface("concrete", {
    metres: 1.2,
    header: "vec2 toss(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }",
    finish: /* glsl */ `
      vec2 q = (abs(vFace.y) > 0.6 ? vWorld.xz : vec2(vWorld.x + vWorld.z, vWorld.y)) * 55.0;
      vec3 stone = vec3(0.6, 0.57, 0.5);
      for (int i = 0; i < 9; i++) {
        vec2 cell = floor(q) + vec2(float(i % 3) - 1.0, float(i / 3) - 1.0);
        vec2 luck = toss(cell);
        float chip = smoothstep(0.42, 0.34, length((q - cell - 0.5 - (luck - 0.5) * 0.7) * vec2(1.0, 0.7 + luck.x)) + (1.0 - luck.y) * 0.22);
        stone = mix(stone, luck.x < 0.3 ? vec3(0.16, 0.14, 0.13) : luck.x < 0.55 ? vec3(0.42, 0.2, 0.12) : vec3(0.8, 0.77, 0.7), chip);
      }
      diffuseColor.rgb = mix(vec3(0.55, 0.51, 0.45), stone, 1.0 - smoothstep(2.5, 9.0, vViewPosition.z)) * (0.85 + broad * 0.5);
    `,
    relief: "normal = nonPerturbedNormal;\nroughnessFactor = 0.22;",
  });

/** A copy of a building with its surfaces on: `covers` by name, and plain ones for the rest. */
export function furnish(scene: THREE.Object3D, covers: Record<string, THREE.Material>, inRoom: <T extends THREE.MeshStandardMaterial>(material: T) => T): THREE.Object3D {
  const made = new Map<string, THREE.Material>();
  const materialOf = (from: THREE.MeshStandardMaterial) => {
    const known = made.get(from.name);
    if (known) return known;
    let material = covers[from.name];
    if (!material) {
      const plain = new THREE.MeshStandardMaterial({ color: from.color, roughness: from.roughness, metalness: from.metalness });
      if (/pane|clear/.test(from.name)) Object.assign(plain, { transparent: true, opacity: from.name === "pane" ? 0.14 : 0.36, depthWrite: false });
      if (/leafy|tin/.test(from.name)) plain.side = THREE.DoubleSide;
      if (from.name === "bulb") {
        plain.emissive.set("#ffd09a");
        onLight((lamps) => (plain.emissiveIntensity = 1.4 + lamps * 4));
      }
      material = inRoom(plain);
    }
    made.set(from.name, material);
    return material;
  };
  const root = scene.clone(true);
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = materialOf(mesh.material as THREE.MeshStandardMaterial);
    mesh.castShadow = !(mesh.material as THREE.Material).transparent;
    mesh.receiveShadow = true;
  });
  return root;
}
