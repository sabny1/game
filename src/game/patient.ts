// Drawing something for the first time needs its shader, and the graphics card may take seconds to
// make one: on weak ones the whole game stood still for that long, in the middle of a ride or a
// scene. Here the thing waits instead of the player: it is left out until its shader is ready.
import type * as THREE from "three";
import { isWarm } from "./warm.ts";

type Program = THREE.WebGLProgram & { isReady(): boolean; getUniforms(): unknown };
const LATER = new Error("This shader is still being made");

/** How often something was left out, for measuring. */
export const patience = { skipped: 0 };

export function bePatient(gl: THREE.WebGLRenderer, town: THREE.Scene) {
  // Only while the town itself is drawn. Pictures made once, such as a sky, must be whole.
  let waiting = false;
  const programs = gl.info.programs as unknown as Program[];
  programs.push = (...made) => {
    for (const program of made) {
      const read = program.getUniforms.bind(program);
      let ready = false;
      // The renderer asks for these before anything else, and asking makes the page wait.
      program.getUniforms = () => {
        if (waiting && !ready && !program.isReady()) throw LATER;
        ready = true;
        return read();
      };
    }
    return Array.prototype.push.apply(programs, made);
  };
  const draw = gl.renderBufferDirect.bind(gl);
  gl.renderBufferDirect = (camera, scene, ...rest) => {
    // Shadows are drawn without a scene.
    waiting = (scene === town || !scene) && isWarm(gl);
    try {
      draw(camera, scene, ...rest);
    } catch (error) {
      if (error !== LATER) throw error;
      patience.skipped++;
    } finally {
      waiting = false;
    }
  };
}
