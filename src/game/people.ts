// The townspeople: textured models that walk without a skeleton. The shader swings
// their limbs, by the weights that scripts/blender/students.py stored per vertex.
import { dropRaw, letGo } from "./letGo.ts";
import { preloadModel, useModel } from "./model.ts";
import { veiled } from "./veil.ts";
import { useMemo } from "react";
import * as THREE from "three";
import { BONES, HANDS } from "./body.ts";
import { mend } from "./mend.ts";
import { toFloats } from "./shapes.ts";

/** The player and the barista come first; everyone else walks in once the street is there. */
const CAST = "/models/cast.glb";
const PLAYERS = { man: "/models/player-man.glb", woman: "/models/player-woman.glb" };
const WARDROBE = "/models/wardrobe.glb";
const TOWN = "/models/townsfolk.glb";
preloadModel(CAST);
/** The clothes for sale can be on their way while the shop is still down the street. */
export const preloadWardrobe = () => preloadModel(WARDROBE);

export interface Figure {
  near: THREE.BufferGeometry;
  far: THREE.BufferGeometry;
  /** Clothes only: without anybody in them. */
  rack: THREE.BufferGeometry;
  colour: THREE.Texture;
  surface: THREE.Texture;
}

/** The people of the streets, by name. Suspends until they are loaded, so keep it behind its own boundary. */
export const useTownsfolk = () => useFigures(TOWN);

/** The barista. */
export const useCast = () => useFigures(CAST);
/** Whoever was picked to play as, in pieces: `self` with head and shoes, and what they came in, `own-top` and `own-bottom`. */
export const usePlayer = (character: keyof typeof PLAYERS) => useFigures(PLAYERS[character]);
/** What hangs in the clothes shop, by the names in wardrobe.ts. */
export const useClothes = () => useFigures(WARDROBE);

const known = new WeakMap<THREE.Object3D, Record<string, Figure>>();
/** Many places show the same people. Each file is read once, and everybody gets the same shapes: copy one before changing it. */
function useFigures(file: string): Record<string, Figure> {
  const { scene } = useModel(file);
  return useMemo(() => {
    const ready = known.get(scene);
    if (ready) return ready;
    const figures: Record<string, Partial<Figure>> = {};
    scene.updateMatrixWorld(true);
    scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const shape = toFloats(mesh.geometry, ["position", "normal", "uv", "uv1"]).applyMatrix4(mesh.matrixWorld);
      shape.setAttribute("rig", shape.getAttribute("uv1"));
      shape.deleteAttribute("uv1");
      if (!/-(far|rack)$/.test(mesh.name)) mend(shape);
      const { map, normalMap } = mesh.material as THREE.MeshStandardMaterial;
      const figure = (figures[mesh.name.replace(/-(far|rack)$/, "")] ??= {});
      figure[mesh.name.endsWith("-far") ? "far" : mesh.name.endsWith("-rack") ? "rack" : "near"] = shape;
      Object.assign(figure, { colour: map!, surface: normalMap! });
    });
    dropRaw(scene);
    known.set(scene, figures as Record<string, Figure>);
    return figures as Record<string, Figure>;
  }, [scene]);
}

const ROUGH = "float roughnessFactor = texture2D(normalMap, vNormalMapUv).b;";
/** Soft round dots of different sizes, 0 to 1. */
export const BEADS = /* glsl */ `
float beads(vec3 p) {
  vec3 cell = floor(p), at = fract(p);
  float most = 0.0;
  for (int i = 0; i < 8; i++) {
    vec3 o = vec3(i & 1, (i >> 1) & 1, i >> 2);
    vec3 h = fract(sin(vec3(dot(cell + o, vec3(127.1, 311.7, 74.7)), dot(cell + o, vec3(269.5, 183.3, 246.1)), dot(cell + o, vec3(113.5, 271.9, 124.6)))) * 43758.5453);
    most = max(most, smoothstep(0.2 + 0.3 * h.x, 0.05, length(at - o - (h - 0.5) * 0.6)));
  }
  return most;
}`;
/** Cloth and skin come out of the two pictures. The first one's alpha says where the owner's colour goes. */
function paint(shader: THREE.WebGLProgramParametersWithUniforms, near = false) {
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <map_fragment>", `vec4 cloth = texture2D(map, vMapUv${near ? ", -1.6" : ""});\ndiffuseColor.rgb *= cloth.rgb;`)
    .replace("#include <color_fragment>", "#if defined(USE_COLOR) || defined(USE_INSTANCING_COLOR)\ndiffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, clamp(cloth.a * 1.25 - 0.25, 0.0, 1.0));\n#endif")
    .replace("#include <roughnessmap_fragment>", ROUGH)
    .replace(
      "#include <normal_fragment_maps>",
      `vec2 folds = (texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0) * normalScale;
      normal = normalize(tbn * vec3(folds, sqrt(max(0.05, 1.0 - dot(folds, folds)))));`,
    );
}

