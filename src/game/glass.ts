// Window glass: it mirrors the street around the player and shows a room behind it.
// StreetMirror.tsx takes the pictures it mirrors, a face at a time.
import * as THREE from "three";

/** What stands around the player, and whether that has been pictured yet. */
export const street = { value: null as THREE.CubeTexture | null };
export const streetSeen = { value: 0 };

export const GLASS_GLSL = /* glsl */ `
  uniform samplerCube street;
  uniform float streetSeen;
  /** How much of the light a pane throws back. Two sheets, with a coat against the heat. */
  float glare(vec3 toEye, vec3 face) {
    return 0.14 + 0.86 * pow(1.0 - clamp(dot(toEye, face), 0.0, 1.0), 4.0);
  }
  /** No pane is quite flat, so straight lines bend a little. */
  vec3 mirrored(vec3 toEye, vec3 face, vec2 at) {
    vec2 wave = sin(at * vec2(2.3, 1.9) + at.yx * vec2(1.1, 0.7)) + 0.5 * sin(at * vec2(5.3, 6.1) + 1.7);
    vec3 bent = normalize(face + vec3(wave * 0.011, 0.0));
    vec3 way = inverseTransformDirection(reflect(-toEye, bent), viewMatrix);
    return min(textureCube(street, way).rgb, vec3(6.0));
  }
`;

export function wearGlass(shader: { uniforms: Record<string, THREE.IUniform> }) {
  Object.assign(shader.uniforms, { street, streetSeen });
}
