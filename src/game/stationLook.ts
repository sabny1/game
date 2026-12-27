// How the petrol stations and charging points have worn: joints and oil on the floor, tiles,
// rain under every edge. Colours come from the model, marks from where a spot lies in it.
import * as THREE from "three";
import { OWN, SHINE } from "../workshop/materials.ts";
import { surface } from "./materials.ts";
import { createRooms, type Frame, WHITE } from "./rooms.ts";
import { BOUNCE, LAMPS } from "./shelter.ts";
import { MART } from "./stations.ts";
import type { Tank } from "./vehicles.ts";

export type Matter = "yard" | "wall" | "tile" | "polished" | "clean" | "skin" | "glow" | "glass";
const MATTER: [RegExp, Matter][] = [
  [/^concrete/, "yard"], [/^(wall|kerb)$/, "wall"], [/^tile/, "tile"], [/^mart-floor/, "polished"], [/^mart-(wall|ceiling)/, "clean"], [/^(headlight|tube)/, "glow"], [/^(pane|window)$/, "glass"],
];
export const matterOf = (name: string): Matter => MATTER.find(([pattern]) => pattern.test(name))?.[1] ?? "skin";
/** The fourth channel of the colour. Yard: which kind of station. Walls: kerbs are 1. The rest: roughness, plus 2 for metal, plus 4 for what gets chipped. */
export function wearOf(name: string, from: THREE.MeshStandardMaterial, kind: Tank["kind"]): number {
  const matter = matterOf(name);
  if (matter === "yard") return kind === "petrol" ? 0 : 1;
  if (matter === "glow") return name === "tube" ? 1 : 0;
  if (matter === "wall") return name.startsWith("kerb") ? 1 : 0;
  return Math.min(1, from.roughness) + (from.metalness > 0.25 ? 2 : 0) + (/^(yellow|black|galvanised|tank-red)/.test(name) ? 4 : 0);
}