/**
 * The colour picture's alpha says where the cloth takes the instance's colour: 0.2 means
 * nowhere, 1 fully. `alone` is for a single person instead of a crowd: the colour of their
 * cloth, and `fit`, which changes its size: metres wider all around, how much longer, the
 * height it hangs from, and down to where the sleeves reach. It works before the bones do.
 * `tight` presses the hair down under a helmet, and `skin` is where the picture has bare hand:
 * `bareTo` is how high up an arm there is nothing but skin:
 * the hands lie in pieces between the cloth there, whose colour would bleed over their edges.
 */
export function createFigureMaterial({ colour, surface }: Figure, alone?: { dye: { value: THREE.Color }; fit?: { value: THREE.Vector4 }; tight?: { value: number }; skin?: { value: THREE.Vector2 }; sweat?: { value: number }; bareTo?: number }) {
  colour.anisotropy = surface.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({ map: colour, normalMap: surface, side: THREE.DoubleSide, envMapIntensity: 1.1 });
  // The pictures come from glTF, where v runs the other way.
  material.normalScale.set(1, -1);
  material.onBeforeCompile = (shader) => {
    if (alone) {
      shader.uniforms.dye = alone.dye;
      if (alone.fit) {
        shader.uniforms.fit = alone.fit;
        shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 rig;\nuniform vec4 fit;").replace(
          "#include <begin_vertex>",
          /* glsl */ `#include <begin_vertex>
          {
            float hang = fit.z - position.y;
            transformed.y = mix(max(0.012, fit.z - hang * fit.y), transformed.y, max(rig.x, step(hang, 0.0)));
            // Nothing changes at the neck or at the hands.
            float loose = smoothstep(-0.05, 0.14, hang) * mix(1.0, 0.5 * smoothstep(fit.w - 0.04, fit.w + 0.05, position.y), rig.x);
            // Between the legs there is no room to grow, and trousers go under whatever hangs over them.
            if (fit.w < 0.01) {
              loose *= step(0.0, normal.x * position.x + 0.01) * smoothstep(0.1, 0.35, hang);
              transformed.xz -= normal.xz * 0.022 * smoothstep(0.32, 0.16, hang);
            } else transformed.xz += normal.xz * 0.012 * smoothstep(0.38, 0.62, hang) * (1.0 - rig.x);
            transformed.xz += normal.xz * fit.x * loose;
            transformed.x += sign(position.x) * fit.x * 0.55 * rig.x * smoothstep(1.42, 1.2, position.y);
          }`,
        );
      }
      if (alone.tight) {
        shader.uniforms.tight = alone.tight;
        shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float tight;").replace(
          "#include <begin_vertex>",
          /* glsl */ `#include <begin_vertex>
          if (tight > 0.0 && position.y > 1.5) {
            vec3 from = position - vec3(0.0, 1.62, 0.012);
            float far = length(from / vec3(0.098, 0.112, 0.118));
            float under = smoothstep(1.55, 1.63, position.y + position.z * 0.45);
            if (far > 1.0) transformed = mix(transformed, vec3(0.0, 1.62, 0.012) + from / far, tight * under);
          }`,
        );
      }
      if (alone.skin) {
        shader.uniforms.skin = alone.skin;
        shader.uniforms.bareTo = { value: alone.bareTo ?? 0.945 };
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", `#include <common>\n${alone.fit ? "" : "attribute vec2 rig;\n"}varying float hand;`)
          .replace("#include <uv_vertex>", "#include <uv_vertex>\nhand = rig.x > 0.5 ? position.y : 9.0;");
      }
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\nuniform vec3 dye;${alone.skin ? "\nuniform vec2 skin;\nuniform float bareTo;\nvarying float hand;" : ""}`)
        .replace("#include <color_fragment>", "diffuseColor.rgb *= mix(vec3(1.0), dye, clamp(cloth.a * 1.25 - 0.25, 0.0, 1.0));");
    }
    // One seen from close by: the smaller pictures mix skin and cloth along the seams.
    paint(shader, Boolean(alone));
    if (alone?.sweat) {
      shader.uniforms.sweat = alone.sweat;
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 bare;").replace("#include <begin_vertex>", "#include <begin_vertex>\nbare = position;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\nuniform float sweat;\nvarying vec3 bare;\n${BEADS}`)
        // Cloth gets dark at the chest, the back and under the arms.
        .replace(ROUGH, `${ROUGH}
          if (sweat > 0.02) {
            float flesh = smoothstep(1.12, 1.35, cloth.r / max(cloth.g, 0.004)) * smoothstep(0.02, 0.06, cloth.r) * (1.0 - smoothstep(0.3, 0.6, cloth.a));
            float drops = beads(bare * 190.0) * smoothstep(0.35, 0.9, sweat);
            roughnessFactor = mix(roughnessFactor, 0.3 - 0.14 * drops, flesh * sweat * 0.75);
            diffuseColor.rgb *= 1.0 - flesh * sweat * 0.08;
            float soaked = max(smoothstep(0.16, 0.03, length(vec2(bare.x * 0.8, (bare.y - 1.24) * 0.62))), smoothstep(0.1, 0.03, length(vec2(abs(bare.x) - 0.17, (bare.y - 1.25) * 0.7))));
            soaked = smoothstep(0.25, 0.75, soaked * sweat * 1.25 + (beads(bare * 34.0) - 0.4) * 0.16);
            diffuseColor.rgb *= 1.0 - 0.4 * soaked * smoothstep(0.3, 0.6, cloth.a);
          }`);
    }
    if (alone?.skin) shader.fragmentShader = shader.fragmentShader.replace("diffuseColor.rgb *= cloth.rgb;", /* glsl */ `// Player.tsx has better hands than these.
if (hand < 0.889) discard;
if (hand < bareTo) cloth = mix(cloth, textureLod(map, skin, 0.0), smoothstep(bareTo, bareTo - 0.02, hand) * smoothstep(0.215, 0.26, cloth.a));
diffuseColor.rgb *= cloth.rgb;`);
  };
  material.customProgramCacheKey = () => `figure${alone ? "alone" : ""}${alone?.fit ? "fit" : ""}${alone?.tight ? "tight" : ""}${alone?.skin ? "skin" : ""}${alone?.sweat ? "sweat" : ""}`;
  return material;
}

