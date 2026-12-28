// Light by the hour, shared by sky, haze, sun, lamps and wet streets. Every
// material sees the same few values, so the whole town changes together.
import * as THREE from "three";
import { NOON, sunAt } from "./clock.ts";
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
  /** Thickness of the air, 1 on a plain day. */
  mist: number;
  exposure: number;
}
const NIGHT: Hour[] = [
  { up: -90, haze: [0.06, 0.085, 0.15], glow: [0.06, 0.085, 0.15], middle: [0.022, 0.042, 0.1], near: [0.023, 0.043, 0.1], top: [0.007, 0.016, 0.048], dark: [0.02, 0.03, 0.055], darkNear: [0.02, 0.03, 0.055], lit: [0.085, 0.112, 0.18], litNear: [0.085, 0.112, 0.18], ground: [0.04, 0.045, 0.055], sun: [1.1, 1.55, 2.3], lamps: 1, wet: 0.7, mist: 1, exposure: 1.7 },
  { up: -13, haze: [0.1, 0.105, 0.19], glow: [0.32, 0.17, 0.2], middle: [0.035, 0.055, 0.125], near: [0.07, 0.07, 0.14], top: [0.01, 0.02, 0.062], dark: [0.025, 0.034, 0.062], darkNear: [0.032, 0.036, 0.062], lit: [0.13, 0.12, 0.2], litNear: [0.24, 0.14, 0.2], ground: [0.045, 0.046, 0.054], sun: [0.9, 1.25, 1.9], lamps: 1, wet: 0.7, mist: 1, exposure: 1.6 },
];
const NOON_LIGHT: Hour =
  { up: 58, haze: [0.5, 0.64, 0.8], glow: [0.78, 0.82, 0.86], middle: [0.24, 0.45, 0.82], near: [0.4, 0.56, 0.84], top: [0.055, 0.19, 0.54], dark: [0.5, 0.56, 0.65], darkNear: [0.56, 0.6, 0.66], lit: [1.3, 1.3, 1.26], litNear: [1.6, 1.55, 1.45], ground: [0.3, 0.28, 0.24], sun: [8, 7, 5.6], lamps: 0, wet: 0, mist: 0.85, exposure: 0.72 };