const YARD = /* glsl */ `
  vec3 own = ownPlace(vWorld);
  vec2 q = own.xz;
  bool pumps = vColor.a < 0.5;
  open_ = pumps ? (abs(q.x) < 7.9 && q.y > -4.3 && q.y < 5.7 ? 0.15 : 1.0) : (abs(q.x) < 5.9 && q.y > -5.1 && q.y < 2.3 ? 0.15 : 1.0);
  float grain = sampledDiffuseColor.g * 4.13;
  float near = 1.0 - smoothstep(6.0, 30.0, vViewPosition.z);
  // Poured in fields, each a little different, brushed across, with filled joints between.
  vec2 size = vec2(3.0, 2.8), cell = floor((q + vec2(1.5, 0.4)) / size);
  vec2 edge = (0.5 - abs(fract((q + vec2(1.5, 0.4)) / size) - 0.5)) * size;
  float seam = 1.0 - smoothstep(0.008, 0.013 + vViewPosition.z * 0.0009, min(edge.x, edge.y));
  vec3 stone = vec3(0.315, 0.305, 0.283) * (0.66 + 0.34 * grain) * (0.8 + 0.38 * cloud(q * 0.55)) * (0.92 + 0.16 * hash(cell));
  stone *= 1.0 - 0.05 * near * step(0.5, soft(vec2(q.x * 95.0, q.y * 2.0)));
  float crack = abs(cloud(q * 0.62 + 5.0) - 0.5);
  float broken = (1.0 - smoothstep(0.0, 0.0028 + vViewPosition.z * 0.0005, crack)) * smoothstep(0.55, 0.64, soft(q * 0.3 + 8.0));
  stone *= 1.0 - 0.62 * max(seam, broken);
  // Where cars stop at the pumps, or stand to charge.
  float lane = pumps ? min(abs(q.y - 3.0), abs(q.y + 1.0)) : 9.0;
  float stops = pumps ? 1.0 - smoothstep(1.2, 5.2, abs(abs(q.x) - 3.85)) : 0.0;
  float drip = 0.0;
  if (pumps) {
    for (int i = 0; i < 4; i++) {
      vec2 at = vec2(i < 2 ? -4.6 : 4.2, i == 0 || i == 3 ? 3.0 : -1.05);
      drip = max(drip, spill(q, at + vec2(0.5, 0.1), vec2(1.35, 0.5)));
      drip = max(drip, 0.8 * spill(q, at + vec2(-1.5, -0.25), vec2(0.5, 0.3)));
    }
  } else for (int i = 0; i < 4; i++) drip = max(drip, 0.45 * spill(q, vec2(-3.9 + 2.6 * float(i), 0.4), vec2(0.4, 0.8)));
  float spots = smoothstep(0.79, 0.85, soft(q * 5.7 + 4.0)) * smoothstep(0.45, 0.62, cloud(q * 0.7 + 2.0)) * (pumps ? 1.0 : 0.4);
  float oil = clamp(drip * (0.35 + 0.95 * cloud(q * 4.3)) + spots * 0.55, 0.0, 1.0);
  stone *= 1.0 - 0.7 * oil;
  float roll = pumps ? 1.0 - smoothstep(0.08, 0.24, abs(lane - 0.76)) : 1.0 - smoothstep(0.08, 0.22, abs(abs(abs(abs(q.x) - 2.6) - 1.3) - 0.76));
  stone *= 1.0 - 0.3 * roll * smoothstep(0.25, 0.65, soft(pumps ? vec2(q.x * 0.6, q.y * 5.0) : vec2(q.x * 5.0, q.y * 0.6)));
  // Paint, worn by wheels.
  float kept = smoothstep(0.34, 0.5, cloud(q * 3.1 + 1.0) * 0.7 + (grain - 0.6) * 0.35 - roll * 0.12);
  float white = 0.0, amber = 0.0, green = 0.0;
  if (pumps) {
    // No parking before the shop, and which way to go.
    vec2 keep = vec2(abs(q.x + 2.9), abs(q.y + 3.35));
    if (keep.x < 1.9 && keep.y < 0.62) amber = max(step(1.8, keep.x), step(0.52, keep.y)) + step(0.72, fract((q.x + q.y) * 1.1));
    for (int i = 0; i < 2; i++) {
      vec2 a = vec2(q.x - (i == 0 ? -9.2 : 9.2), q.y - 3.0);
      float head = step(abs(a.y), 0.42 * (0.75 - a.x)) * step(0.0, a.x) * step(a.x, 0.75), shaft = step(abs(a.y), 0.1) * step(-1.1, a.x) * step(a.x, 0.05);
      white = max(white, max(head, shaft));
    }
  } else {
    float bay = mod(q.x + 1.3, 2.6) - 1.3;
    float inside = step(-1.95, q.y) * step(q.y, 3.3) * step(abs(q.x), 5.25);
    white = step(abs(bay), 0.05) * inside;
    green = inside * (1.0 - white) * step(0.12, abs(bay));
  }
  stone = mix(stone, vec3(0.035, 0.17, 0.125) * (0.7 + 0.4 * grain), green * kept * 0.85);
  stone = mix(stone, vec3(0.5, 0.49, 0.45) * (0.75 + 0.25 * grain), white * kept * 0.9);
  stone = mix(stone, vec3(0.5, 0.29, 0.02) * (0.75 + 0.25 * grain), min(1.0, amber) * kept * 0.88);
  // Dust gathers along the walls.
  float wide = pumps ? 11.8 : 7.4, deep = pumps ? 10.8 : 5.8;
  float side_ = min(wide - abs(q.x), q.y + deep);
  stone = mix(stone, vec3(0.2, 0.17, 0.125), (1.0 - smoothstep(0.0, 0.7, side_ + (cloud(q * 1.6) - 0.5) * 0.7)) * 0.5);
  diffuseColor = vec4(stone, 1.0);
  rough_ = mix(0.86, 0.42, oil * 0.8);
  metal_ = 0.0;
`;
const WALL = /* glsl */ `
  vec3 own = ownPlace(vWorld), side = ownSide(vFace);
  vec2 q = abs(side.y) > 0.7 ? own.xz : vec2(own.x + own.z, own.y);
  float kerb = step(0.5, vColor.a), grain = sampledDiffuseColor.g * 4.13;
  vec3 coat = vColor.rgb * (0.74 + 0.26 * grain) * (0.88 + 0.24 * cloud(q * 0.7));
  float thread = soft(vec2(q.x * 7.0, own.y * 0.22)) * 0.6 + soft(vec2(q.x * 23.0, own.y * 0.5 + 3.0)) * 0.4;
  float upright = step(abs(side.y), 0.5);
  float top = 0.0;
  // Boundary walls end lower than the building.
  bool yardWall = abs(own.x) > 11.6 || own.z < -10.7 || own.y < 2.0;
  if (yardWall) top = smoothstep(1.3, 0.0, 2.1 - own.y) * step(own.y, 2.35);
  coat *= 1.0 - clamp(smoothstep(0.44, 0.76, thread) * (0.12 + top * 0.6), 0.0, 0.6) * upright * (1.0 - kerb);
  coat = mix(coat, vec3(0.12, 0.13, 0.07) * grain, kerb * smoothstep(0.46, 0.66, cloud(vec2(q.x * 1.9, own.y * 4.0 + q.y))) * 0.5);
  float damp = 1.0 - smoothstep(0.0, 0.4, own.y + (cloud(vec2(q.x * 1.8, 2.0)) - 0.5) * 0.4);
  coat = mix(coat, vec3(0.15, 0.125, 0.09), damp * 0.55 * upright);
  float flake = smoothstep(0.66, 0.7, cloud(q * 2.6 + 9.0) * 0.8 + damp * 0.3) * (1.0 - kerb);
  coat = mix(coat, vec3(0.3, 0.285, 0.26) * grain, flake * 0.8);
  diffuseColor = vec4(coat, 1.0);
  rough_ = 0.88;
  metal_ = 0.0;
`;
const TILE = /* glsl */ `
  vec3 own = ownPlace(vWorld), side = ownSide(vFace);
  vec2 q = abs(side.y) > 0.7 ? own.xz : vec2(abs(side.x) > 0.7 ? own.z : own.x, own.y);
  vec2 size = vec2(0.3, 0.2), cell = floor(q / size), edge = (0.5 - abs(fract(q / size) - 0.5)) * size;
  float joint = 1.0 - smoothstep(0.0014, 0.0032 + vViewPosition.z * 0.0007, min(edge.x, edge.y));
  joint *= 1.0 - smoothstep(9.0, 24.0, vViewPosition.z) * 0.7;
  float vein = sampledDiffuseColor.g * 4.13;
  vec3 coat = vColor.rgb * (0.95 + 0.1 * hash(cell)) * (0.93 + 0.07 * vein);
  float low = 1.0 - smoothstep(0.15, 0.75, own.y + (cloud(q * 3.0) - 0.5) * 0.35);
  coat = mix(coat, vec3(0.17, 0.145, 0.11), low * 0.42 + smoothstep(0.55, 0.8, cloud(q * 2.1 + 3.0)) * 0.12);
  coat = mix(coat, vec3(0.13, 0.12, 0.105), joint * 0.75);
  diffuseColor = vec4(coat, 1.0);
  rough_ = mix(0.2 + low * 0.35, 0.9, joint);
  metal_ = 0.0;
`;
const POLISHED = /* glsl */ `
  vec3 own = ownPlace(vWorld);
  vec2 q = own.xz, size = vec2(0.6), cell = floor(q / size), edge = (0.5 - abs(fract(q / size) - 0.5)) * size;
  float joint = 1.0 - smoothstep(0.001, 0.0026 + vViewPosition.z * 0.0008, min(edge.x, edge.y));
  float turn = floor(hash(cell) * 4.0) * 1.5708;
  float vein = texture2D(map, mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * q * 0.27 + hash(cell)).g * 4.13;
  vec3 coat = vColor.rgb * (0.9 + 0.1 * vein) * (0.97 + 0.05 * hash(cell + 3.0));
  // Shoes bring the yard in with them, mostly by the door and along the till.
  float walked = max(spill(q, vec2(-2.9, -5.6), vec2(1.3, 1.6)), max(0.7 * spill(q, vec2(1.0, -7.3), vec2(2.4, 0.6)), 0.55 * spill(q, vec2(-3.1, -9.0), vec2(4.0, 0.8))));
  coat = mix(coat, vec3(0.24, 0.215, 0.175), walked * 0.3 * (0.4 + 0.9 * cloud(q * 5.0)));
  coat = mix(coat, vec3(0.22, 0.21, 0.19), joint * 0.7);
  diffuseColor = vec4(coat, 1.0);
  rough_ = mix(0.13 + walked * 0.25 + 0.06 * cloud(q * 4.0), 0.85, joint);
  metal_ = 0.0;
`;
const CLEAN = /* glsl */ `
  vec3 own = ownPlace(vWorld), side = ownSide(vFace);
  diffuseColor = vec4(vColor.rgb * (0.95 + 0.05 * sampledDiffuseColor.g * 4.13), 1.0);
  if (side.y < -0.7) {
    // Boards of sixty centimetres in a white grid.
    vec2 edge = (0.5 - abs(fract(own.xz / 0.6) - 0.5)) * 0.6;
    float bar = 1.0 - smoothstep(0.011, 0.014 + vViewPosition.z * 0.0006, min(edge.x, edge.y));
    float holes = smoothstep(0.66, 0.74, soft(own.xz * 70.0)) * (1.0 - smoothstep(1.5, 4.0, vViewPosition.z));
    diffuseColor.rgb *= 0.92 + 0.1 * bar - 0.25 * holes * (1.0 - bar);
  }
  rough_ = 0.75;
  metal_ = 0.0;
`;
const SKIN = /* glsl */ `
  vec3 own = ownPlace(vWorld), side = ownSide(vFace);
  float code = vColor.a, chips = step(3.5, code);
  code -= 4.0 * chips;
  metal_ = step(1.5, code);
  rough_ = code - 2.0 * metal_;
  metal_ *= 0.8;
  vec2 q = abs(side.y) > 0.6 ? own.xz : vec2(own.x * abs(side.z) + own.z * abs(side.x) + own.x * 0.13, own.y);
  float fine_ = cloud(q * 9.0 + own.z), wide_ = cloud(q * 1.3 + own.x * 0.3);
  bool shop = own.x > ${MART.x0.toFixed(2)} && own.x < ${MART.x1.toFixed(2)} && own.z > ${MART.z0.toFixed(2)} && own.z < ${MART.z1.toFixed(2)} && own.y < 3.0;
  float worn = shop ? 0.25 : 1.0;
  vec3 coat = vColor.rgb * (1.0 + (wide_ - 0.5) * 0.24 * worn);
  // Rain draws grey threads down from every edge, dust lies on what faces up, mud splashes low.
  float thread = soft(vec2(q.x * 11.0, own.y * 0.35)) * 0.6 + soft(vec2(q.x * 37.0, own.y * 0.8 + 3.0)) * 0.4;
  coat = mix(coat, vec3(0.09, 0.085, 0.075), smoothstep(0.5, 0.82, thread) * step(abs(side.y), 0.4) * 0.3 * worn);
  float low = (1.0 - smoothstep(0.15, 0.7, own.y)) * worn;
  float dust = smoothstep(0.55, 0.95, side.y) * (0.22 + 0.34 * wide_) * worn + low * 0.3 * fine_;
  coat = mix(coat, vec3(0.21, 0.185, 0.15), dust * 0.6);
  float grease = smoothstep(0.55, 0.78, cloud(q * 3.1 + 6.0)) * 0.22 * worn * (1.0 - smoothstep(2.2, 3.4, own.y));
  coat = mix(coat, vec3(0.035, 0.03, 0.025), grease);
  float spot = soft(q * 26.0) * 0.5 + soft(q * 61.0 + 2.0) * 0.26 + cloud(q * 4.0 + 1.0) * 0.36 + low * 0.12;
  float edge = chips * worn * smoothstep(0.76, 0.79, spot) * (1.0 - smoothstep(1.4, 2.4, own.y));
  coat = mix(coat, mix(vec3(0.13, 0.055, 0.026), vec3(0.26, 0.25, 0.235), step(0.5, soft(q * 7.0))), edge);
  diffuseColor = vec4(coat, 1.0);
  rough_ = clamp(mix(rough_, 0.85, max(edge, dust * 0.6)) + (fine_ - 0.5) * 0.14 * worn + grease * 0.15, 0.06, 1.0);
`;
/** Rain wets the yard, less under the roof, and nothing in the shop. */
const DRY = "#define soaked 0.0\n";
const UNDER = "float open_ = 1.0;\n#define soaked (soaked * open_)\n";
const GLSL: Partial<Record<Matter, [scan: string, metres: number, finish: string, relief: number]>> = {
  yard: ["concrete", 2.3, YARD, 0.7], wall: ["plaster", 2.2, WALL, 0.6], tile: ["plaster", 1.7, TILE, 0.03], polished: ["plaster", 1.7, POLISHED, 0.02], clean: ["plaster", 1.6, CLEAN, 0.12], skin: ["plaster", 0.9, SKIN, 0.06],
};

