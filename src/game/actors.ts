// Vehicles and street furniture share one material. Each vertex
// carries its own colour and finish, so a whole car is a single draw call.
import { useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { modelFile, preloadModel, useModel } from "./model.ts";
import { onNight } from "./light.ts";
import { dropRaw } from "./letGo.ts";
import { copyOf } from "./lod.ts";
import { SHUT } from "./materials.ts";
import { veiled } from "./veil.ts";
import { toFloats } from "./shapes.ts";

export const ACTOR_MODELS = {
  vehicles: modelFile("vehicles"),
};
for (const path of Object.values(ACTOR_MODELS)) preloadModel(path);

const known = new WeakMap<THREE.Object3D, Record<string, THREE.BufferGeometry>>();
/** Every mesh in a file by name, ready for instancing. Everybody gets the same ones: copy one before changing it. */
export function useActorShapes(path: string): Record<string, THREE.BufferGeometry> {
  const { scene } = useModel(path);
  return useMemo(() => {
    const ready = known.get(scene);
    if (ready) return ready;
    const shapes: Record<string, THREE.BufferGeometry> = {};
    const light: [string, number, THREE.BufferAttribute][] = [];
    scene.updateMatrixWorld(true);
    scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const { of, lod } = copyOf(mesh.geometry, mesh.name);
      if (lod) return void light.push([of, lod, mesh.geometry.index!]);
      const hub = mesh.geometry.hasAttribute("_hub");
      const shape = toFloats(mesh.geometry, ["position", "normal", "color", "uv", ...(hub ? ["_hub"] : [])]).applyMatrix4(mesh.matrixWorld);
      if (hub) shape.setAttribute("hub", shape.getAttribute("_hub")).deleteAttribute("_hub");
      splitShade(shape);
      shapes[mesh.name] = shape;
    });
    // Lighter copies share the corners of the full shape: "body~1" goes with "body".
    for (const [of, lod, index] of light) {
      const name = of.split("/")[0]!;
      const copy = new THREE.BufferGeometry().setIndex(index);
      for (const [key, corners] of Object.entries(shapes[name]!.attributes)) copy.setAttribute(key, corners);
      shapes[`${name}~${lod}`] = copy;
    }
    dropRaw(scene);
    known.set(scene, shapes);
    return shapes;
  }, [scene]);
}

/** Vehicles carry their shade in the fourth channel of the colour. */
function splitShade(shape: THREE.BufferGeometry) {
  const from = shape.getAttribute("color");
  if (from.itemSize !== 4) return;
  const [colour, shut] = [new Float32Array(from.count * 3), new Float32Array(from.count)];
  for (let i = 0; i < from.count; i++) {
    colour.set([from.getX(i), from.getY(i), from.getZ(i)], i * 3);
    shut[i] = from.getW(i);
  }
  shape.setAttribute("color", new THREE.BufferAttribute(colour, 3));
  shape.setAttribute("shut", new THREE.BufferAttribute(shut, 1));
}

/** A motorbike with the people on it as one shape. */
export const together = (...shapes: THREE.BufferGeometry[]) => mergeGeometries(shapes)!;

/** The full shape and a lighter one with the same corners, for when it is small on the screen. */
export type Pair = readonly [THREE.BufferGeometry, THREE.BufferGeometry];
export function withLight(shapes: Record<string, THREE.BufferGeometry>, names: readonly string[], wear: (shape: THREE.BufferGeometry) => THREE.BufferGeometry = (shape) => shape): Pair {
  const full = wear(names.length > 1 ? together(...names.map((name) => shapes[name]!)) : shapes[names[0]!]!);
  if (names.some((name) => !shapes[`${name}~1`])) return [full, full];
  const index: number[] = [];
  let first = 0;
  for (const name of names) {
    const { array } = shapes[`${name}~1`]!.index!;
    for (let i = 0; i < array.length; i++) index.push(array[i]! + first);
    first += shapes[name]!.getAttribute("position").count;
  }
  const light = new THREE.BufferGeometry().setIndex(index);
  for (const [key, corners] of Object.entries(full.attributes)) light.setAttribute(key, corners);
  light.boundingSphere = full.boundingSphere;
  return [full, light];
}

