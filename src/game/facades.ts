// Draws the buildings that buildings.ts planned.
//
// Every bay of every floor names a piece. Walls near the player get the real
// geometry through instancing. Behind them, and everywhere else, a single merged
// mesh shows a photograph of each piece, taken once at start-up.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ALL_PIECES, CODE, type FacadePlan, PIECE_NAMES, type PieceName, RECESS, type TrimName } from "./buildings.ts";
import { BAY, FLOOR_HEIGHT } from "./layout.ts";
import type { Surfaces } from "./materials.ts";
import { quality } from "./pace.ts";
import { sendFirst, toFloats } from "./shapes.ts";
import { GLASS_GLSL, wearGlass } from "./glass.ts";
import { shade, TILE } from "./solids.ts";

/** What a part is made of decides its material. `paint` takes the colour of doors and frames. */
type Matter = "plaster" | "paint" | "glass" | "room" | "metal" | "timber";
type Piece = Partial<Record<Matter, THREE.BufferGeometry>>;
export type Kit = Record<PieceName | TrimName, Piece>;

/** Gathers the pieces of scripts/blender/malang.py by name and by matter. */
export function readKit(scene: THREE.Object3D): Kit {
  const kit = {} as Kit;
  scene.updateMatrixWorld(true);
  for (const node of scene.children) {
    const parts = new Map<Matter, THREE.BufferGeometry[]>();
    node.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const matter = ((mesh.material as THREE.Material).name === "gold" ? "metal" : (mesh.material as THREE.Material).name) as Matter;
      const geometry = toFloats(mesh.geometry, ["position", "normal", "_shut"]).applyMatrix4(mesh.matrixWorld);
      geometry.setAttribute("shut", geometry.getAttribute("_shut")).deleteAttribute("_shut");
      // Surfaces are laid out in the shader, but expect the attribute to exist.
      geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(geometry.getAttribute("position").count * 2), 2));
      parts.set(matter, [...(parts.get(matter) ?? []), geometry]);
    });
    kit[node.name as PieceName] = Object.fromEntries([...parts].map(([matter, list]) => [matter, mergeGeometries(list)]));
  }
  kit.blank = { plaster: new THREE.PlaneGeometry(BAY, FLOOR_HEIGHT).translate(0, FLOOR_HEIGHT / 2, 0) };
  const missing = ALL_PIECES.filter((name) => !kit[name]);
  if (missing.length > 0) throw new Error(`Facade kit is missing ${missing.join(", ")}`);
  return kit;
}

// ---- Distant view ----

const METAL = "#33363a";
const TIMBER = "#7d5236";

const CELLS = 6;
const CELL_PIXELS = 256;

/**
 * Photographs every piece straight on. Returns shading with a mark for what is
 * painted (alpha 1: the wall's colour, a half: the colour of doors and frames),
 * and surface direction (alpha marks glass).
 */
