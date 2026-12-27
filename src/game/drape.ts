// Loose cloth comes after the body that wears it: the hem of a shirt, the end of a sleeve and
// the legs of trousers stay behind when somebody sets off, go on when they stop, trail in a turn
// and move in the wind. Not a simulation: one lazy spring for all of it, and a few lines of
// shader that say where cloth is loose. At most two and a half centimetres.
import type { Material, WebGLProgramParametersWithUniforms } from "three";
import type { Body } from "./body.ts";
import { type Feel, feel as mine } from "./feel.ts";
import { WIND } from "./mood.ts";

/** Metres that cloth may stray. */
export const FAR = 0.025;
/** Swings a little past its goal: turns per second, and how soon that is over (1 never swings). */
const [HZ, CALM] = [2.1, 0.38];
/** Metres for each metre per second squared, and for each metre per second of air. */
const [PULL, AIR] = [0.003, 0.0021];
/** Metres per second of a gale. */
const GALE = 8;

const { sin, cos, exp, hypot, min, max, sqrt, PI } = Math;

export interface Drape {
  /** To the right, back, and round to the left as metres at the outside. All follow the body late. */
  x: Swing; z: Swing; turn: Swing;
  /** The speeds a moment ago, from which the change follows. */
  vx: number; vz: number; spin: number; time: number;
  /** For the shader. `drape` 0 switches it off. */
  uniforms: { drape: { value: number }; drapeLag: { value: [number, number, number] }; drapeWind: { value: [number, number] } };
}
interface Swing { at: number; speed: number }
export const createDrape = (): Drape => ({
  x: { at: 0, speed: 0 }, z: { at: 0, speed: 0 }, turn: { at: 0, speed: 0 }, vx: 0, vz: 0, spin: 0, time: 0,
  uniforms: { drape: { value: 1 }, drapeLag: { value: [0, 0, 0] }, drapeWind: { value: [0, 0] } },
});
/** The player's own. */
export const drape = createDrape();

/** A spring that does swing past its goal, worked out exactly, so the same at any frame rate. */
function swing(s: Swing, goal: number, dt: number) {
  const w = 2 * PI * HZ;
  const [k, d] = [w * CALM, w * sqrt(1 - CALM * CALM)];
  const off = s.at - goal;
  const b = (s.speed + k * off) / d;
  const [e, c, n] = [exp(-k * dt), cos(d * dt), sin(d * dt)];
  s.at = goal + e * (off * c + b * n);
  s.speed = e * ((b * d - k * off) * c - (off * d + k * b) * n);
}
const clamp = (v: number, a: number) => max(-a, min(a, v));

/** Call once a frame, after stepBody. */
export function stepDrape(body: Body, dt: number, own: Drape = drape, felt: Feel = mine) {
  if (dt <= 0 || own.uniforms.drape.value === 0) return;
  const { root, own: moves, clock } = body;
  own.time += dt;
  // Physics comes in steps of its own, so the change of speed is read off a softened copy.
  const soft = 1 - exp(-dt * 16);
  const [ax, az, round] = [(moves.vx - own.vx) * 16, (moves.vz - own.vz) * 16, (moves.turn.speed - own.spin) * 16];
  own.vx += (moves.vx - own.vx) * soft;
  own.vz += (moves.vz - own.vz) * soft;
  own.spin += (moves.turn.speed - own.spin) * soft;
  // Behind the change of speed, and behind the speed itself: that is the air.
  const wind = felt.wind * felt.wind * GALE * (1 + 0.45 * sin(own.time * 2.3) + 0.3 * sin(own.time * 5.1 + 1));
  const [gx, gz] = [-ax * PULL + (WIND.x * wind - moves.vx) * AIR, -az * PULL + (WIND.z * wind - moves.vz) * AIR];
  const [c, s] = [cos(root.yaw), sin(root.yaw)];
  const speed = hypot(moves.vx, moves.vz);
  // The hips push the hem from side to side with every step.
  const step = moves.stride * min(1, speed / 4) * 0.004;
  swing(own.x, clamp(c * gx - s * gz - step * sin(2 * PI * clock), FAR), dt);
  swing(own.z, clamp(s * gx + c * gz, FAR), dt);
  swing(own.turn, clamp(-round * 0.0011 - moves.turn.speed * 0.0016, FAR * 0.7), dt);
  const { drapeLag, drapeWind } = own.uniforms;
  drapeLag.value[0] = clamp(own.x.at, FAR);
  drapeLag.value[1] = clamp(own.z.at, FAR);
  drapeLag.value[2] = clamp(own.turn.at, FAR);
  // Small waves in the cloth, more of them in a wind and at speed.
  drapeWind.value[0] = min(0.004, 0.0006 + 0.0028 * felt.wind + 0.0004 * speed);
  drapeWind.value[1] = own.time;
}

