// What the workshop is made of. Colours come from the model; dirt, rust and wear are worked out
// here from where a spot lies in the building, so every stain has its reason.
import * as THREE from "three";
import { CURB_HEIGHT } from "../game/layout.ts";
import { surface } from "../game/materials.ts";

export type Frame = { value: THREE.Vector4 };

/** `own` is a spot in the building's own metres, `side` the way its surface faces there. */
export const OWN = /* glsl */ `
  uniform vec4 frame;
  vec3 ownPlace(vec3 p) { vec2 g = p.xz - frame.xy; return vec3(frame.z * g.x - frame.w * g.y, p.y - ${CURB_HEIGHT.toFixed(2)}, frame.w * g.x + frame.z * g.y); }
  vec3 ownSide(vec3 n) { return vec3(frame.z * n.x - frame.w * n.z, n.y, frame.w * n.x + frame.z * n.z); }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float soft(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y);
  }
  float cloud(vec2 p) { return soft(p) * 0.5 + soft(p * 2.3 + 7.1) * 0.27 + soft(p * 5.1 + 3.7) * 0.15 + soft(p * 11.7) * 0.08; }
  /** 1 in the middle of a spill with a ragged edge, 0 outside. */
  float spill(vec2 p, vec2 at, vec2 size) {
    float far = length((p - at) / size) + (cloud(p * 3.1 + at) - 0.5) * 0.9;
    return 1.0 - smoothstep(0.55, 1.0, far);
  }
  float rough_, metal_;
`;
export const SHINE = "roughnessFactor = rough_;\nmetalnessFactor = metal_;";

export type Kind = "wall" | "slab" | "floor" | "zinc" | "timber" | "plain" | "glow" | "glass";
const KINDS: [RegExp, Kind][] = [
  [/^(shop-|roster)/, "wall"],
  [/^(lintel|cover|oil-yard|cement)/, "slab"],
  [/^oil-floor/, "floor"],
  [/^zinc/, "zinc"],
  [/^(bench|ply|teak|door-old)/, "timber"],
  [/^(tube|bulb|neon)/, "glow"],
  [/^(clear|pane)/, "glass"],
];
export const kindOf = (name: string): Kind => KINDS.find(([pattern]) => pattern.test(name))?.[1] ?? "plain";

/** What the fourth channel of the colour says. Walls: which one. The rest: roughness, plus 2 for metal, plus 4 for paint that chips. */
export function codeOf(name: string, from: THREE.MeshStandardMaterial): number {
  if (kindOf(name) === "wall") return name === "shop-out" ? 1 : name === "shop-in" ? 2 : name === "shop-side" ? 3 : 4;
  if (kindOf(name) === "slab") return name === "oil-yard" ? 1 : 0;
  const chips = /^(lift|chest|blue|gate|shutter|yellow|tank-grey|armour|girder|red$)/.test(name);
  return Math.min(1, from.roughness) + (from.metalness > 0.5 ? 2 : 0) + (chips ? 4 : 0);
}