/**
 * Which bones pull at each corner of a figure, worked out from where it is and from the weights
 * for arms and legs that scripts/blender/students.py stored. So any figure made that way can
 * wear the skeleton of body.ts.
 */
export function withBones(shape: THREE.BufferGeometry, trousers: boolean): THREE.BufferGeometry {
  if (shape.hasAttribute("skinIndex")) return shape;
  const [spots, rig] = [shape.getAttribute("position"), shape.getAttribute("rig")];
  const [index, weight] = [new Uint16Array(spots.count * 4), new Float32Array(spots.count * 4)];
  const { smoothstep, clamp } = THREE.MathUtils;
  const bone = (name: (typeof BONES)[number]) => BONES.indexOf(name);
  for (let i = 0; i < spots.count; i++) {
    const [x, y, z] = [spots.getX(i), spots.getY(i), spots.getZ(i)];
    const arm = clamp(rig.getX(i), 0, 1);
    // From the hips down cloth goes along with the thighs: trousers do, and a shirt that hangs
    // over them has to give way, or they would come through it.
    const thigh = 1 - smoothstep(y, 0.7, 0.9);
    const leg = trousers ? thigh : y > 0.7 && y < 0.9 ? (1 - arm) * thigh * 0.65 : clamp(rig.getY(i), 0, 1);
    const pulls: [number, number][] = [];
    const add = (name: (typeof BONES)[number], much: number) => much > 0.004 && pulls.push([bone(name), much]);
    const torso = Math.max(0, 1 - arm - leg);
    const [spine, chest, head] = [smoothstep(y, 0.95, 1.08), smoothstep(y, 1.1, 1.27), smoothstep(y, 1.41, 1.5)];
    add("hips", torso * (1 - spine));
    add("spine", torso * spine * (1 - chest));
    add("chest", torso * chest * (1 - head));
    add("head", torso * head);
    if (arm) {
      const fore = 1 - smoothstep(y, 1.045, 1.155);
      add(x > 0 ? "upperArmR" : "upperArmL", arm * (1 - fore));
      add(x > 0 ? "foreArmR" : "foreArmL", arm * fore);
    }
    if (leg) {
      // Between the legs, cloth follows both of them.
      const right = clamp(0.5 + x / 0.09, 0, 1);
      const shin = 1 - smoothstep(y, 0.43, 0.57);
      // Cloth hangs over the shoe and only half goes along with it.
      const foot = (1 - smoothstep(y, 0.055, 0.135)) * (trousers ? 0.45 : 1);
      const toes = trousers ? 0 : 1 - smoothstep(z, -0.135, -0.095);
      for (const [end, side] of [["R", right], ["L", 1 - right]] as const) {
        add(`thigh${end}`, leg * side * (1 - shin));
        add(`shin${end}`, leg * side * shin * (1 - foot));
        add(`foot${end}`, leg * side * shin * foot * (1 - toes));
        add(`toes${end}`, leg * side * shin * foot * toes);
      }
    }
    pulls.sort((a, b) => b[1] - a[1]);
    const most = pulls.slice(0, 4);
    const all = most.reduce((sum, [, much]) => sum + much, 0) || 1;
    most.forEach(([which, much], k) => {
      index[i * 4 + k] = which;
      weight[i * 4 + k] = much / all;
    });
  }
  if (trousers) {
    // The waistband sits under whatever hangs over it.
    const out = shape.getAttribute("normal");
    for (let i = 0; i < spots.count; i++) {
      const under = 0.014 * smoothstep(spots.getY(i), 0.76, 0.84);
      spots.setXYZ(i, spots.getX(i) - out.getX(i) * under, spots.getY(i), spots.getZ(i) - out.getZ(i) * under);
    }
  }
  return shape.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(index, 4)).setAttribute("skinWeight", new THREE.Float32BufferAttribute(weight, 4));
}