export function photographKit(gl: THREE.WebGLRenderer, kit: Kit) {
  const size = CELLS * CELL_PIXELS;
  const make = () =>
    new THREE.WebGLRenderTarget(size, size, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      anisotropy: 8,
    });
  const colour = make();
  const normal = make();
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-BAY / 2, BAY / 2, FLOOR_HEIGHT / 2, -FLOOR_HEIGHT / 2, 0, 4);
  camera.position.set(0, FLOOR_HEIGHT / 2, 2);

  // Alpha is data here, so materials write it untouched and never blend.
  const flat = (colour: string, mark: number) =>
    new THREE.ShaderMaterial({
      uniforms: { colour: { value: new THREE.Color(colour) }, mark: { value: mark } },
      vertexShader: "varying float deep;\nattribute float shut;\nvoid main() { deep = shut; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      // Folds get less of the sky.
      fragmentShader: "uniform vec3 colour;\nuniform float mark;\nvarying float deep;\nvoid main() { gl_FragColor = vec4(colour * (1.0 - 0.62 * smoothstep(0.05, 1.0, deep)), mark); }",
      blending: THREE.NoBlending,
    });
  const colourOf: Record<Matter, THREE.Material> = {
    plaster: flat("#ffffff", 1),
    paint: flat("#ffffff", 0.5),
    glass: flat("#2b3036", 0),
    room: flat("#3a332c", 0),
    metal: flat(METAL, 0),
    timber: flat(TIMBER, 0),
  };
  const facing = (alpha: number) => new THREE.MeshNormalMaterial({ transparent: true, opacity: alpha, blending: THREE.NoBlending });
  const solid = facing(0);
  const pane = facing(1);

  const before = {
    target: gl.getRenderTarget(),
    colour: gl.getClearColor(new THREE.Color()),
    alpha: gl.getClearAlpha(),
    autoClear: gl.autoClear,
  };
  gl.autoClear = false;
  for (const [target, clear] of [
    [colour, "#000000"],
    [normal, "#8080ff"],
  ] as const) {
    gl.setRenderTarget(target);
    gl.setClearColor(clear, 0);
    gl.clear();
    PIECE_NAMES.forEach((name, i) => {
      scene.clear();
      for (const [matter, geometry] of Object.entries(kit[name]) as [Matter, THREE.BufferGeometry][]) {
        scene.add(new THREE.Mesh(geometry, target === colour ? colourOf[matter] : matter === "glass" ? pane : solid));
      }
      target.viewport.set((i % CELLS) * CELL_PIXELS, Math.floor(i / CELLS) * CELL_PIXELS, CELL_PIXELS, CELL_PIXELS);
      gl.setRenderTarget(target);
      gl.clearDepth();
      gl.render(scene, camera);
    });
    target.viewport.set(0, 0, size, size);
  }
  gl.setRenderTarget(before.target);
  gl.setClearColor(before.colour, before.alpha);
  gl.autoClear = before.autoClear;
  return { colour: colour.texture, normal: normal.texture };
}