const WALL = /* glsl */ `
  vec3 own = ownPlace(vWorld), side = ownSide(vFace);
  float kind = floor(vColor.a + 0.5);
  vec2 q = vec2(own.x + own.z, own.y);
  float grain = sampledDiffuseColor.g * 4.13;
  float patchy = cloud(q * 0.75 + kind * 3.0);
  bool inside = kind > 1.5 && kind < 2.5;
  bool front = kind < 1.5 && side.z > 0.5;
  vec3 coat = vColor.rgb;
  // The lower part is painted darker, by hand and not quite straight.
  float line = (inside ? 1.18 : 0.94) + (soft(vec2(q.x * 2.2, 1.0)) - 0.5) * 0.018;
  float skirt = (inside || front) ? 1.0 - smoothstep(line - 0.004, line + 0.004, own.y) : 0.0;
  coat = mix(coat, inside ? vec3(0.17, 0.235, 0.2) : vec3(0.045, 0.1, 0.066), skirt);
  coat *= 0.84 + 0.3 * patchy;
  coat *= 0.82 + 0.18 * grain;
  // Old paint chalks, and flakes where the damp climbs up.
  float damp = 1.0 - smoothstep(0.05, inside ? 0.5 : 0.85, own.y + (cloud(vec2(q.x * 1.7, 4.0)) - 0.5) * 0.9);
  float flake = 0.75 * smoothstep(0.62, 0.69, cloud(q * 3.3 + 9.0) * 0.72 + damp * 0.33 + (grain - 1.0) * 0.12);
  vec3 bare = vec3(0.31, 0.29, 0.255) * (0.65 + 0.35 * grain);
  coat = mix(coat, bare, flake * (kind > 3.5 ? 0.35 : 0.9));
  // Rain leaves threads of black below copings and ledges; soot gathers under the roof indoors.
  float thread = soft(vec2(q.x * 9.0, own.y * 0.25)) * 0.6 + soft(vec2(q.x * 27.0, own.y * 0.5 + 3.0)) * 0.4;
  float below = inside ? smoothstep(2.2, 4.2, own.y) * 0.45 : max(smoothstep(0.75, 0.0, 4.06 - own.y) * step(own.y, 4.06), max(smoothstep(0.6, 0.0, 4.63 - own.y) * step(own.y, 4.63), smoothstep(0.9, 0.0, 0.98 - own.y) * step(own.y, 0.98) * step(2.75, own.x)));
  coat *= 1.0 - clamp(smoothstep(0.42, 0.78, thread) * (0.25 + below * 0.75) * (inside ? 0.45 : 0.75), 0.0, 0.75);
  if (kind > 2.5 && kind < 3.5) coat *= 1.0 - 0.4 * smoothstep(0.4, 0.75, thread) * smoothstep(1.0, 3.8, own.y);
  // Hands, tyres and spray: beside the bays, over the bench, by the switches.
  float touched = inside
    ? max(spill(q, vec2(-12.0, 1.0), vec2(2.4, 0.5)), max(spill(q, vec2(-7.6, 0.7), vec2(1.2, 0.7)), spill(q, vec2(-12.2, 0.6), vec2(1.0, 0.8))))
    : front ? max(spill(own.xy, vec2(-1.37, 1.0), vec2(0.5, 0.9)), spill(own.xy, vec2(4.2, 1.05), vec2(0.35, 0.4))) : 0.0;
  coat = mix(coat, vec3(0.05, 0.043, 0.035), touched * 0.42 * (0.5 + 0.5 * soft(q * 14.0)));
  coat = mix(coat, vec3(0.13, 0.105, 0.075), (1.0 - smoothstep(0.0, 0.32, own.y + (patchy - 0.5) * 0.3)) * 0.55);
  diffuseColor = vec4(coat, 1.0);
  rough_ = mix(0.88, 0.5, skirt * (1.0 - flake));
  metal_ = 0.0;
`;