/** Where a garment is loose, in the model at rest: from this height, down to this one, and where its sleeves end (0 without). */
export type Loose = readonly [from: number, to: number, sleeve: number];
export const LOOSE = { tee: [1.14, 0.74, 1.1], shirt: [1.14, 0.7, 0.9], sweater: [1.08, 0.75, 0.9], trousers: [0.62, 0.08, 0] } as const satisfies Record<string, Loose>;

export const DRAPE_HEAD = /* glsl */ `
uniform float drape;
uniform vec3 drapeLag, drapeCut;
uniform vec2 drapeWind;`;
/** Before the bones: up is y, the front is -z. Needs `position`, `normal` and `rig`, which every figure has. */
export const DRAPE = /* glsl */ `
  if (drape > 0.0) {
    float sleeved = rig.x;
    // The hem hangs from the chest or the thigh; it is loosest at the very end.
    float hang = 1.0 - smoothstep(drapeCut.y, drapeCut.x, position.y);
    hang *= hang * (1.0 - sleeved);
    // A sleeve is loose at its end, and what comes out of it is skin.
    float cuff = drapeCut.z > 0.0 ? sleeved * 0.55 * (1.0 - smoothstep(drapeCut.z, 1.34, position.y)) * smoothstep(drapeCut.z - 0.03, drapeCut.z, position.y) : 0.0;
    float loose = hang + cuff;
    if (loose > 0.001) {
      vec2 push = drapeLag.xy + drapeLag.z * vec2(position.z, -position.x) / 0.17;
      push += normal.xz * drapeWind.x * sin(position.y * 23.0 + position.x * 17.0 + drapeWind.y * 9.0);
      // Cloth leaves the body easily, and is stopped by it on the other side.
      push -= normal.xz * min(0.0, dot(push, normal.xz)) * 0.75;
      float far = length(push);
      push *= min(1.0, ${FAR.toFixed(3)} / max(far, 0.0001));
      transformed.xz += push * loose * drape;
      // What swings out comes up a little.
      transformed.y += far * 0.12 * loose * drape;
    }
  }`;

/** Puts the lines above into the shader of a figure. `cut` says where this garment is loose. */
export function hangLoose(shader: Pick<WebGLProgramParametersWithUniforms, "uniforms" | "vertexShader">, cut: Loose, uniforms = drape.uniforms) {
  Object.assign(shader.uniforms, uniforms, { drapeCut: { value: cut } });
  const rig = /attribute\s+vec2\s+rig/.test(shader.vertexShader) ? "" : "\nattribute vec2 rig;";
  shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>${rig}${DRAPE_HEAD}`).replace("#include <skinning_vertex>", `${DRAPE}\n#include <skinning_vertex>`);
}
/** The same for a whole material, on top of whatever it does already. */
export function draped<M extends Material>(material: M, cut: Loose, uniforms = drape.uniforms): M {
  const [compile, key] = [material.onBeforeCompile, material.customProgramCacheKey()];
  material.onBeforeCompile = (shader, gl) => {
    compile.call(material, shader, gl);
    hangLoose(shader, cut, uniforms);
  };
  // The same program for every cut: that is only a uniform.
  material.customProgramCacheKey = () => `${key} drape`;
  return material;
}