/** Light under the roof of each kind, and in the shop. `lamp` is the light in the shop. */
export function createStationRooms(kind: Tank["kind"], frame: Frame, lamp: { value: number }) {
  if (kind === "battery")
    return createRooms(frame, lamp, "abs(p.x) > 6.3 || p.z > 2.6 || p.z < -5.1 || p.y > 4.0 ? 1.0 : -1.0", [
      { lamps: LAMPS.solar, colour: WHITE, bounce: BOUNCE.solar, openings: [], dark: true, sky: "0.66 + 0.28 * smoothstep(0.5, 1.0, max(abs(p.x) / 6.3, abs(p.z + 1.2) / 3.8))" },
    ]);
  const { x0, x1, z0, z1, top } = MART;
  const shop = `p.x > ${x0} && p.x < ${x1} && p.z > ${z0} && p.z < ${z1 + 0.12} && p.y < ${top + 0.06}`;
  const roof = "abs(p.x) < 8.3 && p.z > -4.3 && p.z < 6.1 && p.y < 5.2";
  return createRooms(frame, lamp, `(${shop}) || (${roof}) ? -1.0 : 1.0`, [
    { where: shop, lamps: LAMPS.mart, colour: WHITE, bounce: BOUNCE.mart, openings: [[-5.4, 1.5, z1, 9], [-0.8, 1.5, z1, 5]] },
    { lamps: LAMPS.roof, colour: WHITE, bounce: BOUNCE.roof, openings: [], dark: true, sky: "0.66 + 0.3 * smoothstep(0.4, 1.0, max(abs(p.x) / 8.3, abs(p.z - 0.9) / 5.2))" },
  ]);
}

export function createStationMaterial(matter: Matter, frame: Frame): THREE.MeshStandardMaterial {
  if (matter === "glass") return new THREE.MeshStandardMaterial({ color: "#b9ccca", roughness: 0.04, transparent: true, opacity: 0.16, depthWrite: false });
  if (matter === "glow") {
    const material = new THREE.MeshStandardMaterial({ color: "#d9dcde", vertexColors: true, roughness: 0.4 });
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader
        // The tubes in the shop burn day and night.
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += vColor.rgb * (vColor.a < 0.5 ? 2.6 * lampsOn : 1.9 + lampsOn);");
    };
    material.customProgramCacheKey = () => "station glow";
    return material;
  }
  const [scan, metres, finish, relief] = GLSL[matter]!;
  return surface(scan, { metres, header: (matter === "yard" ? UNDER : matter === "polished" || matter === "clean" ? DRY : "") + OWN, uniforms: { frame }, finish, relief: SHINE, settings: { vertexColors: true, normalScale: new THREE.Vector2(relief, relief) } });
}
