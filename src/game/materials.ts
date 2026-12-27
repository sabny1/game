// Scanned surfaces (CC0, Poly Haven) and the shader changes that let one small
// texture cover a whole city without looking repeated.
import { APRON, SITE } from "../workshop/place.ts";
import * as THREE from "three";
import { BOUNDS } from "./layout.ts";
import { KAMPUNG } from "./kampung.ts";
import { WET_GLSL } from "./light.ts";
import { loadTexture } from "./textures.ts";
import { isLowPower } from "./world.ts";

/** Dozens of materials use the same scans. Each is loaded, and kept on the graphics card, only once. */
const tiles = new Map<string, THREE.Texture>();
function tile(file: string, colour: boolean) {
  const known = tiles.get(file);
  if (known) return known;
  const texture = loadTexture(`/textures/${file}.webp`, true, true);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = isLowPower ? 4 : 16;
  if (colour) texture.colorSpace = THREE.SRGBColorSpace;
  tiles.set(file, texture);
  return texture;
}

interface SurfaceOptions {
  /** Metres covered by one repeat of the texture. */
  metres: number;
  /** Extra GLSL that may change `diffuseColor` and read `vWorld`. */
  finish?: string;
  /** Extra GLSL that may change `normal`. */
  relief?: string;
  /** Declares what `finish` needs. */
  header?: string;
  uniforms?: Record<string, THREE.IUniform>;
  settings?: THREE.MeshStandardMaterialParameters;
  /** The map holds measurements instead of colours, and there is no roughness map. */
  measured?: boolean;
}

/**
 * How shut in a spot is, from 0 under the open sky to 1 (scripts/shade.mjs). Models without
 * the attribute read 0. Light from the sky hardly gets there, and the sun is dimmer too.
 */
export const SHUT = /* glsl */ `
  float open_ = 1.0 - 0.72 * smoothstep(0.05, 1.0, vShut);
  // Walls close by pass on some of their light.
  reflectedLight.indirectDiffuse *= mix(vec3(open_), sqrt(vec3(open_)), diffuseColor.rgb * 0.6);
  reflectedLight.indirectSpecular *= open_ * open_;
  reflectedLight.directDiffuse *= mix(1.0, open_, 0.2);
`;

/**
 * A scanned surface laid out in world space, so neighbouring pieces line up and
 * no mesh needs its own texture coordinates.
 */
