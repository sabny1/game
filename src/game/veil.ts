// Whatever thin stands between the camera and the player turns into a fine mesh of dots,
// so a palm, a lamp post or somebody passing by never hides the car.
import * as THREE from "three";

/** The player as the camera sees them, in its own space, and how wide the line of sight is. 0 switches it off. */
const veil = { value: new THREE.Vector4() };
/** What stays visible of a thing in the way. */
const LEFT = 0.16;
const TALL = 0.3;

const at = new THREE.Vector3();
/** Call it once the camera has its place for this frame. */
export function lookThrough(camera: THREE.Camera, x: number, y: number, z: number, wide: number) {
  camera.updateMatrixWorld();
  at.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
  veil.value.set(at.x, at.y, at.z, wide);
}

/** How solid something is at `spot`, both seen from the camera. The shader below does the same. */
export function solidAt(spot: THREE.Vector3, focus: THREE.Vector3, wide: number) {
  const along = spot.dot(focus) / focus.lengthSq();
  // A post goes as a whole, not just the part in the middle.
  const off = Math.hypot(spot.x - focus.x * along, (spot.y - focus.y * along) * TALL, spot.z - focus.z * along);
  const { smoothstep } = THREE.MathUtils;
  const between = Math.max(smoothstep(off, wide * 0.6, wide), smoothstep(along, 1 - (wide + 0.45) / focus.length(), 1 - wide / focus.length()));
  return Math.min(LEFT + (1 - LEFT) * between, smoothstep(spot.length(), 0.35, 0.95));
}

/** Lets a material give way like that. */
export function veiled<M extends THREE.Material>(material: M): M {
  const own = (material as M & { ownCompile?: THREE.Material["onBeforeCompile"] }).ownCompile;
  const key = `veil ${material.customProgramCacheKey()}`;
  material.onBeforeCompile = (shader, gl) => {
    own?.(shader, gl);
    shader.uniforms.veil = veil;
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec4 veil;").replace(
      "#include <clipping_planes_fragment>",
      /* glsl */ `#include <clipping_planes_fragment>
      if (veil.w > 0.0 && vViewPosition.z < -veil.z) {
        vec3 spot = -vViewPosition;
        float range = length(veil.xyz);
        float along = dot(spot, veil.xyz) / (range * range);
        float between = max(smoothstep(veil.w * 0.6, veil.w, length((spot - veil.xyz * along) * vec3(1.0, ${TALL}, 1.0))), smoothstep(1.0 - (veil.w + 0.45) / range, 1.0 - veil.w / range, along));
        float solid = min(mix(${LEFT}, 1.0, between), smoothstep(0.35, 0.95, length(spot)));
        if (solid < 0.999 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) >= solid) discard;
      }`,
    );
  };
  material.customProgramCacheKey = () => key;
  return material;
}