/** Cool shade, pale gold sun and mist low over the streets. */
const MORNING: Hour[] = [...NIGHT,
  { up: -5, haze: [0.26, 0.27, 0.4], glow: [1, 0.5, 0.36], middle: [0.13, 0.2, 0.36], near: [0.42, 0.33, 0.38], top: [0.035, 0.08, 0.21], dark: [0.09, 0.11, 0.18], darkNear: [0.2, 0.15, 0.19], lit: [0.42, 0.32, 0.4], litNear: [1.05, 0.5, 0.4], ground: [0.06, 0.055, 0.06], sun: [0.05, 0.035, 0.035], lamps: 1, wet: 0.55, mist: 1.5, exposure: 1.3 },
  { up: 2, haze: [0.5, 0.5, 0.55], glow: [1.35, 0.82, 0.5], middle: [0.28, 0.4, 0.56], near: [0.8, 0.64, 0.54], top: [0.08, 0.2, 0.42], dark: [0.2, 0.23, 0.31], darkNear: [0.42, 0.32, 0.3], lit: [0.85, 0.62, 0.56], litNear: [1.8, 1.05, 0.65], ground: [0.16, 0.15, 0.15], sun: [3, 1.75, 0.95], lamps: 0.4, wet: 0.35, mist: 1.9, exposure: 1.08 },
  { up: 17, haze: [0.6, 0.66, 0.72], glow: [1.15, 0.92, 0.68], middle: [0.34, 0.5, 0.7], near: [0.78, 0.72, 0.66], top: [0.09, 0.25, 0.54], dark: [0.37, 0.42, 0.5], darkNear: [0.52, 0.48, 0.48], lit: [1.05, 0.95, 0.86], litNear: [1.8, 1.5, 1.1], ground: [0.26, 0.25, 0.22], sun: [7.2, 5, 3.1], lamps: 0, wet: 0.15, mist: 1.5, exposure: 0.92 },
  { up: 36, haze: [0.56, 0.66, 0.78], glow: [0.92, 0.86, 0.76], middle: [0.28, 0.48, 0.78], near: [0.58, 0.62, 0.72], top: [0.07, 0.22, 0.56], dark: [0.46, 0.52, 0.61], darkNear: [0.57, 0.57, 0.61], lit: [1.2, 1.15, 1.08], litNear: [1.65, 1.5, 1.25], ground: [0.3, 0.28, 0.24], sun: [8, 6.3, 4.4], lamps: 0, wet: 0.05, mist: 1.15, exposure: 0.8 },
  NOON_LIGHT,
];
/** Honey light and long shadows, then an orange edge under a deep blue sky. */
const EVENING: Hour[] = [...NIGHT,
  { up: -5, haze: [0.24, 0.2, 0.33], glow: [1.25, 0.46, 0.22], middle: [0.1, 0.14, 0.28], near: [0.42, 0.25, 0.3], top: [0.025, 0.05, 0.15], dark: [0.07, 0.075, 0.14], darkNear: [0.2, 0.11, 0.14], lit: [0.34, 0.2, 0.28], litNear: [1.3, 0.42, 0.25], ground: [0.06, 0.05, 0.05], sun: [0.05, 0.03, 0.03], lamps: 1, wet: 0.5, mist: 1, exposure: 1.3 },
  { up: 2, haze: [0.5, 0.4, 0.38], glow: [1.9, 0.78, 0.22], middle: [0.24, 0.32, 0.46], near: [1.05, 0.6, 0.28], top: [0.05, 0.14, 0.32], dark: [0.16, 0.17, 0.24], darkNear: [0.42, 0.24, 0.18], lit: [0.95, 0.5, 0.3], litNear: [2.6, 0.95, 0.26], ground: [0.18, 0.15, 0.14], sun: [4.2, 1.55, 0.42], lamps: 0.5, wet: 0.2, mist: 1.1, exposure: 1.24 },
  { up: 17, haze: [0.62, 0.52, 0.42], glow: [1.6, 0.92, 0.4], middle: [0.33, 0.45, 0.58], near: [1, 0.72, 0.44], top: [0.08, 0.22, 0.48], dark: [0.32, 0.32, 0.36], darkNear: [0.55, 0.4, 0.3], lit: [1.15, 0.82, 0.52], litNear: [2.4, 1.4, 0.6], ground: [0.3, 0.22, 0.15], sun: [8.4, 3.9, 1.35], lamps: 0.12, wet: 0.05, mist: 1.1, exposure: 0.95 },
  { up: 36, haze: [0.56, 0.6, 0.66], glow: [1.05, 0.86, 0.62], middle: [0.32, 0.48, 0.74], near: [0.72, 0.68, 0.64], top: [0.075, 0.22, 0.54], dark: [0.44, 0.47, 0.54], darkNear: [0.58, 0.53, 0.5], lit: [1.15, 1.04, 0.9], litNear: [1.8, 1.5, 1.05], ground: [0.32, 0.27, 0.21], sun: [8, 5.5, 3.1], lamps: 0, wet: 0.02, mist: 1, exposure: 0.84 },
  NOON_LIGHT,
];