/** A copy with its paint in one colour, for things there is only one of. */
export function painted(shape: THREE.BufferGeometry, paint: THREE.ColorRepresentation): THREE.BufferGeometry {
  const copy = shape.clone();
  const { r, g, b } = new THREE.Color(paint);
  const [colour, finish] = [copy.getAttribute("color"), copy.getAttribute("uv")];
  for (let i = 0; i < finish.count; i++) if (finish.getY(i) > 3.9) colour.setXYZ(i, r, g, b);
  return copy;
}

/** No two leaves are quite alike, and it is dark between the stems. */
const LEAVES = /* glsl */ `
        float own = fract(sin(dot(floor(normal * 9.0), vec3(12.99, 78.23, 37.7))) * 43758.55);
        vColor.rgb = mix(vColor.rgb, vec3(0.075, 0.13, 0.03), 0.18 + 0.3 * step(0.7, own)) * (0.62 + own * 0.6) * mix(0.45, 1.0, smoothstep(0.02, 0.36, position.y));`;

/**
 * Wheels turn in the shader. `hub` is the axle of the wheel a corner belongs to: how far
 * back it lies, and its height, which is also the radius. `roll` is how many metres the
 * vehicle has rolled, and the angle of its front wheels.
 */
const WHEELS = (roll: string) => /* glsl */ `
  vec2 rolled = ${roll};
  if (hub.y > 0.01) {
    float turn = -rolled.x / hub.y;
    mat2 round_ = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
    placed.yz = round_ * (placed.yz - vec2(hub.y, hub.x)) + vec2(hub.y, hub.x);
    facing.yz = round_ * facing.yz;
    if (hub.x < 0.0 && abs(position.x) > 0.4) {
      float knee = sign(position.x) * 0.78;
      mat2 steer = mat2(cos(rolled.y), -sin(rolled.y), sin(rolled.y), cos(rolled.y));
      placed.xz = steer * (placed.xz - vec2(knee, hub.x)) + vec2(knee, hub.x);
      facing.xz = steer * facing.xz;
    }
  }`;

/** Lamps of vehicles: a glint by day, bright at night. */
const lamps = { value: 0.2 };
onNight((on) => (lamps.value = 0.2 + on * 5));

/** Bumps in the body of the player's car: across, unused, along, and how deep. */
export const DENTS = 6;
const CRUMPLE = /* glsl */ `
  vHurt = 0.0;
  vPart = position;
  if (hub.y < 0.01) for (int i = 0; i < ${DENTS}; i++) {
    vec4 dent = dents[i];
    if (dent.w <= 0.0) continue;
    float near = 1.0 - smoothstep(0.1, 0.8, length((placed - vec3(dent.x, 0.52, dent.z)) * vec3(1.0, 1.25, 1.0)));
    if (near <= 0.0) continue;
    // Straight in from the side that was hit, unevenly, like sheet metal.
    vec3 inward = abs(dent.z) * 0.43 > abs(dent.x) ? vec3(0.0, 0.0, -sign(dent.z)) : vec3(-sign(dent.x), 0.0, 0.0);
    vec3 fold = vec3(sin(position.y * 21.0 + position.z * 9.0 + dent.z), sin(position.x * 13.0 + position.z * 17.0), sin(position.x * 19.0 - position.y * 15.0 + dent.x));
    placed += inward * dent.w * near * (0.7 + 0.3 * fold.x) + fold * dent.w * near * 0.1;
    facing = normalize(facing + fold * near * dent.w * 3.2);
    vHurt = max(vHurt, near * min(1.0, dent.w * 9.0));
  }`;
