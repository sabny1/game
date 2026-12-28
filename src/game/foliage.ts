// Leaves, bark and the shapes that wear them: every bush and tree in town. They are grown in
// Blender (scripts/blender/twigs.py, foliage.py and trees.py) and packed by scripts/build-trees.sh.
import { useMemo } from "react";
import * as THREE from "three";
import { dropRaw } from "./letGo.ts";
import { preloadModel, useModel } from "./model.ts";
import { onLight } from "./light.ts";
import { veiled } from "./veil.ts";
import { toFloats } from "./shapes.ts";
import { loadTexture } from "./textures.ts";
import type { TreeKind } from "./trees.ts";

const BUSHES = "/models/foliage.glb";
const TREES = "/models/trees.glb";
for (const path of [BUSHES, TREES]) preloadModel(path);


const known = new WeakMap<THREE.Object3D, Record<string, THREE.BufferGeometry>>();
/** Everybody gets the same ones: copy one before changing it. */
function shapesOf(scene: THREE.Object3D) {
  const ready = known.get(scene);
  if (ready) return ready;
  const shapes: Record<string, THREE.BufferGeometry> = {};
  scene.updateMatrixWorld(true);
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const shape = toFloats(mesh.geometry, ["position", "normal", "uv", "color"]).applyMatrix4(mesh.matrixWorld);
    const colour = shape.getAttribute("color");
    if (!mesh.name.endsWith("-wood")) {
      // x is how much light reaches the leaf, y whether its colour is the gardener's choice.
      const leaf = new Float32Array(colour.count * 2);
      for (let i = 0; i < colour.count; i++) leaf.set([colour.getX(i), colour.getY(i)], i * 2);
      shape.setAttribute("leaf", new THREE.BufferAttribute(leaf, 2));
      shape.deleteAttribute("color");
    }
    shapes[mesh.name] = shape;
  });
  dropRaw(scene);
  known.set(scene, shapes);
  return shapes;
}

/** Bushes by name; "-low" is the same bush from further away. */
export function useBushes() {
  const { scene } = useModel(BUSHES);
  return useMemo(() => shapesOf(scene), [scene]);
}
/** Trees by name, each in two parts: "-wood" and "-leaves". */
export function useTrees() {
  const { scene } = useModel(TREES);
  return useMemo(() => shapesOf(scene), [scene]);
}

function picture(name: string, colour: boolean, repeat = false) {
  const map = loadTexture(`/textures/${name}.webp`, false, 512);
  if (colour) map.colorSpace = THREE.SRGBColorSpace;
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

/** Seconds of wind; City.tsx moves it on. */
export const sway = { value: 0 };
/** How far leaves go with it: 1 in a breeze, about 3 in a storm. */
export const gust = { value: 1 };
const daylight = { value: 1 };
onLight((lamps) => (daylight.value = 1 - lamps));
const made = new Map<string, THREE.MeshStandardMaterial>();
const once = (name: string, make: () => THREE.MeshStandardMaterial) => {
  const known = made.get(name) ?? veiled(make());
  made.set(name, known);
  return known;
};

/**
 * Twigs on cards. "leaves" is for bushes, "boughs" for trees. The colour of an instance
 * shifts the green, and dyes bedding plants altogether.
 */
export const leafMaterial = (sheet: "leaves" | "boughs") =>
  once(sheet, () => {
    // One file holds the relief in red and blue, and the outline in green, where alphaMap reads it.
    const skin = picture(`${sheet}-skin`, false);
    const material = new THREE.MeshStandardMaterial({ map: picture(`${sheet}-colour`, true), alphaMap: skin, normalMap: skin, alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.62 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { sway, gust, daylight });
      const tall = sheet === "boughs" ? "0.008 * position.y" : "0.018 * position.y";
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec2 leaf;\nvarying vec2 vLeaf;\nuniform float sway, gust;")
        .replace(
          "#include <begin_vertex>",
          /* glsl */ `#include <begin_vertex>
          vLeaf = leaf;
          #ifdef USE_INSTANCING
          float phase = sway + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.4;
          transformed.xz += vec2(sin(phase + position.y + position.z), cos(phase * 0.8 + position.x)) * ${tall} * gust;
          // Strong wind also pushes the crown over, in waves.
          transformed.x += (gust - 1.0) * ${tall} * (1.4 + sin(phase * 0.31));
          #endif`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vLeaf;\nuniform float daylight;")
        .replace(
          "#include <color_fragment>",
          /* glsl */ `
          #ifdef USE_COLOR
          {
            float most = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
            float least = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
            float grey = 1.0 - smoothstep(0.25, 0.5, (most - least) / max(most, 0.001));
            float light = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
            diffuseColor.rgb = mix(diffuseColor.rgb, vColor.rgb * light * mix(6.0, 2.3, vLeaf.y), mix(0.42, grey, vLeaf.y));
          }
          #endif
          diffuseColor.rgb *= vLeaf.x;`,
        )
        // Small pictures of leaves average out to thin air; this keeps far crowns full.
        .replace(
          "#include <alphamap_fragment>",
          /* glsl */ `#include <alphamap_fragment>
          vec2 across = fwidth(vAlphaMapUv) * 2048.0;
          diffuseColor.a *= 1.0 + 0.15 * max(0.0, log2(max(across.x, across.y)));`,
        )
        // Light falls on the crown as a whole, whichever way a card faces.
        .replace("#include <normal_fragment_begin>", "float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;")
        .replace(
          "#include <normal_fragment_maps>",
          /* glsl */ `
          mat3 card = getTangentFrame(-vViewPosition, normal, vNormalMapUv);
          vec2 relief = texture2D(normalMap, vNormalMapUv).rb * 2.0 - 1.0;
          normal = normalize(card * vec3(relief.x * 0.8, relief.y * -0.8, sqrt(max(0.15, 1.0 - dot(relief, relief)))));`,
        )
        // Sun shines through leaves.
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * vec3(0.17, 0.15, 0.05) * daylight;")
        .replace("#include <aomap_fragment>", "reflectedLight.directSpecular *= 0.3 * vLeaf.x;\nreflectedLight.indirectSpecular *= 0.15;");
    };
    return material;
  });

const PALMS = new Set<TreeKind>(["palm", "coco"]);
export const barkMaterial = (kind: TreeKind) =>
  once(PALMS.has(kind) ? "palm" : "bark", () => {
    const material = new THREE.MeshStandardMaterial({ map: picture(PALMS.has(kind) ? "palm-colour" : "bark-colour", true, true), vertexColors: true, roughness: 0.92 });
    if (!PALMS.has(kind)) material.normalMap = picture("bark-normal", false, true);
    return material;
  });
