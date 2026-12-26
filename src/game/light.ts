// Light by the hour, shared by sky, haze, sun, lamps and wet streets. Every
// material sees the same few values, so the whole town changes together.
import * as THREE from "three";
import { sunAt } from "./clock.ts";
import { BOUNDS, NORTH } from "./layout.ts";

type Rgb = readonly [number, number, number];
interface Hour {
  /** Height of the sun in degrees. */
  up: number;
  /** Air away from the sun, and towards it. */
  haze: Rgb;
  glow: Rgb;
  /** Sky halfway up, away from the sun and towards it, and overhead. */
  middle: Rgb;
  near: Rgb;
  top: Rgb;
  /** Clouds: shaded and lit, each away from the sun and towards it. */
  dark: Rgb;
  darkNear: Rgb;
  lit: Rgb;
  litNear: Rgb;
  /** What the ground gives back to walls and undersides. */
  ground: Rgb;
  sun: Rgb;
  /** 0: lamps off. 1: night. */
  lamps: number;
  wet: number;
  exposure: number;
}
const HOURS: Hour[] = [
  { up: -90, haze: [0.115, 0.085, 0.19], glow: [0.115, 0.085, 0.19], middle: [0.052, 0.05, 0.135], near: [0.054, 0.052, 0.135], top: [0.016, 0.028, 0.075], dark: [0.035, 0.04, 0.065], darkNear: [0.035, 0.04, 0.065], lit: [0.17, 0.135, 0.24], litNear: [0.17, 0.135, 0.24], ground: [0.045, 0.045, 0.05], sun: [0.95, 1.2, 1.8], lamps: 1, wet: 0.7, exposure: 1.6 },
  { up: -13, haze: [0.16, 0.1, 0.23], glow: [0.26, 0.12, 0.24], middle: [0.075, 0.06, 0.165], near: [0.1, 0.066, 0.175], top: [0.024, 0.032, 0.1], dark: [0.038, 0.042, 0.07], darkNear: [0.04, 0.042, 0.07], lit: [0.24, 0.14, 0.27], litNear: [0.3, 0.15, 0.27], ground: [0.05, 0.048, 0.052], sun: [0.8, 1.0, 1.55], lamps: 1, wet: 0.7, exposure: 1.55 },
  { up: -5, haze: [0.34, 0.18, 0.36], glow: [1.0, 0.36, 0.34], middle: [0.21, 0.15, 0.36], near: [0.5, 0.22, 0.36], top: [0.055, 0.065, 0.2], dark: [0.12, 0.085, 0.18], darkNear: [0.2, 0.1, 0.18], lit: [0.5, 0.2, 0.36], litNear: [1.1, 0.34, 0.36], ground: [0.06, 0.05, 0.05], sun: [0.05, 0.03, 0.03], lamps: 1, wet: 0.6, exposure: 1.3 },
  { up: 2, haze: [0.5, 0.35, 0.36], glow: [1.4, 0.6, 0.24], middle: [0.29, 0.3, 0.44], near: [0.92, 0.54, 0.33], top: [0.08, 0.15, 0.32], dark: [0.17, 0.16, 0.22], darkNear: [0.4, 0.23, 0.2], lit: [0.86, 0.42, 0.36], litNear: [2.2, 0.8, 0.3], ground: [0.16, 0.12, 0.11], sun: [2.6, 0.95, 0.3], lamps: 0.5, wet: 0.35, exposure: 1.12 },
  { up: 17, haze: [0.6, 0.54, 0.5], glow: [1.25, 0.78, 0.44], middle: [0.4, 0.46, 0.58], near: [0.92, 0.7, 0.52], top: [0.13, 0.24, 0.47], dark: [0.34, 0.33, 0.36], darkNear: [0.54, 0.4, 0.35], lit: [1.0, 0.74, 0.55], litNear: [2.2, 1.3, 0.66], ground: [0.29, 0.23, 0.18], sun: [6, 3.0, 1.35], lamps: 0.12, wet: 0.12, exposure: 1 },
  { up: 36, haze: [0.6, 0.62, 0.7], glow: [1, 0.84, 0.68], middle: [0.42, 0.52, 0.74], near: [0.75, 0.72, 0.72], top: [0.14, 0.27, 0.56], dark: [0.46, 0.48, 0.56], darkNear: [0.6, 0.56, 0.56], lit: [1.05, 0.98, 0.92], litNear: [1.7, 1.45, 1.1], ground: [0.32, 0.28, 0.23], sun: [6, 4.4, 2.9], lamps: 0, wet: 0.05, exposure: 0.9 },
  { up: 58, haze: [0.62, 0.71, 0.82], glow: [0.86, 0.86, 0.86], middle: [0.36, 0.53, 0.82], near: [0.5, 0.62, 0.84], top: [0.12, 0.27, 0.6], dark: [0.56, 0.61, 0.69], darkNear: [0.62, 0.65, 0.7], lit: [1.2, 1.18, 1.12], litNear: [1.45, 1.4, 1.3], ground: [0.34, 0.32, 0.28], sun: [6, 5.1, 4], lamps: 0, wet: 0, exposure: 0.88 },
];