const FLOOR = /* glsl */ `
  vec3 own = ownPlace(vWorld);
  vec2 q = own.xz;
  float grain = sampledDiffuseColor.g * 4.13;
  // Trowelled cement, once painted red. The paint is left where nobody drives or stands.
  vec3 cement = vec3(0.25, 0.235, 0.21) * (0.6 + 0.4 * grain) * (0.75 + 0.5 * cloud(q * 0.9));
  float lanes = max(max(1.0 - smoothstep(0.7, 1.75, abs(q.x + 3.3)), 1.0 - smoothstep(0.7, 1.75, abs(q.x - 0.55))) * smoothstep(-8.2, -5.5, q.y), 1.0 - smoothstep(0.3, 1.0, abs(q.y + 7.65)));
  float scuffs = soft(vec2(q.x * 21.0, q.y * 2.6)) * 0.55 + soft(vec2(q.x * 3.0 + 5.0, q.y * 24.0)) * 0.45;
  float worn = cloud(q * 1.6 + 2.0) * 0.62 + scuffs * 0.26 + lanes * 0.3 + (grain - 1.0) * 0.1;
  float kept = 1.0 - smoothstep(0.5, 0.6, worn);
  vec3 red = vec3(0.215, 0.062, 0.036) * (0.7 + 0.5 * cloud(q * 2.4)) * (0.8 + 0.2 * grain);
  vec3 ground = mix(cement, red, kept * 0.92);
  // Hairline cracks from the corners of the bays.
  float crack = abs(cloud(q * 0.7 + 11.0) - 0.5);
  ground *= 1.0 - 0.6 * (1.0 - smoothstep(0.0, 0.004 + vViewPosition.z * 0.0006, crack)) * smoothstep(0.5, 0.62, soft(q * 0.35 + 2.0));
  // Oil where cars stand open: old and soaked in, or fresh and still shining.
  float old = max(max(spill(q, vec2(-3.3, -4.6), vec2(1.3, 1.6)), spill(q, vec2(0.55, -4.6), vec2(0.95, 1.5))), max(spill(q, vec2(-3.0, -7.8), vec2(2.1, 0.5)), max(spill(q, vec2(1.6, -7.9), vec2(1.3, 0.9)), spill(q, vec2(-4.8, -6.4), vec2(0.7, 1.0)))));
  float drops = smoothstep(0.8, 0.86, soft(q * 5.3 + 4.0)) * smoothstep(0.35, 0.6, cloud(q * 0.8));
  ground *= 1.0 - 0.62 * clamp(old * (0.45 + 0.75 * cloud(q * 4.0)) + drops * 0.6, 0.0, 1.0);
  float wet = max(spill(q, vec2(-3.45, -4.25), vec2(0.42, 0.3)), max(spill(q, vec2(1.3, -7.0), vec2(0.45, 0.36)), spill(q, vec2(0.75, -5.0), vec2(0.22, 0.3))));
  ground = mix(ground, vec3(0.012, 0.0105, 0.009), wet * 0.88);
  // Black from tyres that turned on the spot.
  float tread = max(1.0 - smoothstep(0.07, 0.17, abs(abs(q.x + 3.3) - 0.74)), 1.0 - smoothstep(0.07, 0.17, abs(abs(q.x - 0.55) - 0.74)));
  ground *= 1.0 - 0.38 * tread * smoothstep(0.35, 0.65, soft(vec2(q.x * 3.0, q.y * 1.1))) * smoothstep(-6.4, -5.0, q.y);
  // Dust stays along the walls.
  float edge = min(min(q.x + 5.35, 5.35 - q.x), q.y + 8.85);
  ground = mix(ground, vec3(0.19, 0.165, 0.13), (1.0 - smoothstep(0.0, 0.3, edge + (cloud(q * 2.0) - 0.5) * 0.3)) * 0.55);
  diffuseColor = vec4(ground, 1.0);
  rough_ = mix(mix(0.72, 0.36, kept), 0.45, old * 0.7) - drops * 0.1;
  rough_ = mix(rough_, 0.09, wet);
  metal_ = 0.0;
`;

const SLAB = /* glsl */ `
  vec3 own = ownPlace(vWorld);
  vec2 q = own.xz;
  float yard = step(0.5, vColor.a) * step(0.7, vFace.y);
  float grain = sampledDiffuseColor.g * 4.13;
  vec3 stone = vColor.rgb * (0.62 + 0.38 * grain) * (0.72 + 0.55 * cloud((abs(vFace.y) > 0.7 ? q : vec2(own.x + own.z, own.y)) * 1.1));
  // Ledges and copings are black with old rain.
  float mould = cloud(vec2((own.x + own.z) * 2.3, own.y * 5.0));
  if (yard < 0.5) stone *= 1.0 - 0.6 * smoothstep(0.42, 0.66, mould);
  else {
    // Poured in fields of two metres, cracked, and driven over for fifty years.
    vec2 field = abs(fract(vec2(q.x + 0.35, q.y) / vec2(2.3, 2.25)) - 0.5) * vec2(2.3, 2.25);
    float joint = max(smoothstep(1.143, 1.147, field.x), smoothstep(1.118, 1.122, field.y));
    stone *= 0.9 + 0.2 * hash(floor(vec2(q.x + 0.35, q.y) / vec2(2.3, 2.25)));
    float bend = cloud(q * 1.1 + 5.0), crack = abs(bend - 0.52);
    float broken = (1.0 - smoothstep(0.0, 0.0045 + vViewPosition.z * 0.0005, crack)) * smoothstep(0.48, 0.56, soft(q * 0.45 + 8.0));
    stone *= 1.0 - 0.72 * max(joint, broken);
    float weeds = joint * smoothstep(0.55, 0.7, soft(q * 1.9 + 1.0));
    stone = mix(stone, vec3(0.05, 0.085, 0.022), weeds * 0.8);
    float oil = max(max(spill(q, vec2(-3.4, 1.5), vec2(0.9, 0.8)), spill(q, vec2(0.7, 2.7), vec2(0.8, 1.1))), max(spill(q, vec2(-4.9, 0.9), vec2(0.6, 0.8)), spill(q, vec2(-0.6, 3.7), vec2(0.5, 0.35))));
    stone *= 1.0 - 0.66 * oil * (0.5 + 0.6 * cloud(q * 5.0));
    float tread = max(1.0 - smoothstep(0.08, 0.2, abs(abs(q.x + 3.3) - 0.74)), 1.0 - smoothstep(0.08, 0.2, abs(abs(q.x - 0.55) - 0.74)));
    stone *= 1.0 - 0.3 * tread * smoothstep(0.3, 0.6, soft(vec2(q.x * 3.0, q.y * 0.9)));
    stone = mix(stone, vec3(0.16, 0.13, 0.095), smoothstep(3.3, 4.5, q.y + (cloud(q) - 0.5) * 1.6) * 0.35);
  }
  diffuseColor = vec4(stone, 1.0);
  rough_ = 0.86;
  metal_ = 0.0;
`;

