// Puts a picture on the chest of a garment. It lies on the figure at rest, before the bones move
// it, so it stays where it is on the cloth and shares its folds.
import * as THREE from "three";
import { type Print, PRINT_SHAPE } from "../shop/prints.ts";

const CLEAR = new THREE.DataTexture(new Uint8Array(4), 1, 1);
CLEAR.needsUpdate = true;
const pictures = new Map<string, { value: THREE.Texture }>();
/** Nothing is printed until the picture is here. */
function picture(file: string) {
  const known = pictures.get(file);
  if (known) return known;
  const made: { value: THREE.Texture } = { value: CLEAR };
  pictures.set(file, made);
  new THREE.TextureLoader().load(file, (texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    made.value = texture;
  });
  return made;
}

/** On top of whatever the material does already. `dyed` is how its shader calls the colour of the cloth. */
export function printed<M extends THREE.MeshStandardMaterial>(material: M, { file, wide, middle }: Print, dyed: "dye" | "vColor.rgb" = "dye"): M {
  const [compile, key] = [material.onBeforeCompile, material.customProgramCacheKey()];
  const place = new THREE.Vector4(wide, wide / PRINT_SHAPE, middle, 0);
  material.onBeforeCompile = (shader, gl) => {
    compile.call(material, shader, gl);
    Object.assign(shader.uniforms, { print: picture(file), printAt: { value: place } });
    const rig = /attribute\s+vec2\s+rig/.test(shader.vertexShader) ? "" : "attribute vec2 rig;\n";
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${rig}varying vec4 onCloth;`)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nonCloth = vec4(position.xy, normal.z, rig.x);");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D print;\nuniform vec4 printAt;\nvarying vec4 onCloth;")
      .replace("#include <metalnessmap_fragment>", /* glsl */ `#include <metalnessmap_fragment>
        {
          // The plain tee has a drawing on its back; one with a print of its own has not.
          float drawn = smoothstep(0.02, 0.2, 1.0 - clamp(cloth.a * 1.25 - 0.25, 0.0, 1.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, ${dyed} * 0.79, drawn * step(0.02, onCloth.z) * step(onCloth.w, 0.4) * step(0.9, onCloth.y) * step(onCloth.y, 1.42));
          // Round the chest there is more cloth than one sees from the front.
          float across = 0.23 * asin(clamp(onCloth.x / 0.23, -1.0, 1.0));
          vec2 spot = vec2(0.5 - across / printAt.x, 0.5 + (onCloth.y - printAt.z) / printAt.y);
          vec2 slope = vec2(0.5, 1.0);
          vec4 ink = textureGrad(print, spot * slope + vec2(dot(${dyed}, vec3(0.2126, 0.7152, 0.0722)) < 0.03 ? 0.5 : 0.0, 0.0), dFdx(spot) * slope, dFdy(spot) * slope);
          float there = ink.a * step(onCloth.z, -0.02) * step(onCloth.w, 0.4) * step(0.004, spot.x) * step(spot.x, 0.996) * step(0.004, spot.y) * step(spot.y, 0.996);
          if (gl_FrontFacing) {
            diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb, there);
            roughnessFactor = mix(roughnessFactor, 0.62, there * 0.7);
          }
        }`);
  };
  material.customProgramCacheKey = () => `${key} print ${dyed}`;
  return material;
}