const colour = () => new THREE.Color();
/** Read by every shader. Change them through setLight only. */
export const day = {
  sunward: { value: new THREE.Vector3(0, 1, 0) },
  sunGlow: { value: colour() },
  lampsOn: { value: 0 },
  wetWeather: { value: 1 },
  /** Rain water on everything that lies open to the sky: 0 dry, 1 soaked. */
  soaked: { value: 0 },
  /** Light from street lamps and shop fronts as seen from above; City.tsx paints it. */
  lampMap: { value: null as THREE.Texture | null },
};
/** For the painted sky. */
export const sky = {
  haze: { value: colour() },
  middle: { value: colour() },
  near: { value: colour() },
  top: { value: colour() },
  dark: { value: colour() },
  darkNear: { value: colour() },
  lit: { value: colour() },
  litNear: { value: colour() },
  ground: { value: colour() },
  stars: { value: 0 },
  overcast: { value: 0 },
  moon: { value: new THREE.Vector3() },
};
/** Sunlight, or moonlight at night: where it comes from, and how strong it is. */
export const beam = { from: new THREE.Vector3(0, 1, 0), colour: colour(), exposure: 1 };

/** A full moon in the east: ahead of you on the way from home to the shop. */
const MOON = new THREE.Vector3(0.22, 0.52, -0.83).normalize();
const [cos, sin] = [Math.cos(NORTH), Math.sin(NORTH)];
/** On the map north is turned: `north` radians between -z and true north. */
const toTown = (east: number, north: number, up: number, into: THREE.Vector3) =>
  into.set(east * cos - north * sin, up, -(north * cos + east * sin));

/** Heavy clouds: 0 as the hour has it, 1 a downpour. Set it before setLight. */
export const weather = { rain: 0 };
const grey = colour();
/** How wet streets are at this hour without any rain. */
let damp = 1;
/** Water follows the rain from one frame to the next; the sky only changes now and then. */
export function setWet(wet: number) {
  day.soaked.value = wet;
  day.wetWeather.value = Math.max(damp, wet);
}

const listeners = new Set<(lamps: number) => void>();
/** Calls back with how far the lamps are on, now and after every change. */
export function onLight(run: (lamps: number) => void) {
  listeners.add(run);
  run(day.lampsOn.value);
  return () => void listeners.delete(run);
}

