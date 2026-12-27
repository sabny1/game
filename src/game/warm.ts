// The first picture needs dozens of shaders. Drawing at once would freeze the page
// until all are built, so they are built in the background and drawing waits for them.
import * as THREE from "three";
import { arrival } from "./tiles.ts";

/** Frames before the start, in which the town still adds pieces it had to photograph first. */
const SETTLE = 4;
let drawnInto: THREE.WebGLRenderTarget | null = null;
const states = new WeakMap<THREE.WebGLRenderer, { frames: number; done: boolean; since?: number }>();

/**
 * True some seconds after the first picture, while the title still covers it. Places further on are
 * set up then, one after another, because doing it on the road would hold up the ride.
 */
export function readyFor(gl: THREE.WebGLRenderer, turn: number): boolean {
  const state = states.get(gl);
  if (!state?.done) return false;
  state.since ??= performance.now();
  return performance.now() - state.since > 1500 + turn * 1500;
}

/** Builds the shaders of something that has just been set up but is not in sight yet, in the background. */
export function prepare(gl: THREE.WebGLRenderer, thing: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene) {
  const before = gl.getRenderTarget();
  gl.setRenderTarget(drawnInto);
  gl.compileAsync(thing, camera, scene).catch(() => {});
  gl.setRenderTarget(before);
}

export const isWarm = (gl: THREE.WebGLRenderer) => states.get(gl)?.done ?? false;

/** Call it every frame, and draw only once it returns true. */
export function warmUp(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, target: THREE.WebGLRenderTarget | null): boolean {
  let state = states.get(gl);
  if (!state) states.set(gl, (state = { frames: 0, done: false }));
  // Nothing to build shaders for before the player's surroundings are there.
  if (!arrival.done) return false;
  if (!state.done && ++state.frames === SETTLE) {
    const finish = () => void (state.done = true);
    // Shaders differ by where they draw to.
    drawnInto = target;
    gl.setRenderTarget(target);
    gl.compileAsync(scene, camera).then(finish, finish);
    gl.setRenderTarget(null);
  }
  return state.done;
}