export function surface(name: string, { metres, finish = "", relief = "", header = "", uniforms = {}, settings, measured = false }: SurfaceOptions) {
  const material = new THREE.MeshStandardMaterial({
    map: tile(measured ? `${name}-coat` : `${name}-colour`, !measured),
    normalMap: tile(`${name}-normal`, false),
    roughnessMap: measured ? null : tile(`${name}-arm`, false),
    roughness: 1,
    metalness: 0,
    ...settings,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWorld;\nvarying vec3 vFace;\nattribute float shut;\nvarying float vShut;")
      .replace(
        "#include <uv_vertex>",
        /* glsl */ `#include <uv_vertex>
        vShut = shut;
        mat4 place = modelMatrix;
        #ifdef USE_INSTANCING
          place = modelMatrix * instanceMatrix;
        #endif
        vWorld = (place * vec4(position, 1.0)).xyz;
        vFace = normalize(mat3(place) * normal);
        vec3 side = abs(vFace);
        vec2 laid = side.y > 0.7 ? vWorld.xz : side.x > side.z ? vWorld.zy : vWorld.xy;
        vMapUv = vNormalMapUv = ${measured ? "" : "vRoughnessMapUv = "}laid / ${metres.toFixed(2)};`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vWorld;\nvarying vec3 vFace;\nvarying float vShut;\nuniform float soaked;\n${header}`)
      .replace("#include <aomap_fragment>", SHUT)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${relief}\nif (soaked > 0.0 && vFace.y > 0.7) roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.45, soaked * (1.0 - vShut));`)
      .replace(
        "#include <map_fragment>",
        /* glsl */ `#include <map_fragment>
        // The same scan at a much larger scale hides the repeats.
        float broad = texture2D(map, vMapUv * 0.137 + 0.31).g;
        float fine = texture2D(map, vMapUv * 0.41 + 0.67).g;`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        ${finish}
        // Stone, soil and tiles turn darker in the rain, and pale again as they dry.
        diffuseColor.rgb *= 1.0 - soaked * 0.4 * smoothstep(0.35, 0.8, vFace.y) * (1.0 - vShut);`,
      );
  };
  // Materials with different finishes must not share a compiled shader.
  material.customProgramCacheKey = () => `${name}${metres}${finish}${relief}`;
  return material;
}

/**
 * Painted plaster. scripts/walls.py measured it out: red says how the paint has faded,
 * green how soon it flakes or cracks, blue its grain. Read at four sizes, one picture gives
 * grains of sand by the hand and stains as wide as a house.
 */
const WEATHERED = /* glsl */ `
  vec3 coat = sampledDiffuseColor.rgb;
  float hand = 1.0 - smoothstep(5.0, 20.0, vViewPosition.z);
  vec3 small = texture2D(map, vMapUv * 5.3).rgb;
  vec3 wide = texture2D(map, vMapUv * 0.23 + 0.31).rgb;
  float upright = smoothstep(0.7, 0.9, 1.0 - abs(vFace.y));
  // Houses side by side were painted in different years.
  float years = texture2D(map, floor(vWorld.xz / 11.0) * 0.173 + 0.07).r + (wide.r - 0.5) * 0.7;
  float old = smoothstep(0.44, 0.68, years);
  vec3 paint = vColor.rgb;
  float bright = dot(paint, vec3(0.3, 0.6, 0.1));
  // What is nearly black here is iron, timber or tile. It does not chalk or flake.
  float chalk = smoothstep(0.035, 0.14, bright);

  float lane = vWorld.x + vWorld.z;
  float streak = (texture2D(map, vec2(lane * 0.31, vWorld.y * 0.021)).r - 0.5) * 1.7;
  float thread = (texture2D(map, vec2(lane * 1.7, vWorld.y * 0.043 + 0.4)).g - 0.43) * 1.1;
  float soot = clamp((1.0 - vColor.a) * 1.05 + streak * 1.2 + thread * 0.8 - 0.6, 0.0, 0.5);
  #ifdef USE_INSTANCING
    // Below window sills, floor by floor.
    float level = mod(vWorld.y - 0.15, 3.0);
    soot = max(soot, clamp(smoothstep(0.95, 0.75, level) * 0.34 * smoothstep(-0.1, 0.5, level) + streak + thread * 0.7 - 0.38, 0.0, 0.3));
  #endif
  soot *= upright;
  // Dust settles where neither rain nor wind reaches.
  soot = max(soot, smoothstep(0.6, 1.0, vShut) * 0.1);

  // Sun takes the colour out of paint in clouds, and leaves a white dust on it.
  float fade = (coat.r - 0.5) * 0.9 + (wide.r - 0.5) * 1.3;
  paint = mix(paint, mix(vec3(bright), paint, 0.62) * 1.08, clamp(0.3 + fade * 1.8 + old * 0.35, 0.0, 1.0) * chalk * 0.7);
  paint *= 1.0 + (fade * 0.5 + (coat.b - 0.5) * 0.2 + (small.b - 0.5) * 0.3 * hand + (small.r - 0.5) * 0.25 * hand) * mix(0.5, 1.0, chalk);

  // Where water gets behind it paint comes off, down to grey plaster or an older coat.
  float foot = 1.0 - smoothstep(0.0, 1.1, vWorld.y - 0.15 + (wide.r - 0.5) * 2.2);
  float loose = coat.g + (wide.g - 0.43) * 0.7 + foot * 0.08 + soot * 0.12 + (small.g - 0.43) * 0.05 * hand;
  float limit = mix(0.88, 0.68, old);
  float bare = smoothstep(limit, limit + 0.012, loose) * chalk * upright;
  float rim = smoothstep(limit - 0.03, limit, loose) * (1.0 - bare) * chalk * upright;
  vec3 plain = mix(vec3(0.36, 0.33, 0.285), mix(vec3(0.5, 0.48, 0.43), paint.brg, 0.12), step(0.5, fract(years * 37.0))) * (0.78 + (coat.b + small.b) * 0.22);
  paint = mix(paint * (1.0 + rim * 0.1), plain, bare * 0.85);
  // Cracks hold dirt.
  paint *= 1.0 - smoothstep(0.88, 0.98, coat.g) * 0.5 * chalk * mix(0.45, 1.0, old) * (1.0 - smoothstep(14.0, 40.0, vViewPosition.z));

  paint *= mix(vec3(1.0), vec3(0.3, 0.3, 0.275), soot * mix(0.4, 1.0, chalk));
  // Splashed mud, and green where the wall stays damp.
  paint *= mix(vec3(1.0), vec3(0.66, 0.625, 0.56), foot * upright * mix(0.35, 0.85, old));
  float moss = (1.0 - smoothstep(0.0, 0.42, vWorld.y - 0.15 + (coat.r - 0.5) * 1.6)) * smoothstep(0.45, 0.6, wide.g + old * 0.12) * upright * chalk;
  paint = mix(paint, vec3(0.075, 0.09, 0.042) * (0.6 + small.b), moss * 0.55);
  diffuseColor.rgb = paint;
`;
/** The same wall some months after the painters left: little has faded, nothing flakes, no moss. */
const FRESH = [
  ["float old = smoothstep(0.44, 0.68, years);", "float old = 0.0;"],
  ["(coat.r - 0.5) * 0.9 + (wide.r - 0.5) * 1.3;", "(coat.r - 0.5) * 0.28 + (wide.r - 0.5) * 0.3;"],
  ["float limit = mix(0.88, 0.68, old);", "float limit = 1.6;"],
  ["thread * 0.8 - 0.6, 0.0, 0.5);", "thread * 0.8 - 0.85, 0.0, 0.2);"],
  ["mix(0.35, 0.85, old));", "0.3);"],
  ["moss * 0.55);", "0.0);"],
].reduce((code, [from, to]) => code.replace(from!, to!), WEATHERED);
/** Paint shines a little, bare plaster not at all; oil paint on dark parts shines most. */
const COATED = /* glsl */ `
  normal = normalize(normal + tbn * vec3((texture2D(normalMap, vNormalMapUv * 5.3).xy * 2.0 - 1.0) * 1.3 * hand, 0.0));
  roughnessFactor = clamp(mix(0.5, 0.8 - (coat.r - 0.5) * 0.5, chalk) + bare * 0.16 + soot * 0.2 - (small.b - 0.5) * 0.2 * hand, 0.3, 1.0);
`;

/** Clay tiles: every one has its own tone, and each row overlaps the next. */
const TILED = {
  header: /* glsl */ `
    vec2 tileAt;
    float tileFade;
    float chip(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  `,
  finish: /* glsl */ `
    vec3 slope = normalize(vFace + vec3(0.0001, 0.0, 0.0));
    vec3 course = normalize(cross(vec3(0.0, 1.0, 0.0), slope) + vec3(0.00001));
    float climb = slope.y > 0.3 && slope.y < 0.985 ? vWorld.y / sqrt(1.0 - slope.y * slope.y) : 0.0;
    tileAt = vec2(dot(vWorld, course) / 0.21, climb / 0.27);
    tileFade = climb == 0.0 ? 0.0 : 1.0 - smoothstep(14.0, 60.0, vViewPosition.z);
    vec2 cell = floor(tileAt), part = fract(tileAt);
    float age = texture2D(map, vWorld.xz * 0.045).g * 4.13 - 1.0;
    float tone = mix(0.5, chip(cell), tileFade);
    diffuseColor.rgb = vColor.rgb * (0.72 + tone * 0.56) * (1.0 + age * 2.2);
    // Moss likes the lower, shaded side of old roofs.
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.052, 0.04), clamp(age * 3.0 + broad * 0.6, 0.0, 0.55));
    diffuseColor.rgb *= mix(1.0, mix(0.42, 1.06, smoothstep(0.0, 0.2, part.y)) * mix(0.7, 1.0, smoothstep(0.0, 0.16, min(part.x, 1.0 - part.x))), tileFade);
    diffuseColor.rgb *= mix(0.86, 1.0, tileFade);
  `,
  relief: /* glsl */ `
    vec3 across = normalize((viewMatrix * vec4(course, 0.0)).xyz);
    normal = normalize(nonPerturbedNormal + across * (fract(tileAt.x) - 0.5) * 1.5 * tileFade);
  `,
};

/** The same roof tiles for a model without vertex colours. */
export const clayRoof = (colour: string) =>
  surface("plaster", {
    metres: 2.4,
    ...TILED,
    finish: TILED.finish.replace("vColor.rgb", `vec3(${new THREE.Color(colour).toArray().map((v) => v.toFixed(4)).join(", ")})`),
  });

/** What the map says about each spot; scripts/build-map.mjs explains the colours. */
const zones = () => {
  const texture = loadTexture("/textures/zones.webp", false);
  texture.flipY = false;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  return texture;
};
const cos = (angle: number) => Math.cos(angle).toFixed(5);
const sin = (angle: number) => Math.sin(angle).toFixed(5);
const ZONES = /* glsl */ `
  uniform sampler2D zones;
  vec3 zoneAt(vec2 p) {
    vec3 z = texture2D(zones, (p - vec2(${BOUNDS.x0}.0, ${BOUNDS.z0}.0)) / vec2(${BOUNDS.x1 - BOUNDS.x0}.0, ${BOUNDS.z1 - BOUNDS.z0}.0)).rgb;
    return vec3(z.r * 24.0 - 8.0, z.g, z.b * 24.0 - 8.0);
  }
  // Without a sine, which runs out of digits this far from the origin and leaves a weave on lawns.
  float speck(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  /** Soft random hills between 0 and 1. */
  float hills(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(speck(i), speck(i + vec2(1, 0)), f.x), mix(speck(i + vec2(0, 1)), speck(i + 1.0), f.x), f.y);
  }
`;

/** Cast slabs of 1.5 m: most are tinted red and bleached by the sun, some were replaced in grey. */
function walkway() {
  const material = surface("concrete", {
    metres: 2.1,
    header: "varying vec2 vLaid;\nfloat toss(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }",
    finish: /* glsl */ `
      vec2 q = vLaid / vec2(1.5, 1.45);
      vec2 slab = floor(q);
      vec2 near = min(fract(q), 1.0 - fract(q)) * 1.5;
      float blur = clamp(vViewPosition.z * 0.0022, 0.004, 0.05);
      float joint = 1.0 - smoothstep(0.006, 0.010 + blur, min(near.x, near.y));
      joint *= 1.0 - smoothstep(18.0, 60.0, vViewPosition.z) * 0.6;
      float run = toss(vec2(floor(slab.x / 5.0), 3.0));
      float tone = toss(slab);
      vec3 red = mix(vec3(0.36, 0.185, 0.155), vec3(0.45, 0.27, 0.23), tone);
      vec3 grey = mix(vec3(0.36, 0.325, 0.285), vec3(0.45, 0.41, 0.36), tone);
      vec3 stone = run > 0.74 || tone > 0.965 ? grey : red;
      // The strip next to the kerb was cast with it.
      stone = mix(grey, stone, step(0.42, vLaid.y));
      joint = max(joint, 1.0 - smoothstep(0.006, 0.012 + blur, abs(vLaid.y - 0.42)));
      float dust = sampledDiffuseColor.g * 4.0 - 1.0;
      stone *= (1.0 + dust * 0.45) * (0.72 + broad * 1.15);
      // Chewing gum, spills and shoes.
      vec2 gum = vWorld.xz * 2.3;
      float spot = toss(floor(gum));
      stone *= 1.0 - 0.45 * step(0.86, spot) * (1.0 - smoothstep(0.05, 0.09, length(fract(gum) - 0.5))) * (1.0 - smoothstep(8.0, 20.0, vViewPosition.z));
      stone *= 1.0 - 0.28 * smoothstep(0.24, 0.40, fine + broad * 0.5);
      diffuseColor.rgb = mix(stone, vec3(0.06, 0.052, 0.045), joint * 0.8);
    `,
    settings: { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, side: THREE.DoubleSide },
  });
  return laidOut(material);
}

/** Kayutangan's promenade: cream tiles crossed by dark stone, and a ridged grey band. */
function promenade() {
  const material = surface("concrete", {
    metres: 2.1,
    header: "varying vec2 vLaid;\nfloat toss(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }",
    finish: /* glsl */ `
      float away = clamp(vViewPosition.z * 0.0022, 0.003, 0.06);
      vec2 tile = vLaid / vec2(0.6, 0.6);
      vec2 near = min(fract(tile), 1.0 - fract(tile)) * 0.6;
      float joint = (1.0 - smoothstep(0.004, 0.006 + away, min(near.x, near.y))) * (1.0 - smoothstep(12.0, 40.0, vViewPosition.z));
      vec3 cream = mix(vec3(0.40, 0.35, 0.275), vec3(0.49, 0.44, 0.355), toss(floor(tile)));
      vec3 dark = mix(vec3(0.085, 0.082, 0.078), vec3(0.125, 0.12, 0.112), toss(floor(vLaid / 0.3)));
      // Large crosses with a diamond where they meet.
      float u = abs(fract(vLaid.x / 1.6) - 0.5) * 2.4;
      float v = abs(vLaid.y - 1.3);
      float line = min(abs(u - v), abs(u + v - 0.36) + step(0.38, u + v)) * 0.8;
      float inlay = (1.0 - smoothstep(0.055, 0.06 + away, line)) * step(v, 1.2);
      inlay = max(inlay, 1.0 - smoothstep(0.05, 0.055 + away, abs(v - 1.24)));
      vec3 stone = mix(cream, dark, inlay);
      // Grooved grey stone, laid in short lengths.
      float setts = step(2.62, vLaid.y) * step(vLaid.y, 3.22);
      float groove = smoothstep(0.2, 0.36, abs(fract((vLaid.y - 2.62) / 0.075) - 0.5));
      float ends = smoothstep(0.0, 0.03, min(fract(vLaid.x / 0.3), 1.0 - fract(vLaid.x / 0.3)));
      // Part of the street has yellow guiding tiles instead of grey stone.
      vec3 band = mix(vec3(0.155, 0.15, 0.142), vec3(0.42, 0.29, 0.05), step(vWorld.x, 20.0)) * (0.8 + 0.4 * toss(floor(vec2(vLaid.x / 0.3, vLaid.y / 0.3))));
      stone = mix(stone, band * mix(1.12 - groove * 0.62, 0.86, smoothstep(6.0, 18.0, vViewPosition.z)) * mix(0.55, 1.0, ends), setts);
      float dust = sampledDiffuseColor.g * 4.0 - 1.0;
      stone *= (1.0 + dust * 0.35) * (0.74 + broad * 1.1);
      stone *= 1.0 - 0.22 * smoothstep(0.24, 0.40, fine + broad * 0.5);
      diffuseColor.rgb = mix(stone, vec3(0.1, 0.09, 0.075), joint * 0.55 * (1.0 - setts));
    `,
    settings: { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, side: THREE.DoubleSide },
  });
  return laidOut(material);
}

/** The lanes of the kampung: grey blocks, and a white wave in dark ones along both sides. */
function lanes() {
  const material = surface("concrete", {
    metres: 1.7,
    header: "varying vec2 vLaid;\nfloat toss(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }",
    finish: /* glsl */ `
      float away = clamp(vViewPosition.z * 0.0022, 0.002, 0.05);
      // vLaid.y is how far this is from the nearest side of the lane.
      vec2 q = vLaid / 0.21;
      vec2 block = floor(q);
      vec2 near = min(fract(q), 1.0 - fract(q)) * 0.21;
      float joint = (1.0 - smoothstep(0.004, 0.007 + away, min(near.x, near.y))) * (1.0 - smoothstep(9.0, 30.0, vViewPosition.z));
      float tone = toss(block);
      vec3 stone = mix(vec3(0.225, 0.22, 0.212), vec3(0.305, 0.3, 0.285), tone);
      // Two waves that cross make a chain of leaves.
      float band = step(0.21, vLaid.y) * step(vLaid.y, 0.63);
      float wave = sin(vLaid.x * 7.48) * 0.13;
      float at = vLaid.y - 0.42;
      float line = 1.0 - smoothstep(0.022, 0.026 + away, min(abs(at - wave), abs(at + wave)));
      stone = mix(stone, mix(vec3(0.12, 0.118, 0.115), vec3(0.62, 0.6, 0.55), line) * (0.9 + 0.2 * tone), band);
      float dust = sampledDiffuseColor.g * 4.0 - 1.0;
      stone *= (1.0 + dust * 0.45) * (0.7 + broad * 1.15);
      // Moss and damp where the walls begin.
      stone *= mix(vec3(0.62, 0.68, 0.55), vec3(1.0), smoothstep(0.0, 0.2, vLaid.y + (fine - 0.3) * 0.25));
      stone *= 1.0 - 0.25 * smoothstep(0.24, 0.40, fine + broad * 0.5);
      diffuseColor.rgb = mix(stone, vec3(0.07, 0.068, 0.055), joint * 0.75);
    `,
    settings: { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide },
  });
  return laidOut(material);
}

/** Jalan Ijen's verge: grass by the kerb, a pale path with dark lines, grass again. */
function avenue() {
  const material = surface("concrete", {
    metres: 2.1,
    header: ZONES + "varying vec2 vLaid;",
    uniforms: { zones: { value: zones() } },
    finish: /* glsl */ `
      vec2 p = mat2(0.8, 0.6, -0.6, 0.8) * mod(vWorld.xz, 512.0);
      float away = vViewPosition.z;
      float clumps = hills(p * 0.7) * 0.4 + mix(hills(p * 2.3), 0.5, smoothstep(35.0, 90.0, away)) * 0.35 + mix(hills(p * 11.0), 0.5, smoothstep(4.0, 14.0, away)) * 0.25;
      float grain = mix(hills(p * 70.0), 0.5, smoothstep(2.0, 9.0, away));
      vec3 blades = mix(vec3(0.05, 0.09, 0.012), vec3(0.15, 0.2, 0.038), clumps * 0.7 + grain * 0.4);
      float soft = clamp(away * 0.002, 0.004, 0.06);
      float path = smoothstep(2.2 - soft, 2.2 + soft, vLaid.y) * (1.0 - smoothstep(4.4 - soft, 4.4 + soft, vLaid.y));
      float line = 1.0 - smoothstep(0.14, 0.15 + soft, abs(fract(vLaid.x / 4.2) - 0.5) * 4.2);
      line = max(line, 1.0 - smoothstep(0.05, 0.055 + soft, min(abs(vLaid.y - 2.4), abs(vLaid.y - 4.2))));
      vec2 near = min(fract(vLaid / 0.3), 1.0 - fract(vLaid / 0.3));
      float joint = (1.0 - smoothstep(0.015, 0.03, min(near.x, near.y))) * (1.0 - smoothstep(5.0, 16.0, away));
      float dust = sampledDiffuseColor.g * 4.0 - 1.0;
      vec3 stone = mix(vec3(0.42, 0.33, 0.27), vec3(0.13, 0.115, 0.105), line) * (1.0 + dust * 0.4) * (0.72 + broad * 1.1) * (1.0 - joint * 0.4);
      diffuseColor.rgb = mix(blades, stone, path);
    `,
    settings: { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, side: THREE.DoubleSide },
  });
  return laidOut(material);
}

/** Passes metres along and away from the kerb to the finish. */
function laidOut(material: THREE.Material) {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, gl) => {
    before(shader, gl);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 laidAt;\nvarying vec2 vLaid;")
      .replace("#include <uv_vertex>", "#include <uv_vertex>\nvLaid = laidAt;");
  };
  return material;
}

/** Whether a spot lies in the kampung behind Kayutangan. */
const YARDS = /* glsl */ `
uniform vec2 kampung[${KAMPUNG.length}];
bool inYards(vec2 p) {
  if (p.x < 60.0 || p.x > 173.0 || p.y < 531.0 || p.y > 662.0) return false;
  bool inside = false;
  vec2 b = kampung[${KAMPUNG.length - 1}];
  for (int i = 0; i < ${KAMPUNG.length}; i++) {
    vec2 a = kampung[i];
    if ((a.y > p.y) != (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    b = a;
  }
  return inside;
}`;

export function createSurfaces() {
  const place = { zones: { value: zones() } };
  return {
    /** Pale plaster, tinted by vertex or instance colour. */
    plaster: surface("wall", { metres: 2.4, measured: true, finish: WEATHERED, relief: COATED, settings: { normalScale: new THREE.Vector2(1.5, 1.5) } }),
    /** The same, for merged meshes that carry their tint per vertex. */
    plasterTinted: surface("wall", { metres: 2.4, measured: true, finish: WEATHERED, relief: COATED, settings: { vertexColors: true, normalScale: new THREE.Vector2(1.5, 1.5) } }),
    /** Oil paint on steel and timber: doors, shutters, window frames. */
    /** The same on buildings that are kept in good paint. */
    plasterFresh: surface("wall", { metres: 2.4, measured: true, finish: FRESH, relief: COATED, settings: { vertexColors: true, normalScale: new THREE.Vector2(1.1, 1.1) } }),
    enamel: surface("plaster", {
      metres: 1.7,
      finish: /* glsl */ `
        float rub = (sampledDiffuseColor.g * 4.13 - 1.0) * 0.7 + (texture2D(map, vec2((vWorld.x + vWorld.z) * 0.5, vWorld.y * 0.06)).g * 4.13 - 1.0) * 1.1;
        diffuseColor.rgb = vColor.rgb * (1.0 + rub);
        // Rust and hands near the ground.
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.085, 0.06), smoothstep(0.75, 0.15, vWorld.y + rub * 0.8) * 0.5);
      `,
      settings: { normalScale: new THREE.Vector2(0.15, 0.15), roughness: 0.62 },
    }),
    lanes: lanes(),
    tiles: surface("plaster", { metres: 2.4, ...TILED, settings: { vertexColors: true, side: THREE.DoubleSide } }),
    /** Dark on main roads, pale worn cement in the lanes behind them. */
    asphalt: surface("asphalt", {
      metres: 5,
      header: ZONES + WET_GLSL + "float wet;",
      uniforms: place,
      relief: "normal = normalize(mix(normal, nonPerturbedNormal, wet * 0.8));\nroughnessFactor = mix(roughnessFactor * 0.85, 0.16, wet);",
      finish: /* glsl */ `
        wet = wetness(vWorld.xz) * (1.0 - smoothstep(60.0, 220.0, vViewPosition.z) * 0.5);
        vec3 zone = zoneAt(vWorld.xz);
        // The workshop's yard is as black as the road before it.
        vec2 yard = mat2(${cos(SITE.facing)}, ${sin(SITE.facing)}, ${sin(-SITE.facing)}, ${cos(SITE.facing)}) * (vWorld.xz - vec2(${SITE.x}, ${SITE.z}));
        if (yard.x > ${APRON.x0 - 0.1} && yard.x < ${APRON.x1 + 0.1} && yard.y > -0.1 && yard.y < ${APRON.kerb + 0.1}) zone.x = -3.2;
        float lane = smoothstep(0.5, 4.0, zone.x);
        float away = vViewPosition.z;
        // Sun-bleached and brown with dust, coarse stones showing.
        float stones = diffuseColor.g * 5.2;
        vec3 worn = mix(vec3(0.118, 0.110, 0.099), vec3(0.158, 0.146, 0.128), clamp(broad * 5.5 - 0.3, 0.0, 1.0)) * (0.55 + stones * 0.45);
        // Old repairs: straight-edged pieces of darker or paler asphalt.
        vec2 p = mat2(0.99, 0.13, -0.13, 0.99) * vWorld.xz;
        vec2 cell = floor(p / vec2(7.0, 5.0));
        vec2 part = fract(p / vec2(7.0, 5.0)) * vec2(7.0, 5.0);
        float luck = speck(cell);
        vec2 half_ = vec2(0.8 + 2.0 * speck(cell + 3.1), 0.6 + 1.2 * speck(cell + 7.7));
        vec2 off = abs(part - vec2(3.5, 2.5)) - half_;
        float edge = max(off.x, off.y);
        float patch_ = step(0.80, luck) * step(edge, 0.0);
        worn *= mix(1.0, luck > 0.9 ? 0.62 : 0.80, patch_);
        float tar = step(0.80, luck) * (1.0 - smoothstep(0.015, 0.05, abs(edge)));
        // Cracks run where slow noise crosses its middle.
        float crack = abs(hills(p * 0.55 + hills(p * 2.7) * 0.7) - 0.5);
        crack = (1.0 - smoothstep(0.0025, 0.009, crack)) * smoothstep(0.45, 0.62, hills(p * 0.11 + 40.0)) * (1.0 - smoothstep(16.0, 45.0, away));
        worn *= 1.0 - 0.6 * max(crack, tar * 0.75);
        // Wheels polish two dark lines, oil drips between them, dust stays at the kerb.
        float kerb = -zone.x;
        worn *= 1.0 - 0.16 * smoothstep(0.9, 0.0, abs(kerb - 1.9)) - 0.12 * smoothstep(0.8, 0.0, abs(kerb - 4.9));
        worn *= 1.0 - 0.35 * smoothstep(0.58, 0.8, hills(p * 0.9)) * smoothstep(0.55, 0.75, hills(p * 0.16 + 9.0));
        worn = mix(worn, vec3(0.19, 0.165, 0.13), smoothstep(0.75, 0.05, kerb) * 0.45 * (1.0 - lane));
        vec3 cement = diffuseColor.rgb * vec3(1.9, 1.8, 1.62) * (0.62 + broad * 2.6);
        diffuseColor.rgb = mix(worn, cement, lane);
        // Wet stone is darker.
        diffuseColor.rgb *= mix(1.0, 0.45, wet);
      `,
    }),
    /** Pink concrete slabs along the main streets. u runs along the kerb, v away from it, in metres. */
    slabs: walkway(),
    promenade: promenade(),
    avenue: avenue(),
    /** Pavers beside main roads, bare earth and grass elsewhere, lawns in parks. */
    ground: surface("pavers", {
      metres: 2.2,
      header: ZONES + "float paved;" + YARDS,
      uniforms: { ...place, kampung: { value: KAMPUNG.map(({ x, z }) => new THREE.Vector2(x, z)) } },
      finish: /* glsl */ `
        // The Tugu's pond is dug out here.
        if (distance(vWorld.xz, vec2(-1.4, 1.9)) < 27.4) discard;
        vec3 zone = zoneAt(vWorld.xz);
        // Turned, so the grid of the noise never lines up with a street.
        vec2 p = mat2(0.8, 0.6, -0.6, 0.8) * mod(vWorld.xz, 512.0);
        // Detail finer than a pixel would shimmer, so it fades with distance.
        float away = vViewPosition.z;
        float clumps = mix(hills(p * 0.7), 0.5, smoothstep(120.0, 300.0, away)) * 0.4
          + mix(hills(p * 2.3), 0.5, smoothstep(35.0, 90.0, away)) * 0.35
          + mix(hills(p * 11.0), 0.5, smoothstep(4.0, 14.0, away)) * 0.25;
        float grain = mix(hills(p * 70.0), 0.5, smoothstep(2.0, 9.0, away));
        float wide = hills(p * 0.045) * 0.6 + hills(p * 0.19) * 0.4;
        paved = 1.0 - smoothstep(2.7, 3.0, zone.x + (clumps - 0.5) * 0.5);
        vec3 blades = mix(vec3(0.045, 0.075, 0.014), vec3(0.14, 0.175, 0.045), clumps * 0.7 + grain * 0.4);
        vec3 soil = mix(vec3(0.1, 0.088, 0.066), vec3(0.2, 0.18, 0.14), clumps * 0.6 + grain * 0.4);
        // Grass keeps away from the lanes, where feet and wheels pass.
        float lawn = smoothstep(0.42, 0.58, wide + (clumps - 0.5) * 0.35 + smoothstep(1.0, 9.0, zone.z) * 0.12);
        lawn = max(lawn * 0.9, smoothstep(0.35, 0.65, zone.y + (clumps - 0.5) * 0.2));
        vec3 wild = mix(soil, blades, lawn);
        // Between the houses of the kampung the ground is trodden cement with moss in it.
        if (inYards(vWorld.xz)) {
          vec3 cement = mix(vec3(0.15, 0.145, 0.13), vec3(0.24, 0.232, 0.21), clumps * 0.7 + grain * 0.3);
          wild = mix(cement, vec3(0.075, 0.095, 0.045), smoothstep(0.55, 0.75, wide + (clumps - 0.5) * 0.7) * 0.7);
          paved = 0.0;
        }
        diffuseColor.rgb = mix(wild, diffuseColor.rgb * (0.95 + broad * 1.1), paved);
      `,
      relief: "normal = normalize(mix(nonPerturbedNormal, normal, paved));\nroughnessFactor = mix(1.0, roughnessFactor, paved);",
    }),
    /** Road paint, worn through to the asphalt under it. */
    paint: surface("asphalt", {
      metres: 5,
      finish: /* glsl */ `
        float wear = smoothstep(0.02, 0.13, texture2D(map, vMapUv * 0.63).g) * smoothstep(0.03, 0.11, fine);
        wear *= 0.78 + 0.22 * smoothstep(0.05, 0.12, texture2D(map, vMapUv * 3.1).g);
        diffuseColor.rgb = mix(vec3(0.13, 0.12, 0.105), vColor.rgb * 0.8, wear * 0.9);
      `,
      settings: { vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 },
    }),
    /** Paths, courts and sand in the parks. */
    paving: surface("pavers", {
      metres: 2.2,
      finish: "diffuseColor.rgb *= 2.2 * (0.8 + broad * 1.6);",
      settings: { vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 },
    }),
    metal: surface("metal", { metres: 1.6, settings: { vertexColors: true, metalness: 0.3 } }),
  };
}
export type Surfaces = ReturnType<typeof createSurfaces>;