const ZINC = /* glsl */ `
  vec3 own = ownPlace(vWorld);
  vec2 q = abs(vFace.y) > 0.4 ? own.zx : vec2(own.x + own.z, own.y);
  float spangle = sampledDiffuseColor.g * 4.13;
  float run = soft(vec2(q.x * 13.0, q.y * 0.7)) * 0.55 + cloud(q * 1.4 + 3.0) * 0.6;
  float rust = smoothstep(0.6, 0.86, run + (0.36 - vColor.g) * 0.7);
  vec3 sheet = vColor.rgb * (0.7 + 0.32 * spangle) * (0.78 + 0.4 * cloud(q * 0.8));
  vec3 brown = mix(vec3(0.24, 0.092, 0.035), vec3(0.095, 0.042, 0.022), soft(q * 9.0));
  diffuseColor = vec4(mix(sheet, brown, rust * 0.92), 1.0);
  rough_ = mix(0.5, 0.9, rust);
  metal_ = mix(0.45, 0.05, rust);
`;

const TIMBER = /* glsl */ `
  vec3 own = ownPlace(vWorld), side = ownSide(vFace);
  bool upright = abs(side.y) < 0.5 && own.z > -7.0;
  vec2 along = upright ? own.yx : vec2(own.x, abs(side.y) > 0.5 ? own.z : own.y);
  float grain = texture2D(map, vec2(along.x * 0.14, along.y * 3.1)).g * 4.13;
  float ring = texture2D(map, vec2(along.x * 0.05 + 0.3, along.y * 0.9)).g * 4.13;
  vec3 wood = vColor.rgb * (0.4 + 0.42 * grain + 0.25 * ring);
  // The top of the bench is black with oil and bright where things are dragged.
  float top = step(0.7, side.y) * step(own.z, -8.0);
  float grease = smoothstep(0.42, 0.68, cloud(own.xz * 2.7 + 4.0));
  wood = mix(wood, wood * 0.3, grease * (0.25 + top * 0.55));
  wood = mix(wood, wood * 1.5 + 0.02, top * smoothstep(0.62, 0.72, soft(vec2(own.x * 5.0, own.z * 31.0))) * 0.6);
  float peeled = smoothstep(0.56, 0.62, cloud(own.xy * 4.0 + own.z)) * step(vColor.r, vColor.g);
  wood = mix(wood, vec3(0.16, 0.1, 0.06) * grain, peeled * 0.8);
  diffuseColor = vec4(wood, 1.0);
  rough_ = mix(0.68, 0.4, grease * top);
  metal_ = 0.0;
`;