const gripping = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** The same figure with its hands on the bones for palms and fingers, so that it can hold things. */
export function withHands(shape: THREE.BufferGeometry, trousers: boolean): THREE.BufferGeometry {
  const ready = gripping.get(shape);
  if (ready) return ready;
  // The shape itself stays as it is, for whoever else shows it.
  const plain = new THREE.BufferGeometry().setIndex(shape.index);
  for (const [name, values] of Object.entries(shape.attributes)) plain.setAttribute(name, trousers && name === "position" ? values.clone() : values);
  const base = withBones(plain, trousers);
  const made = new THREE.BufferGeometry();
  for (const [name, values] of Object.entries(base.attributes)) made.setAttribute(name, values);
  made.setIndex(base.index);
  gripping.set(shape, made);
  if (trousers) return made;
  const [spots, rig] = [base.getAttribute("position"), base.getAttribute("rig")];
  const [index, weight] = [base.getAttribute("skinIndex").clone(), base.getAttribute("skinWeight").clone()];
  const { smoothstep } = THREE.MathUtils;
  for (let i = 0; i < spots.count; i++) {
    const [x, y, z] = [spots.getX(i), spots.getY(i), spots.getZ(i)];
    if (rig.getX(i) < 0.5 || y > 0.905) continue;
    const first = BONES.length + (x > 0 ? 0 : HANDS.length / 2);
    const palm = 1 - smoothstep(y, 0.87, 0.905);
    // The thumb stays with the palm.
    const finger = (1 - smoothstep(y, 0.785, 0.805)) * smoothstep(z, -0.066, -0.054);
    const tip = finger * (1 - smoothstep(y, 0.74, 0.76));
    index.setXYZW(i, BONES.indexOf(x > 0 ? "foreArmR" : "foreArmL"), first, first + 1, first + 2);
    weight.setXYZW(i, 1 - palm, palm - finger, finger - tip, tip);
  }
  // The middle of the biggest piece of bare hand in the picture.
  const [uv, at] = [base.getAttribute("uv"), base.index!];
  let most = 0;
  for (let i = 0; i < at.count; i += 3) {
    const [a, b, c] = [at.getX(i), at.getX(i + 1), at.getX(i + 2)];
    if ([a, b, c].some((k) => rig.getX(k) < 0.5 || spots.getY(k) > 0.89)) continue;
    const size = Math.abs((uv.getX(b) - uv.getX(a)) * (uv.getY(c) - uv.getY(a)) - (uv.getX(c) - uv.getX(a)) * (uv.getY(b) - uv.getY(a)));
    if (size > most) {
      most = size;
      made.userData.skin = new THREE.Vector2((uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3, (uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3);
    }
  }
  return made.setAttribute("skinIndex", index).setAttribute("skinWeight", weight);
}

/** What poses.ts writes for one person, as the shader reads it. */
const ROWS = ["poseA", "poseB", "poseC", "poseD", "poseE"] as const;

const POSED = /* glsl */ `
  float held = rig.x;
  // Below zero it is a shirt that hangs over the hips and only half follows the legs.
  float hem = step(rig.y, -0.001);
  float thigh = abs(rig.y);
  float rightHand = step(0.0, position.x);
  float outward = rightHand * 2.0 - 1.0;
  // Between the legs, cloth follows both of them.
  float side = clamp(position.x / mix(mix(0.05, 0.16, hem), 0.02, step(0.001, rig.x)), -1.0, 1.0);
  float beat = poseA.x, effort = poseA.y;
  float swing = sin(beat) * side * effort;
  float dash = clamp((effort - 1.0) / 0.55, 0.0, 1.0);
  float shin = 1.0 - smoothstep(0.40, 0.60, position.y);
  float forearm = held * (1.0 - smoothstep(1.06, 1.16, position.y));
  float leg = thigh * (swing * 0.40 * mix(1.0, 0.3 + 0.6 * smoothstep(0.86, 0.66, position.y), hem) + poseC.x);
  float knee = thigh * shin * (max(0.0, cos(beat) * side) * effort * (0.75 + dash * 0.25) + poseC.y);
  float arm = held * (0.06 - swing * 0.36 * (1.0 - min(1.0, abs(mix(poseB.y, poseB.x, rightHand)))) + mix(poseB.y, poseB.x, rightHand));
  float elbow = forearm * (0.16 * max(0.0, -swing) + dash * 0.95 + mix(poseB.w, poseB.z, rightHand));
  float bend = leg + arm;
  float inward = forearm * mix(poseD.w, poseD.z, rightHand) * outward;
  float lifted = -outward * (held * mix(poseE.w, poseC.w, rightHand)) - side * thigh * poseD.x;
  float above = max(step(0.001, rig.x), smoothstep(0.88, 1.12, position.y));
  float lean = above * poseA.w;
  float headed = smoothstep(1.41, 1.50, position.y) * (1.0 - step(0.001, rig.x));
  float twist = sin(beat) * effort * mix(-0.05, 0.10, above) + above * poseD.y;
  float look = headed * poseA.z + twist;
  float nod = headed * poseE.x;
  mat2 turn = mat2(cos(bend), sin(bend), -sin(bend), cos(bend));
  mat2 fold = mat2(cos(knee), -sin(knee), sin(knee), cos(knee));
  mat2 flex = mat2(cos(elbow), sin(elbow), -sin(elbow), cos(elbow));
  mat2 meet = mat2(cos(inward), -sin(inward), sin(inward), cos(inward));
  mat2 part = mat2(cos(lifted), -sin(lifted), sin(lifted), cos(lifted));
  // Bowing, the upper body comes forward.
  mat2 bow = mat2(cos(lean), -sin(lean), sin(lean), cos(lean));
  mat2 dip = mat2(cos(nod), -sin(nod), sin(nod), cos(nod));
  mat2 turned = mat2(cos(look), -sin(look), sin(look), cos(look));
  objectNormal.yz = fold * (flex * objectNormal.yz);
  objectNormal.xz = meet * objectNormal.xz;
  objectNormal.yz = turn * objectNormal.yz;
  objectNormal.xy = part * objectNormal.xy;
  objectNormal.yz = dip * objectNormal.yz;
  objectNormal.xz = turned * objectNormal.xz;
  objectNormal.yz = bow * objectNormal.yz;`;
const LIMBS = /* glsl */ `
  transformed.yz = flex * (transformed.yz - vec2(1.10, 0.04)) + vec2(1.10, 0.04);
  vec2 crook = vec2(0.215 * outward, 0.04);
  transformed.xz = meet * (transformed.xz - crook) + crook;
  transformed.yz = fold * (transformed.yz - vec2(0.50, 0.0)) + vec2(0.50, 0.0);
  vec2 pivot = rig.x > 0.0 ? vec2(1.372, 0.018) : vec2(0.92, 0.0);
  transformed.yz = turn * (transformed.yz - pivot) + pivot;
  vec2 root = rig.x > 0.0 ? vec2(0.165 * outward, 1.372) : vec2(0.0, 0.92);
  transformed.xy = part * (transformed.xy - root) + root;
  transformed.yz = dip * (transformed.yz - vec2(1.45, 0.02)) + vec2(1.45, 0.02);
  transformed.xz = turned * transformed.xz;
  transformed.x += cos(beat) * effort * 0.014 * smoothstep(0.1, 0.9, position.y);
  transformed.yz = bow * (transformed.yz - vec2(0.95, 0.0)) + vec2(0.95, 0.0);
  transformed.y += mix(-0.022 * effort * (1.0 - abs(cos(beat))), 0.075 * abs(cos(beat + 0.5)) - 0.03, dash) - poseC.z;`;

/**
 * For a crowd in which everyone holds themselves as poses.ts says. `hem` is the height
 * under which the trousers show, or 0 when a long shirt or skirt hangs over them.
 * The second material is for their shadows.
 */
export function createCrowdMaterials(figure: Figure, hem: number) {
  const { colour, surface } = figure;
  colour.anisotropy = surface.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({ map: colour, normalMap: surface, side: THREE.DoubleSide, envMapIntensity: 1.1 });
  material.normalScale.set(1, -1);
  const own = `#include <common>\nattribute vec2 rig;\n${ROWS.map((row) => `attribute vec4 ${row};`).join("\n")}`;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `${own}\nvarying vec3 vTrousers;`)
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>${POSED}`)
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>${LIMBS}
  float below = smoothstep(${hem.toFixed(3)}, ${(hem - 0.05).toFixed(3)}, position.y) * smoothstep(0.06, 0.10, position.y) * (1.0 - step(0.001, rig.x));
  vTrousers = mix(vec3(1.0), poseE.y * vec3(1.0 + poseE.z, 1.0, 1.0 - poseE.z), ${hem ? "below" : "0.0"});`,
      );
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vTrousers;");
    paint(shader);
    shader.fragmentShader = shader.fragmentShader.replace("diffuseColor.rgb *= cloth.rgb;", "diffuseColor.rgb *= cloth.rgb * mix(vTrousers, vec3(1.0), clamp(cloth.a * 1.25 - 0.25, 0.0, 1.0));");
  };
  material.customProgramCacheKey = () => `crowd${hem}`;
  veiled(material);
  const shadow = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  shadow.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", own).replace("#include <begin_vertex>", `#include <begin_vertex>\nvec3 objectNormal = vec3(0.0);${POSED}${LIMBS}`);
  };
  shadow.customProgramCacheKey = () => "crowd-shadow";
  return { material, shadow };
}

/** Room for the poses of `most` people on a copy of a figure's shape. */
export function withPoses(shape: THREE.BufferGeometry, most: number) {
  const geometry = shape.clone();
  const rows = new THREE.InstancedInterleavedBuffer(new Float32Array(most * 20), 20).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer;
  ROWS.forEach((row, k) => geometry.setAttribute(row, new THREE.InterleavedBufferAttribute(rows, 4, k * 4)));
  return { geometry: letGo(geometry), rows };
}
