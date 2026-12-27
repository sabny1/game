// The lamp of the crew, which only lights the people in a scene. A real light in the scene would make every
// material of the town anew, once when it goes on and once when it goes off: half a minute of darkness.
import * as THREE from "three";

export const lamp = { at: new THREE.Vector3(), colour: new THREE.Color(), power: 0 };
const [at, glow] = [{ value: lamp.at }, { value: new THREE.Color(0) }];
/** Every frame, after `lamp` has been changed. */
export const shine = () => void glow.value.copy(lamp.colour).multiplyScalar(lamp.power);

/** Lets the lamp shine on a material. It falls off like a point light that reaches eleven metres. */
export function lit<T extends THREE.Material>(material: T): T {
  const [compile, key] = [material.onBeforeCompile, material.customProgramCacheKey()];
  material.onBeforeCompile = (shader, gl) => {
    compile.call(material, shader, gl);
    Object.assign(shader.uniforms, { lampAt: at, lampGlow: glow });
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 lampAt;\nuniform vec3 lampGlow;").replace(
      "#include <opaque_fragment>",
      /* glsl */ `{
        vec3 way = (viewMatrix * vec4(lampAt, 1.0)).xyz + vViewPosition;
        float far = length(way);
        float fade = 1.0 - pow(far / 11.0, 4.0);
        fade = far < 11.0 ? fade * fade / max(far * far, 0.01) : 0.0;
        outgoingLight += diffuseColor.rgb * lampGlow * (max(0.0, dot(normal, way / far)) * fade * RECIPROCAL_PI);
      }
      #include <opaque_fragment>`,
    );
  };
  material.customProgramCacheKey = () => `${key}lamp`;
  return material;
}