const PLAIN = /* glsl */ `
  vec3 own = ownPlace(vWorld), side = ownSide(vFace);
  float code = vColor.a;
  float chips = step(3.5, code);
  code -= 4.0 * chips;
  metal_ = step(1.5, code);
  rough_ = code - 2.0 * metal_;
  metal_ *= 0.85;
  vec2 q = abs(side.y) > 0.6 ? own.xz : vec2(own.x * abs(side.z) + own.z * abs(side.x) + own.x * 0.13, own.y);
  float fine_ = cloud(q * 9.0 + own.z), wide_ = cloud(q * 1.9 + own.x * 0.3);
  vec3 coat = vColor.rgb * (0.82 + 0.34 * wide_);
  float low = 1.0 - smoothstep(0.02, 0.55, own.y);
  // Dust settles on what faces up, grease on what hands and hoses touch.
  float dust = smoothstep(0.55, 0.95, side.y) * (0.16 + 0.34 * wide_) + low * 0.22 * fine_;
  float grease = smoothstep(0.47, 0.72, cloud(q * 3.7 + 6.0)) * (0.26 + 0.2 * metal_ + 0.14 * chips);
  coat = mix(coat, vec3(0.032, 0.027, 0.022), grease);
  coat = mix(coat, vec3(0.21, 0.185, 0.15), dust * 0.62);
  // Paint gives way in small sharp spots, first near the floor, and rusts around them.
  float spot = soft(q * 26.0) * 0.5 + soft(q * 61.0 + 2.0) * 0.26 + cloud(q * 4.0 + 1.0) * 0.36 + low * 0.1;
  float edge = chips * smoothstep(0.76, 0.79, spot) * 0.8, halo = chips * smoothstep(0.68, 0.79, spot) * 0.7;
  coat = mix(coat, coat * 0.55 + vec3(0.05, 0.018, 0.006), halo * 0.6);
  coat = mix(coat, mix(vec3(0.13, 0.055, 0.026), vec3(0.2, 0.19, 0.18), step(0.55, soft(q * 7.0))), edge);
  // Scratches, thin and mostly level.
  float scratch = chips * smoothstep(0.86, 0.9, soft(vec2(q.x * 4.0 + q.y * 1.5, q.y * 150.0))) * smoothstep(0.55, 0.7, soft(q * 3.0 + 8.0));
  coat = mix(coat, vec3(0.3, 0.28, 0.26), scratch * 0.5 * (1.0 - smoothstep(2.5, 6.0, vViewPosition.z)));
  diffuseColor = vec4(coat, 1.0);
  rough_ = clamp(mix(rough_, 0.85, max(edge, dust * 0.7)) + (fine_ - 0.5) * 0.22 + grease * 0.1, 0.08, 1.0);
`;

const GLSL: Partial<Record<Kind, [scan: string, metres: number, finish: string, relief: number]>> = {
  wall: ["plaster", 2.2, WALL, 0.75],
  floor: ["concrete", 2.1, FLOOR, 0.3],
  slab: ["concrete", 1.7, SLAB, 0.8],
  zinc: ["metal", 1.3, ZINC, 0.25],
  timber: ["plaster", 1.4, TIMBER, 0.3],
  plain: ["plaster", 0.9, PLAIN, 0.12],
};

/** `on` is 0 while the electricity is cut off, and 1 when everything shines. */
export function createMaterial(kind: Kind, frame: Frame, on: { value: number }, clip = ""): THREE.MeshStandardMaterial {
  if (kind === "glass") return new THREE.MeshStandardMaterial({ color: "#a9bdbb", roughness: 0.06, transparent: true, opacity: 0.3, depthWrite: false });
  if (kind === "glow") {
    const material = new THREE.MeshStandardMaterial({ color: "#4b4d4e", vertexColors: true, roughness: 0.4 });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.on = on;
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float on;")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += vColor.rgb * on * 3.2;");
    };
    material.customProgramCacheKey = () => "workshop glow";
    return material;
  }
  const [scan, metres, finish, relief] = GLSL[kind]!;
  return surface(scan, {
    metres,
    header: OWN,
    uniforms: { frame },
    finish: finish + clip,
    relief: SHINE,
    settings: { vertexColors: true, normalScale: new THREE.Vector2(relief, relief), side: kind === "zinc" ? THREE.DoubleSide : THREE.FrontSide },
  });
}