export function distantMaterial() {
  // Filled in once the photographs are taken.
  const facing = { value: null as THREE.Texture | null };
  const material = new THREE.MeshStandardMaterial({
    map: new THREE.Texture(),
    roughness: 0.92,
    metalness: 0,
    vertexColors: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.facing = facing;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 lit;\nvarying vec4 vLit;\nvarying float vHeight;\nvarying vec3 vAlong;")
      .replace(
        "#include <uv_vertex>",
        /* glsl */ `#include <uv_vertex>
        vLit = lit;
        vHeight = position.y;
        vAlong = normalize(normalMatrix * vec3(normal.z, 0.0, -normal.x));`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform sampler2D facing;\nvarying vec4 vLit;\nvarying float vHeight;\nvarying vec3 vAlong;",
      )
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
        vec4 photo = texture2D(map, vMapUv);
        vec4 relief = texture2D(facing, vMapUv);
        // Next to glass the mark passes a half as well, and a sliver of frame is right there.
        vec3 paint = mix(vec3(1.0), vLit.yzw, smoothstep(0.2, 0.45, photo.a));
        diffuseColor.rgb = photo.rgb * mix(paint, vColor.rgb, smoothstep(0.55, 0.85, photo.a));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.18, 0.21), relief.a);
        diffuseColor.rgb *= mix(0.8, 1.0, smoothstep(0.1, 1.0, vHeight));`,
      )
      .replace("#include <color_fragment>", "")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(roughness, 0.12, relief.a);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = relief.a * 0.62;")
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `
        vec3 bent = relief.xyz * 2.0 - 1.0;
        vec3 upward = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        normal = normalize(vAlong * bent.x + upward * bent.y + normal * max(bent.z, 0.2));`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        "totalEmissiveRadiance += vec3(1.0, 0.72, 0.42) * vLit.x * relief.a * switched(vLit.x > 0.99 ? 0.1 : fract(vLit.x * 7.3 + 0.2)) * 1.9;",
      );
  };
  const show = (photo: { colour: THREE.Texture; normal: THREE.Texture }) => {
    material.map = photo.colour;
    facing.value = photo.normal;
  };
  return { material, show };
}

const isTrim = (code: number) => code >= PIECE_NAMES.length;

/** One quad per bay for the entire town, sitting just behind the real pieces. */
export function distantGeometry(plan: FacadePlan): THREE.BufferGeometry[] {
  const tiles = new Map<string, number[]>();
  plan.piece.forEach((code, i) => {
    if (isTrim(code)) return;
    const key = `${Math.floor(plan.x[i]! / TILE)},${Math.floor(plan.z[i]! / TILE)}`;
    const list = tiles.get(key);
    if (list) list.push(i);
    else tiles.set(key, [i]);
  });
  const inset = 0.004;
  return [...tiles].map(([key, parts]) => {
    const count = parts.length * 4;
    const position = new Float32Array(count * 3);
    const normal = new Int8Array(count * 4);
    const colour = new Uint8Array(count * 4);
    const uv = new Uint16Array(count * 2);
    const lit = new Uint8Array(count * 4);
    const index = new Uint32Array(parts.length * 6);
    parts.forEach((part, i) => {
      const cell = plan.piece[part]!;
      const [sin, cos] = [Math.sin(plan.facing[part]!), Math.cos(plan.facing[part]!)];
      const rgb = shade(plan.tint[part]!);
      const paint = shade(plan.paint[part]!);
      for (let corner = 0; corner < 4; corner++) {
        const u = corner === 1 || corner === 2 ? 1 : 0;
        const v = corner >> 1;
        const at = i * 4 + corner;
        const along = (u - 0.5) * BAY * plan.stretch[part]!;
        position[at * 3] = plan.x[part]! + cos * along - sin * RECESS;
        position[at * 3 + 1] = plan.y[part]! + v * FLOOR_HEIGHT;
        position[at * 3 + 2] = plan.z[part]! - sin * along - cos * RECESS;
        normal[at * 4] = Math.round(sin * 127);
        normal[at * 4 + 2] = Math.round(cos * 127);
        colour.set(rgb, at * 4);
        colour[at * 4 + 3] = 255;
        uv[at * 2] = (((cell % CELLS) + inset + u * (1 - inset * 2)) / CELLS) * 65535;
        uv[at * 2 + 1] = ((Math.floor(cell / CELLS) + inset + v * (1 - inset * 2)) / CELLS) * 65535;
        lit[at * 4] = plan.lit[part]! * 255;
        lit.set(paint, at * 4 + 1);
      }
      index.set([0, 1, 2, 0, 2, 3].map((k) => i * 4 + k), i * 6);
    });
    const geometry = new THREE.BufferGeometry();
    geometry.name = key;
    geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 4, true));
    geometry.setAttribute("color", new THREE.BufferAttribute(colour, 4, true));
    geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2, true));
    geometry.setAttribute("lit", new THREE.BufferAttribute(lit, 4, true));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    geometry.computeBoundingSphere();
    return geometry;
  });
}

// ---- Close view ----

/**
 * A room behind the wall. It is not real: for each pixel the shader works out where
 * a line of sight would meet a wall, floor or ceiling. Shops show shelves of goods.
 */
function roomMaterial(shop: boolean) {
  const material = new THREE.MeshStandardMaterial({
    color: "#050403",
    roughness: 0.08,
    emissive: "#ffffff",
  });
  material.onBeforeCompile = (shader) => {
    wearGlass(shader);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPane;\nvarying vec3 vEye;\nvarying float vSeed;")
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
        vPane = position;
        vec3 gap = cameraPosition - instanceMatrix[3].xyz;
        // Pieces may be stretched sideways, which this undoes.
        vEye = vec3(dot(gap, instanceMatrix[0].xyz) / dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(gap, instanceMatrix[1].xyz), dot(gap, instanceMatrix[2].xyz));
        vSeed = fract(sin(dot(floor(instanceMatrix[3].xyz * 4.0), vec3(12.98, 78.23, 37.71))) * 43758.5);`,
      );
    const inside = shop
      ? /* glsl */ `
        vec3 room = vec3(0.3, 0.29, 0.27);
        if (far == reach.y) room = line.y > 0.0 ? vec3(0.34) + step(abs(meet.z + 2.1), 0.07) * step(abs(meet.x), 0.6) * 5.0 : vec3(0.27, 0.25, 0.23) * (0.8 + 0.2 * step(0.04, min(fract(meet.x * 2.5), fract(meet.z * 2.5))));
        else if (meet.y < 2.35) {
          // Each shop sells its own kind of thing.
          float run = far == reach.z ? meet.x : meet.z;
          float trade = fract(vSeed * 23.0);
          vec3 wall = mix(vec3(0.42, 0.4, 0.36), vec3(0.24, 0.3, 0.3), step(0.6, fract(vSeed * 5.0)));
          if (trade < 0.4) {
            // Shelves, packed unevenly with boxes and jars in quiet colours.
            float size = 0.1 + 0.16 * fract(vSeed * 17.0);
            vec2 shelf = vec2(run / size, meet.y / 0.46);
            vec2 item = floor(shelf), part = fract(shelf);
            float roll = fract(sin(dot(item, vec2(12.9898, 78.233)) + vSeed * 91.0) * 43758.5453);
            float group = fract(sin(dot(floor(item / vec2(4.0, 1.0)), vec2(39.3, 11.1)) + vSeed * 7.0) * 43758.5453);
            vec3 goods = mix(vec3(0.42, 0.36, 0.28), 0.5 + 0.5 * cos(6.2831 * (group + vec3(0.0, 0.33, 0.67))), 0.28 + 0.3 * step(0.7, group)) * (0.3 + 0.35 * roll);
            float there = step(0.05, part.x) * step(part.y, 0.4 + group * 0.35 + roll * 0.12) * step(0.15, roll);
            room = mix(vec3(0.06, 0.052, 0.045), goods, there);
            room = mix(room, vec3(0.26, 0.22, 0.18), step(0.93, part.y));
          } else if (trade < 0.62) {
            // Clothes on rails.
            float item = floor(run / 0.13);
            float roll = fract(sin(item * 12.9898 + vSeed * 91.0) * 43758.5453);
            vec3 cloth = mix(vec3(0.5, 0.46, 0.42), 0.5 + 0.5 * cos(6.2831 * (roll + vec3(0.0, 0.33, 0.67))), 0.4) * (0.2 + 0.45 * fract(roll * 7.0));
            float drape = (0.75 + 0.25 * sin(run * 140.0)) * step(0.8 + roll * 0.35, meet.y) * step(meet.y, 1.85);
            room = drape > 0.0 ? cloth * drape : wall * (meet.y < 0.7 ? 0.5 : 0.8);
          } else {
            // A counter with glass, a few posters, and a dark doorway to the back.
            float poster = step(0.3, fract(run * 0.9 + vSeed)) * step(1.35, meet.y) * step(meet.y, 1.95) * step(0.5, fract(sin(floor(run * 0.9 + vSeed) * 91.7) * 437.5));
            room = mix(wall, mix(vec3(0.36, 0.33, 0.28), 0.25 + 0.2 * cos(6.2831 * (vSeed * 3.0 + floor(run * 0.9 + vSeed) * 0.37 + vec3(0.0, 0.2, 0.5))), 0.4) * (0.6 + 0.4 * step(0.25, fract(meet.y * 5.0))), poster);
            room = mix(room, vec3(0.03, 0.026, 0.022), step(abs(run - 0.7), 0.42) * step(meet.y, 2.05));
            if (meet.y < 0.95) room = mix(vec3(0.22, 0.16, 0.11), vec3(0.34, 0.36, 0.36), step(0.45, meet.y)) * (0.7 + 0.3 * step(0.04, fract(run * 1.3)));
          }
        }
        // Shops have their lamps on by now: white tubes in most, warm bulbs in some.
        vec3 lamp = mix(vec3(1.0, 0.92, 0.78), vec3(1.0, 0.66, 0.36), step(0.55, fract(vSeed * 61.0)));
        totalEmissiveRadiance = room * lamp * mix(1.5, 1.05, clamp(-meet.z / 4.0, 0.0, 1.0)) * (0.55 + 0.45 * fract(vSeed * 37.0)) * mix(0.8, 1.25, switched(0.1)) * mix(1.0, 0.03 + 0.97 * switched(0.1), nightOn);`
      : /* glsl */ `
        vec3 paint = mix(vec3(0.62, 0.56, 0.47), vec3(0.42, 0.47, 0.5), step(0.6, vSeed));
        vec3 room = paint * 0.62;
        if (far == reach.y) {
          room = line.y > 0.0 ? vec3(0.7) : vec3(0.24, 0.16, 0.1);
        } else if (far == reach.z) {
          float shelf = step(meet.y, 0.75 + step(0.4, fract(meet.x * 0.5 + vSeed * 7.0)) * 0.9);
          room = mix(paint, paint * vec3(0.3, 0.24, 0.2), shelf);
        }
        room *= mix(1.0, 0.35, clamp(-meet.z / 4.4, 0.0, 1.0));
        // Many windows have a curtain drawn, wholly or in part.
        float drawn = fract(vSeed * 29.0);
        float cloth = step(0.42, fract(vSeed * 13.0)) * step(drawn * 1.3, abs(vPane.x));
        vec3 fabric = mix(vec3(0.66, 0.62, 0.53), mix(vec3(0.34, 0.42, 0.4), vec3(0.5, 0.31, 0.24), step(0.5, drawn)), step(0.6, fract(vSeed * 41.0)));
        room = mix(room, fabric * (0.75 + 0.25 * sin(vPane.x * 55.0)) * 1.4, cloth);
        totalEmissiveRadiance = room * (vColor.rgb * vec3(1.0, 0.86, 0.66) * switched(vColor.r > 0.99 ? 0.1 : fract(vColor.r * 7.3 + 0.2)) * 1.9 + (1.0 - nightOn) * vec3(0.13, 0.13, 0.15));`;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vPane;\nvarying vec3 vEye;\nvarying float vSeed;\n${GLASS_GLSL}`)
      .replace("#include <color_fragment>", "")
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `
        vec3 line = normalize(vPane - vEye);
        line = mix(line, vec3(0.0001), lessThan(abs(line), vec3(0.0001)));
        vec3 reach = max((vec3(-1.5, 0.0, -4.4) - vPane) / line, (vec3(1.5, 3.0, 0.3) - vPane) / line);
        float far = min(reach.x, min(reach.y, reach.z));
        vec3 meet = vPane + line * far;
        ${inside}
        vec3 toEye = normalize(vViewPosition);
        float back = glare(toEye, normal) * ${shop ? "0.8" : "1.25"};
        totalEmissiveRadiance = totalEmissiveRadiance * (1.0 - min(back, 1.0)) + mirrored(toEye, normal, vPane.xy + vSeed * 9.0) * min(back, 1.0) * streetSeen;`,
      )
      .replace("#include <aomap_fragment>", "reflectedLight.indirectSpecular *= 1.0 - streetSeen;");
  };
  material.customProgramCacheKey = () => (shop ? "shop" : "room");
  return material;
}

const WARM = [1, 0.8, 0.55] as const;
/** Side of the squares that sort pieces by place, in metres. */
const SQUARE = 40;

/** Most copies of one piece shown at once. Reached only in the densest corners. */
const MOST = 1000;

/** The facade pieces of one map square, as columns of numbers. */
export interface Placed {
  place: Float32Array;
  /** Facing and stretch. */
  turn: Float32Array;
  /** Piece, light, three of the wall's colour, three of the paint's. */
  look: Uint8Array;
}

/** Real geometry for the walls near the player that they can actually see. */
export function createCloseFacades(kit: Kit, surfaces: Surfaces, most: number, shadows: boolean) {
  const group = new THREE.Group();
  const materials: Record<Matter, THREE.Material> = {
    plaster: surfaces.plaster,
    paint: surfaces.enamel,
    glass: roomMaterial(false),
    room: roomMaterial(true),
    metal: new THREE.MeshStandardMaterial({ color: METAL, roughness: 0.42, metalness: 0.55 }),
    timber: new THREE.MeshStandardMaterial({ color: TIMBER, roughness: 0.62 }),
  };
  const looking = new THREE.Vector3();
  // Pieces by small squares, so only the neighbourhood is searched.
  const squares = new Map<number, { placed: Placed; list: number[] }[]>();
  const squareAt = (i: number, j: number) => (i + 2048) * 4096 + j + 2048;
  const seen = { x: Infinity, z: Infinity, angle: 0, range: 0 };
  function add(key: string, placed: Placed) {
    const lists = new Map<number, number[]>();
    for (let i = 0; i < placed.place.length / 3; i++) {
      const at = squareAt(Math.floor(placed.place[i * 3]! / SQUARE), Math.floor(placed.place[i * 3 + 2]! / SQUARE));
      const list = lists.get(at);
      if (list) list.push(i);
      else lists.set(at, [i]);
    }
    for (const [at, list] of lists) squares.set(at, [...(squares.get(at) ?? []), { placed, list }]);
    owned.set(key, placed);
    seen.x = Infinity;
  }
  const owned = new Map<string, Placed>();
  function remove(key: string) {
    const gone = owned.get(key);
    owned.delete(key);
    for (const [at, groups] of squares) {
      const left = groups.filter(({ placed }) => placed !== gone);
      if (left.length === 0) squares.delete(at);
      else if (left.length < groups.length) squares.set(at, left);
    }
  }

  const meshes = new Map<number, { matter: Matter; mesh: THREE.InstancedMesh }[]>();
  for (const [name, piece] of Object.entries(kit)) {
    const list = (Object.entries(piece) as [Matter, THREE.BufferGeometry][]).map(([matter, geometry]) => {
      const mesh = new THREE.InstancedMesh(geometry, materials[matter], MOST);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.receiveShadow = shadows;
      mesh.castShadow = shadows && matter === "plaster";
      if (matter === "plaster" || matter === "glass" || matter === "paint") mesh.setColorAt(0, new THREE.Color());
      group.add(mesh);
      return { matter, mesh };
    });
    meshes.set(CODE.get(name as PieceName)!, list);
  }

  /** Chooses what to show again once the camera has moved or turned a little. */
  function update(camera: THREE.Camera) {
    const { x, z } = camera.position;
    camera.getWorldDirection(looking);
    const angle = Math.atan2(looking.x, looking.z);
    const turned = Math.abs(Math.atan2(Math.sin(angle - seen.angle), Math.cos(angle - seen.angle)));
    // A weak card gets them from a little closer by; further on the walls carry their photographs.
    const range = most * Math.max(0.62, Math.min(1, quality.reach + 0.2));
    if (Math.hypot(x - seen.x, z - seen.z) < 2.5 && turned < 0.1 && seen.range === range) return;
    Object.assign(seen, { x, z, angle, range });

    const used = new Map<number, number>();
    const show = ({ place, turn, look }: Placed, i: number) => {
      const dx = place[i * 3]! - x;
      const dz = place[i * 3 + 2]! - z;
      const piece = look[i * 8]!;
      if (dx * dx + dz * dz > range * range) return;
      const sin = Math.sin(turn[i * 2]!);
      const cos = Math.cos(turn[i * 2]!);
      if (dx * sin + dz * cos > 0.5) return; // Faces away.
      const ahead = dx * looking.x + dz * looking.z;
      const aside = Math.abs(dx * looking.z - dz * looking.x);
      if (ahead < -5 || aside > ahead * 1.6 + 14) return; // Out of view.
      const slot = used.get(piece) ?? 0;
      if (slot >= MOST) return;
      used.set(piece, slot + 1);
      const wide = turn[i * 2 + 1]!;
      const lit = look[i * 8 + 1]! / 255;
      for (const { matter, mesh } of meshes.get(piece)!) {
        const m = mesh.instanceMatrix.array;
        const at = slot * 16;
        m[at] = cos * wide;
        m[at + 2] = -sin * wide;
        m[at + 5] = 1;
        m[at + 8] = sin;
        m[at + 10] = cos;
        m[at + 12] = place[i * 3]!;
        m[at + 13] = place[i * 3 + 1]!;
        m[at + 14] = place[i * 3 + 2]!;
        m[at + 15] = 1;
        const colours = mesh.instanceColor?.array;
        if (colours) {
          for (let c = 0; c < 3; c++) colours[slot * 3 + c] = matter === "glass" ? WARM[c]! * lit : look[i * 8 + (matter === "paint" ? 5 : 2) + c]! / 255;
        }
      }
    };
    for (let i = Math.floor((x - range) / SQUARE); i <= Math.floor((x + range) / SQUARE); i++) {
      for (let j = Math.floor((z - range) / SQUARE); j <= Math.floor((z + range) / SQUARE); j++) squares.get(squareAt(i, j))?.forEach(({ placed, list }) => list.forEach((k) => show(placed, k)));
    }
    for (const [piece, list] of meshes) {
      for (const { mesh } of list) {
        mesh.count = used.get(piece) ?? 0;
        mesh.visible = mesh.count > 0;
        if (mesh.visible) sendFirst(mesh);
      }
    }
  }
  return { group, update, add, remove };
}
