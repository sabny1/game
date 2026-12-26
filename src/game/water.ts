// Water that moves: the rivers, and the pool at home.
import type * as THREE from "three";
import { sway } from "./foliage.ts";

/** Small waves break up what the water mirrors. */
export function rippled(material: THREE.MeshStandardMaterial, high = 0.09) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.sway = sway;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vAt;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = position.xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vAt;\nuniform float sway;")
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `
        vec2 wave = vec2(0.0);
        for (int i = 0; i < 5; i++) {
          float k = float(i);
          vec2 way = vec2(cos(k * 2.4), sin(k * 2.4));
          wave += way * cos(dot(vAt, way) * (1.7 + k * 1.9) + sway * (0.9 + k * 0.25) + k * 1.7) / (1.6 + k);
        }
        float calm = 1.0 / (1.0 + length(vViewPosition) * 0.05);
        normal = normalize((viewMatrix * vec4(wave.x * ${high.toFixed(3)} * calm, 1.0, wave.y * ${high.toFixed(3)} * calm, 0.0)).xyz);`,
      );
  };
  return material;
}
