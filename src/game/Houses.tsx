import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { useModel } from "./model.ts";
import { GLASS_GLSL, wearGlass } from "./glass.ts";
import { CURB_HEIGHT } from "./layout.ts";
import { onLight } from "./light.ts";
import { copyOf, HOUSE_ERRORS, lightness, screen } from "./lod.ts";
import type { createSurfaces } from "./materials.ts";
import { quality } from "./pace.ts";
import { compact } from "./shapes.ts";
import { loadTexture } from "./textures.ts";
import { isLowPower } from "./world.ts";

export type Surfaces = ReturnType<typeof createSurfaces>;

/** Shop glass, rooms behind it and lamps, in one material. Alpha says which: 1 is dark glass, 0 is a lamp. */
function shineMaterial() {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    wearGlass(shader);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSpot;\nvarying vec3 vOut;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position;\nvOut = normal;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vSpot;\nvarying vec3 vOut;\n${GLASS_GLSL}`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nif (vColor.a < 0.3) roughnessFactor = 0.9;")
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `
        vec3 warm = vec3(1.0, 0.6, 0.27);
        float pane = step(0.3, vColor.a) * step(abs(vOut.y), 0.5);
        if (pane < 0.5) totalEmissiveRadiance += litAt(vSpot.xz) * warm * (vColor.a < 0.05 ? vec3(9.0) : vColor.a < 0.3 ? vColor.rgb * 7.0 : vec3(1.0 - vColor.a));
        else {
          // A room of its own behind every 3.2 metres of window, worked out for each pixel.
          vec3 out_ = normalize(vec3(vOut.x, 0.0, vOut.z) + vec3(0.00001));
          vec3 aside = vec3(out_.z, 0.0, -out_.x);
          vec3 look = normalize(vSpot + vec3(0.0, ${CURB_HEIGHT}, 0.0) - cameraPosition);
          vec3 line = vec3(dot(look, aside), look.y, max(0.001, -dot(look, out_)));
          line = mix(line, vec3(0.0001), lessThan(abs(line), vec3(0.0001)));
          vec2 spot = vec2(dot(vSpot, aside), vSpot.y) / vec2(3.2, 3.4);
          vec2 cell = floor(spot);
          vec2 in_ = fract(spot) * vec2(3.2, 3.4);
          float seed = fract(sin(dot(vec3(cell, floor(dot(vSpot, out_))), vec3(12.98, 78.23, 37.7))) * 43758.5);
          vec3 reach = vec3(((line.x > 0.0 ? 3.2 : 0.0) - in_.x) / line.x, ((line.y > 0.0 ? 3.4 : 0.0) - in_.y) / line.y, 3.8 / line.z);
          float far = min(reach.x, min(reach.y, reach.z));
          vec3 meet = vec3(in_, 0.0) + line * far;
          vec3 paint = mix(vec3(0.62, 0.57, 0.49), vec3(0.44, 0.5, 0.5), step(0.6, seed));
          vec3 room = paint * 0.62;
          if (far == reach.y) room = line.y > 0.0 ? vec3(0.68) : vec3(0.23, 0.17, 0.12);
          else if (far == reach.z) room = mix(paint, paint * vec3(0.3, 0.25, 0.21), step(meet.y, 0.8 + step(0.4, fract(meet.x * 0.6 + seed * 7.0)) * 0.95));
          room *= mix(1.0, 0.4, clamp(meet.z / 3.8, 0.0, 1.0));
          // Some have a pale curtain drawn, or blinds.
          float drawn = fract(seed * 29.0);
          float across = abs(in_.x - 1.6) / 1.6;
          vec3 cloth = mix(vec3(0.6, 0.57, 0.49), vec3(0.42, 0.46, 0.43), step(0.6, fract(seed * 41.0))) * (0.8 + 0.2 * sin(in_.x * 46.0));
          room = mix(room, cloth, step(0.45, fract(seed * 13.0)) * step(drawn * 1.35, across));
          vec3 toEye = normalize(vViewPosition);
          float back = min(1.0, glare(toEye, normal) * 1.25);
          vec3 tint = 0.55 + 0.45 * vColor.rgb / max(0.02, max(vColor.r, max(vColor.g, vColor.b)));
          totalEmissiveRadiance += room * tint * (switched(fract(seed * 17.0)) * warm * (1.0 - vColor.a) * 2.6 + (1.0 - lampsOn) * vec3(0.15, 0.15, 0.165)) * (1.0 - back);
          totalEmissiveRadiance += mirrored(toEye, normal, spot * 3.0 + seed * 9.0) * back * streetSeen;
          diffuseColor.rgb *= 0.25;
        }`,
      )
      .replace("#include <aomap_fragment>", "if (vColor.a >= 0.3) reflectedLight.indirectSpecular *= 1.0 - streetSeen;");
  };
  return material;
}

interface Piece { mesh: THREE.Mesh; box: THREE.Box3; copies: THREE.BufferGeometry[] }
const built = new WeakMap<THREE.Object3D, Piece[]>();
/** A phone has no room for the same corners twice: the graphics card keeps them, the page does not. */
function forget(this: THREE.BufferAttribute) {
  (this as { array: unknown }).array = new (this.array.constructor as Uint8ArrayConstructor)(0);
}

/** Houses built one by one: around the Tugu, along Kayutangan and in the kampung behind it. */
export function Houses({ path, surfaces, reach = Infinity }: { path: string; surfaces: Surfaces; reach?: number }) {
  const { scene } = useModel(path);
  const parts = useMemo(() => {
    const known = built.get(scene);
    if (known) return known;
    const materials: Record<string, THREE.Material> = { wall: surfaces.plasterTinted, small: surfaces.plasterTinted, fresh: surfaces.plasterFresh, "small-fresh": surfaces.plasterFresh, roof: surfaces.tiles, shine: shineMaterial() };
    const all = new Map<string, Piece>();
    scene.updateMatrixWorld(true);
    const found: { mesh: THREE.Mesh; of: string; lod: number }[] = [];
    scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh) found.push({ mesh, ...copyOf(mesh.geometry, mesh.uuid) });
    });
    // The full shapes first: their copies share the corners.
    for (const { mesh, of, lod } of found.sort((a, b) => a.lod - b.lod)) {
      const full = all.get(of)?.copies[0];
      if (full) {
        const copy = new THREE.BufferGeometry().setIndex(mesh.geometry.index);
        for (const [name, corners] of Object.entries(full.attributes)) copy.setAttribute(name, corners);
        copy.boundingBox = full.boundingBox;
        copy.boundingSphere = full.boundingSphere;
        all.get(of)!.copies[lod] = copy;
        continue;
      }
      const name = (mesh.material as THREE.Material).name;
      const geometry = compact(mesh.geometry, mesh.matrixWorld);
      // Nobody asks the file for its corners again.
      for (const key of Object.keys(mesh.geometry.attributes)) mesh.geometry.deleteAttribute(key);
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      if (isLowPower) for (const corners of Object.values(geometry.attributes)) (corners as THREE.BufferAttribute).onUpload(forget);
      const placed = new THREE.Mesh(geometry, materials[name]);
      placed.name = name;
      placed.position.y = CURB_HEIGHT;
      placed.castShadow = name !== "shine";
      placed.receiveShadow = true;
      all.set(of, { mesh: placed, box: geometry.boundingBox!, copies: [geometry] });
    }
    const parts = [...all.values()];
    built.set(scene, parts);
    return parts;
  }, [scene, surfaces]);
  useFrame(({ camera }) => {
    for (const { mesh, box, copies } of parts) {
      const away = box.distanceToPoint(camera.position);
      const far = Math.min(reach, mesh.name.startsWith("small") ? 130 * quality.reach : Infinity);
      mesh.visible = away < far;
      if (copies.length > 1) mesh.geometry = copies[Math.min(copies.length - 1, lightness(HOUSE_ERRORS, away, screen.dots))]!;
    }
  });
  return parts.map(({ mesh }) => <primitive key={mesh.uuid} object={mesh} />);
}

/** Signs, murals and advertisements on those houses: scripts/build-row-art.mjs drew them. */
export function Pictures({ spots, sheet }: { spots: number[][]; sheet: string }) {
  const mesh = useMemo(() => {
    const [positions, normals, uvs]: [number[], number[], number[]] = [[], [], []];
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (const spot of spots) {
      const corner = (k: number) => spot.slice(k * 3, k * 3 + 3);
      const [u0, v0, u1, v1] = spot.slice(12) as [number, number, number, number];
      const uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] as const;
      a.fromArray(corner(0));
      const normal = b.fromArray(corner(1)).sub(a).cross(c.fromArray(corner(3)).sub(a)).normalize().toArray();
      for (const k of [0, 1, 2, 0, 2, 3]) {
        positions.push(...corner(k));
        normals.push(...normal);
        uvs.push(...uv[k]!);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    const map = loadTexture(sheet, true, 1024);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    const material = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.75, emissive: "#ffffff", emissiveMap: map });
    // Spotlights reach them after dark.
    onLight((lamps) => (material.emissiveIntensity = lamps * 0.32));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = CURB_HEIGHT;
    mesh.receiveShadow = true;
    return mesh;
  }, [sheet, spots]);
  return <primitive object={mesh} />;
}