export function setLight(hour: number) {
  const { east, north, up } = sunAt(hour);
  toTown(east, north, up, day.sunward.value);
  const height = THREE.MathUtils.radToDeg(Math.asin(up));
  const next = Math.max(1, HOURS.findIndex((h) => h.up > height)) || HOURS.length - 1;
  const [a, b] = [HOURS[next - 1]!, HOURS[next]!];
  const t = THREE.MathUtils.clamp((height - a.up) / (b.up - a.up), 0, 1);
  const between = (into: THREE.Color, key: Exclude<keyof Hour, "up" | "lamps" | "wet" | "exposure">) =>
    into.fromArray(a[key].map((v, i) => v + (b[key][i]! - v) * t));
  for (const key of ["haze", "middle", "near", "top", "dark", "darkNear", "lit", "litNear", "ground"] as const) between(sky[key].value, key);
  between(day.sunGlow.value, "glow");
  between(beam.colour, "sun");
  day.lampsOn.value = a.lamps + (b.lamps - a.lamps) * t;
  damp = a.wet + (b.wet - a.wet) * t;
  beam.exposure = a.exposure + (b.exposure - a.exposure) * t;
  if (weather.rain > 0) {
    // Rain takes the colour out of the sky and the edge off the sun, and wets the street.
    const heavy = weather.rain;
    for (const key of ["haze", "middle", "near", "top", "dark", "darkNear", "lit", "litNear", "ground"] as const) {
      const { value } = sky[key];
      const lightness = (value.r * 0.3 + value.g * 0.5 + value.b * 0.2) * (/lit/i.test(key) ? 0.5 : 0.78);
      value.lerp(grey.setRGB(lightness * 0.96, lightness, lightness * 1.05), heavy * 0.92);
    }
    const lightness = day.sunGlow.value.r * 0.2 + day.sunGlow.value.g * 0.4;
    day.sunGlow.value.lerp(grey.setRGB(lightness, lightness, lightness * 1.04), heavy * 0.85);
    beam.colour.multiplyScalar(1 - 0.72 * heavy);
    beam.exposure *= 1 + 0.12 * heavy;
    day.lampsOn.value = Math.max(day.lampsOn.value, 0.6 * heavy);
  }
  day.wetWeather.value = Math.max(damp, day.soaked.value);
  sky.overcast.value = weather.rain;
  sky.stars.value = (1 - weather.rain) * THREE.MathUtils.smoothstep(-height, 5, 14);
  sky.moon.value.copy(MOON);
  beam.from.copy(height > -4 ? day.sunward.value : MOON);
  // Light that skims the ground would throw endless shadows.
  if (height > -4) beam.from.y = Math.max(beam.from.y, 0.1);
  beam.from.normalize();
  for (const run of listeners) run(day.lampsOn.value);
}

/** How wet the ground is at a spot in town, from 0 to 1: puddles with drier parts between. */
export const WET_GLSL = /* glsl */ `
  uniform float wetWeather;
  float drop(vec2 p) { return fract(sin(dot(mod(p, 289.0), vec2(12.9898, 78.233))) * 43758.5453); }
  float pool(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(drop(i), drop(i + vec2(1, 0)), f.x), mix(drop(i + vec2(0, 1)), drop(i + 1.0), f.x), f.y);
  }
  float wetness(vec2 p) {
    float at = pool(p * 0.21) * 0.6 + pool(p * 0.83 + 9.0) * 0.28 + pool(p * 3.1) * 0.12;
    return smoothstep(0.76 - 0.4 * wetWeather, 0.94 - 0.28 * wetWeather, at);
  }
`;

// Hands the shared values to every material, whatever else it changes in its shader.
Object.defineProperty(THREE.Material.prototype, "onBeforeCompile", {
  configurable: true,
  get(this: THREE.Material & { ownCompile?: THREE.Material["onBeforeCompile"] }) {
    const own = this.ownCompile;
    return (shader: THREE.WebGLProgramParametersWithUniforms, gl: THREE.WebGLRenderer) => {
      Object.assign(shader.uniforms, day);
      own?.(shader, gl);
    };
  },
  set(this: THREE.Material & { ownCompile?: unknown }, run: unknown) {
    this.ownCompile = run;
  },
});
THREE.Material.prototype.customProgramCacheKey = function (this: THREE.Material & { ownCompile?: unknown }) {
  return String(this.ownCompile ?? "");
};