const SCRATCHED = /* glsl */ `
  float scratch = fract(sin(floor(vPart.y * 95.0 + sin(vPart.z * 3.0) * 2.0) * 12.9898) * 43758.5453);
  float chip = fract(sin(dot(floor(vPart * 38.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float bare = step(1.0 - vHurt * 0.4, scratch) + step(1.0 - vHurt * vHurt * 0.3, chip);
  bare = min(1.0, bare);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.23, 0.22, 0.21), bare * 0.8);`;

interface ActorOptions {
  glow?: number | { value: number };
  leaves?: boolean;
  /** Street lamps: each stretch of the street comes on at its own moment. */
  street?: boolean;
  /** Metres rolled and steering of the only vehicle drawn with this. Others carry it per instance. */
  roll?: { value: THREE.Vector2 };
  /** Where that vehicle was hit. */
  dents?: { value: THREE.Vector4[] };
}

/**
 * The finish travels in the texture coordinate: x is roughness, y is metalness,
 * plus 2 where the surface glows, plus 4 where it takes the instance's colour.
 */
export function createActorMaterial({ glow = lamps, leaves = false, street = false, roll, dents }: ActorOptions = {}) {
  const fixed = typeof glow === "number";
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, envMapIntensity: 1.25 });
  material.onBeforeCompile = (shader) => {
    if (!fixed) shader.uniforms.glowing = glow;
    if (roll) shader.uniforms.roll = roll;
    if (dents) shader.uniforms.dents = dents;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec2 vFinish;\nvarying float vShut;\nattribute float shut;\nattribute vec2 hub;\n${roll ? "uniform" : "attribute"} vec2 roll;${dents ? `\nuniform vec4 dents[${DENTS}];\nvarying float vHurt;\nvarying vec3 vPart;` : ""}${street ? "\nvarying vec2 vStand;" : ""}`)
      .replace(
        "#include <beginnormal_vertex>",
        `#include <beginnormal_vertex>\nvec3 placed = position;\nvec3 facing = objectNormal;${WHEELS("roll")}${dents ? CRUMPLE : ""}\nobjectNormal = facing;`,
      )
      .replace("#include <begin_vertex>", "vec3 transformed = placed;")
      .replace(
        "#include <color_vertex>",
        /* glsl */ `vFinish = uv;${street ? "\nvStand = instanceMatrix[3].xz;" : ""}
        vShut = shut;
        vColor = vec4(color, 1.0);
        #ifdef USE_INSTANCING_COLOR
          if (uv.y > 3.9) vColor.rgb = instanceColor.rgb;
        #endif${leaves ? LEAVES : ""}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec2 vFinish;\nvarying float vShut;${fixed ? "" : "\nuniform float glowing;"}${dents ? "\nvarying float vHurt;\nvarying vec3 vPart;" : ""}${street ? "\nvarying vec2 vStand;" : ""}`)
      .replace("#include <color_fragment>", `#include <color_fragment>${dents ? SCRATCHED : ""}`)
      .replace("#include <aomap_fragment>", SHUT)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vFinish.x;" + (dents ? "\nroughnessFactor = mix(roughnessFactor, 0.75, bare);" : ""))
      .replace(
        "#include <metalnessmap_fragment>",
        "float kind = floor(vFinish.y / 2.0 + 0.001);\nfloat metalnessFactor = clamp(vFinish.y - kind * 2.0, 0.0, 1.0);",
      )
      .replace(
        "#include <emissivemap_fragment>",
        `if (kind == 1.0) totalEmissiveRadiance += diffuseColor.rgb * ${fixed ? glow.toFixed(2) : street ? "glowing * litAt(vStand)" : "glowing"};`,
      );
  };
  material.customProgramCacheKey = () => `actor${fixed ? glow : "-dimmed"}${leaves}${Boolean(roll)}${Boolean(dents)}${street}`;
  // Only the player's own vehicles never give way.
  return roll ? material : veiled(material);
}