const colour = () => new THREE.Color();
/** Read by every shader. Change them through setLight only. */
export const day = {
  sunward: { value: new THREE.Vector3(0, 1, 0) },
  sunGlow: { value: colour() },
  lampsOn: { value: 0 },
  /** The same for whatever has a battery: it stays on when the power fails. */
  nightOn: { value: 0 },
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
export const beam = { from: new THREE.Vector3(0, 1, 0), colour: colour(), exposure: 1, mist: 1 };

/** A full moon in the east: ahead of you on the way from home to the shop. */
const MOON = new THREE.Vector3(0.22, 0.52, -0.83).normalize();
const [cos, sin] = [Math.cos(NORTH), Math.sin(NORTH)];
/** On the map north is turned: `north` radians between -z and true north. */
const toTown = (east: number, north: number, up: number, into: THREE.Vector3) =>
  into.set(east * cos - north * sin, up, -(north * cos + east * sin));

/** Rain, clouds and thunder, each from 0 to 1. Set them before setLight. */
export const weather = { rain: 0, cloud: 0, storm: 0 };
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

const nightly = new Set<(lamps: number) => void>();
/** The same for vehicles, torches and leaves, which do not care about the mains. */
export function onNight(run: (lamps: number) => void) {
  nightly.add(run);
  run(day.nightOn.value);
  return () => void nightly.delete(run);
}
/** How much power the town has: 1 as always, 0 none. Going down, it takes one stretch of a street after the other. */
let power = 1;
export function setPower(much: number) {
  if (much === power) return;
  power = much;
  setLight(latest);
}
let latest = NOON;

export function setLight(hour: number) {
  latest = hour;
  const { east, north, up } = sunAt(hour);
  toTown(east, north, up, day.sunward.value);
  const height = THREE.MathUtils.radToDeg(Math.asin(up));
  const HOURS = hour > 1 && hour < NOON ? MORNING : EVENING;
  const next = Math.max(1, HOURS.findIndex((h) => h.up > height)) || HOURS.length - 1;
  const [a, b] = [HOURS[next - 1]!, HOURS[next]!];
  const t = THREE.MathUtils.clamp((height - a.up) / (b.up - a.up), 0, 1);
  const between = (into: THREE.Color, key: Exclude<keyof Hour, "up" | "lamps" | "wet" | "mist" | "exposure">) =>
    into.fromArray(a[key].map((v, i) => v + (b[key][i]! - v) * t));
  for (const key of ["haze", "middle", "near", "top", "dark", "darkNear", "lit", "litNear", "ground"] as const) between(sky[key].value, key);
  between(day.sunGlow.value, "glow");
  between(beam.colour, "sun");
  day.lampsOn.value = a.lamps + (b.lamps - a.lamps) * t;
  damp = a.wet + (b.wet - a.wet) * t;
  beam.exposure = a.exposure + (b.exposure - a.exposure) * t;
  beam.mist = a.mist + (b.mist - a.mist) * t;
  // Clouds alone dim the day and soften shadows; rain takes away what is left of the sun.
  const heavy = Math.min(1, weather.cloud * 0.7 + weather.rain * 0.3);
  if (heavy > 0) {
    // They take the colour out of the sky and the edge off the sun.
    for (const key of ["haze", "middle", "near", "top", "dark", "darkNear", "lit", "litNear", "ground"] as const) {
      const { value } = sky[key];
      const lightness = (value.r * 0.3 + value.g * 0.5 + value.b * 0.2) * (/lit/i.test(key) ? 0.5 : 0.78) * (1 - 0.3 * weather.storm);
      value.lerp(grey.setRGB(lightness * 0.96, lightness, lightness * 1.05), heavy * 0.92);
    }
    const lightness = day.sunGlow.value.r * 0.2 + day.sunGlow.value.g * 0.4;
    day.sunGlow.value.lerp(grey.setRGB(lightness, lightness, lightness * 1.04), heavy * 0.85);
    beam.colour.multiplyScalar(1 - 0.72 * heavy);
    beam.exposure *= 1 + 0.12 * heavy;
    day.lampsOn.value = Math.max(day.lampsOn.value, 0.6 * weather.rain, 0.8 * weather.storm);
  }
  day.wetWeather.value = Math.max(damp, day.soaked.value);
  sky.overcast.value = heavy;
  sky.stars.value = (1 - heavy) * THREE.MathUtils.smoothstep(-height, 5, 14);
  sky.moon.value.copy(MOON);
  beam.from.copy(height > -4 ? day.sunward.value : MOON);
  // Light that skims the ground would throw endless shadows.
  if (height > -4) beam.from.y = Math.max(beam.from.y, 0.1);
  beam.from.normalize();
  day.nightOn.value = day.lampsOn.value;
  day.lampsOn.value *= power;
  for (const run of listeners) run(day.lampsOn.value);
  for (const run of nightly) run(day.nightOn.value);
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
uniform float nightOn;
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

// Film response, then a light grade: warm highlights over slightly cool shade.
chunks.tonemapping_pars_fragment = chunks.tonemapping_pars_fragment.replace(
  "vec3 CustomToneMapping( vec3 color ) { return color; }",
  /* glsl */ `vec3 CustomToneMapping( vec3 color ) {
    color = ACESFilmicToneMapping( color );
    float light = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
    color = mix( vec3( light ), color, 1.16 );
    color *= mix( vec3( 0.95, 0.98, 1.05 ), vec3( 1.03, 1.0, 0.965 ), smoothstep( 0.03, 0.45, light ) );
    return clamp( color, 0.0, 1.0 );
  }`,
);