const chunks = THREE.ShaderChunk;
chunks.fog_pars_vertex = chunks.fog_pars_vertex.replace("varying float vFogDepth;", "varying float vFogDepth;\n\tvarying vec3 vFogRay;");
chunks.fog_vertex = chunks.fog_vertex.replace("vFogDepth = - mvPosition.z;", "vFogDepth = - mvPosition.z;\n\tvFogRay = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;");
chunks.fog_pars_fragment = chunks.fog_pars_fragment.replace("varying float vFogDepth;", "varying float vFogDepth;\n\tvarying vec3 vFogRay;\n\tuniform vec3 sunGlow;\n\tuniform vec3 sunward;");
chunks.fog_fragment = chunks.fog_fragment.replace(
  "gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );",
  /* glsl */ `float towardsSun = pow(max(dot(normalize(vFogRay), normalize(vec3(sunward.x, max(sunward.y, 0.02), sunward.z))), 0.0), 3.0);
	gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(fogColor, sunGlow, towardsSun), fogFactor);`,
);

// Hundreds of lamps would be far too many real lights. Their light on the town is
// one picture seen from above, which reaches walls, trees, cars and people alike.
/**
 * Dusk does not switch on a whole town at once. Every window has its own moment, and street
 * lamps come on one stretch after another, together with their light on the ground. A faint
 * glow is there from the late afternoon.
 */
export const DUSK_GLSL = /* glsl */ `
float switched(float seed) {
  float turn = 0.3 + 0.52 * seed;
  return min(lampsOn, 0.12) + 0.88 * smoothstep(turn, turn + 0.02, lampsOn) * mix(0.62, 1.0, lampsOn);
}
float litAt(vec2 at) { return switched(0.5 + 0.5 * sin(at.x * 0.047 + 2.0 * sin(at.y * 0.031))); }
`;
/** The same for the program: how bright something is whose moment is `seed`. */
export const switched = (seed: number, lamps: number) => Math.min(lamps, 0.12) + 0.88 * THREE.MathUtils.smoothstep(lamps, 0.3 + 0.52 * seed, 0.32 + 0.52 * seed) * (0.62 + 0.38 * lamps);
chunks.lights_pars_begin = /* glsl */ `
uniform float lampsOn;
${DUSK_GLSL}
uniform sampler2D lampMap;
vec3 lampLight(vec3 at, vec3 face) {
  vec2 spot = (at.xz - vec2(${BOUNDS.x0}.0, ${BOUNDS.z0}.0)) / vec2(${BOUNDS.x1 - BOUNDS.x0}.0, ${BOUNDS.z1 - BOUNDS.z0}.0);
  vec3 light = texture2D(lampMap, spot).rgb;
  // Many lamps close together do not add up to daylight.
  light /= 1.0 + 0.7 * max(light.r, max(light.g, light.b));
  return light * (light + 0.16) * litAt(at.xz) * 17.0 * mix(0.74, 1.0, max(face.y, 0.0)) * mix(1.0, 0.3, max(-face.y, 0.0)) * exp(-max(at.y - 3.2, 0.0) * 0.42);
}
${chunks.lights_pars_begin}`;
chunks.lights_fragment_end += /* glsl */ `
#if defined( STANDARD )
{
  vec3 townAt = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
  vec3 townFace = (vec4(normal, 0.0) * viewMatrix).xyz;
  reflectedLight.indirectDiffuse += lampLight(townAt, townFace) * BRDF_Lambert(diffuseColor.rgb * (1.0 - metalnessFactor));
}
#endif
`;

// Film response, then a light grade: warm highlights over slightly violet shade.
chunks.tonemapping_pars_fragment = chunks.tonemapping_pars_fragment.replace(
  "vec3 CustomToneMapping( vec3 color ) { return color; }",
  /* glsl */ `vec3 CustomToneMapping( vec3 color ) {
    color = ACESFilmicToneMapping( color );
    float light = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
    color = mix( vec3( light ), color, 1.1 );
    color *= mix( vec3( 0.95, 0.94, 1.05 ), vec3( 1.03, 1.0, 0.96 ), smoothstep( 0.03, 0.45, light ) );
    return clamp( color, 0.0, 1.0 );
  }`,
);
