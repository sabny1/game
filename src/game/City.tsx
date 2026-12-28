import { letGo } from "./letGo.ts";
import { modelFile, preloadModel, useModel } from "./model.ts";
import { planSeats } from "./seats.ts";
import { useFrame, useThree } from "@react-three/fiber";
import { use, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Houses, Pictures } from "./Houses.tsx";
import { dotsPerMetre, screen } from "./lod.ts";
import { createCloseFacades, distantMaterial, photographKit, readKit } from "./facades.ts";
import { air } from "./weather.ts";
import { barkMaterial, gust, leafMaterial, sway, useTrees } from "./foliage.ts";
import { Fountains, Furniture, KayutanganBoards } from "./Furniture.tsx";
import { Kampung } from "./Kampung.tsx";
import { CURB_HEIGHT, LANDMARKS } from "./layout.ts";
import { day, onLight } from "./light.ts";
import { clayRoof, createSurfaces, surface } from "./materials.ts";
import { neonMaterial } from "./neon.ts";
import { quality } from "./pace.ts";
import rowArt from "./row-art.json" with { type: "json" };
import { toFloats } from "./shapes.ts";
import { curbTexture, loadTexture, signAtlas } from "./textures.ts";
import { cityFiles, createStream, shapeOf } from "./tiles.ts";
import { type Copies, SQUARE, sortCopies, TREE_KINDS, type TreeKind, TREES, unpackCopy } from "./trees.ts";
import { isLowPower, live } from "./world.ts";
import { APRON, fromSite } from "../workshop/place.ts";
import { veiled } from "./veil.ts";
import { rippled } from "./water.ts";

const MODELS = {
  facades: "/models/facades.glb",
  lamp: "/models/street-lamp.glb",
  malang: "/models/malang.glb",
  places: modelFile("places"),
};
for (const path of Object.values(MODELS)) preloadModel(path);

/** How far real facade geometry reaches before photographs take over, in metres. */
const CLOSE_RANGE = isLowPower ? 26 : 42;


interface Culled {
  mesh: THREE.InstancedMesh;
  items: Copies;
  /** Metres from which, and to which, it is drawn. */
  from?: number;
  range: number;
  /** Metres around the foot that the thing may take up. */
  room?: number;
}

/** Most copies of one thing on screen at once. */
const MOST = 1500;

/** Keeps only copies that are near and in view, so the graphics card can rest. */
function useCulling(parts: Culled[]) {
  const seen = useRef({ position: new THREE.Vector3(Infinity), rotation: new THREE.Quaternion() });
  const tools = useMemo(
    () => ({ frustum: new THREE.Frustum(), view: new THREE.Matrix4(), ball: new THREE.Sphere(undefined, 9), tint: new THREE.Color() }),
    [],
  );
  useEffect(() => {
    seen.current.position.setScalar(Infinity);
  }, [parts]);
  const reach = useRef(1);
  useFrame(({ camera }) => {
    if (reach.current !== quality.reach) seen.current.position.setScalar(Infinity);
    reach.current = quality.reach;
    const { position, rotation } = seen.current;
    if (position.distanceToSquared(camera.position) < 4 && rotation.angleTo(camera.quaternion) < 0.06) return;
    position.copy(camera.position);
    rotation.copy(camera.quaternion);
    tools.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    tools.frustum.setFromProjectionMatrix(tools.view);
    for (const { mesh, items, from = 0, range: most, room = 9 } of parts) {
      const range = most * quality.reach;
      const nearest = from * quality.reach;
      tools.ball.radius = room;
      let slot = 0;
      for (const square of items.squares) {
        if (Math.hypot(square.x - camera.position.x, square.z - camera.position.z) > range + SQUARE * 0.71) continue;
        for (const { matrix, colour } of square.list) {
          tools.ball.center.setFromMatrixPosition(matrix);
          const gap = Math.hypot(tools.ball.center.x - camera.position.x, tools.ball.center.z - camera.position.z);
          if (gap > range || gap < nearest) continue;
          tools.ball.center.y += room / 3;
          if (slot === mesh.instanceMatrix.count || !tools.frustum.intersectsSphere(tools.ball)) continue;
          mesh.setMatrixAt(slot, matrix);
          if (colour && mesh.instanceColor) mesh.setColorAt(slot, tools.tint.set(colour));
          slot++;
        }
      }
      mesh.count = slot;
      mesh.visible = slot > 0;
      for (const values of [mesh.instanceMatrix, mesh.instanceColor]) {
        if (!values) continue;
        values.clearUpdateRanges();
        values.addUpdateRange(0, slot * values.itemSize);
        values.needsUpdate = true;
      }
    }
  });
}

/** Repeats a loaded model, one draw call for each of its materials. */
function ModelCopies({ path, items, shadow = false, range, tune }: {
  path: string;
  items: Copies;
  shadow?: boolean;
  /** Metres at which a part disappears, by material name. */
  range: (material: string) => number;
  tune?: (material: THREE.MeshStandardMaterial) => void;
}) {
  const { scene } = useModel(path);
  const parts = useMemo(() => {
    const list: Culled[] = [];
    scene.updateMatrixWorld(true);
    scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const geometry = toFloats(mesh.geometry, ["position", "normal", "uv"]).applyMatrix4(mesh.matrixWorld);
      const material = (mesh.material as THREE.MeshStandardMaterial).clone();
      tune?.(material);
      veiled(material);
      const copies = new THREE.InstancedMesh(geometry, material, Math.min(MOST, items.count));
      copies.frustumCulled = false;
      copies.castShadow = shadow;
      copies.receiveShadow = true;
      if (items.coloured) copies.setColorAt(0, new THREE.Color());
      list.push({ mesh: copies, items, range: range(material.name) });
    });
    return list;
  }, [scene, items, shadow, range, tune]);
  useCulling(parts);
  return parts.map(({ mesh }) => <primitive key={mesh.uuid} object={mesh} />);
}

// ---- Shop signs ----


/** Printed plastic with tubes behind it, switched on at dusk. */
function signMaterial() {
  const map = signAtlas();
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.5, emissiveMap: map, emissive: "#ffffff", emissiveIntensity: 1.7 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vShop;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvShop = fract(sin(dot(floor((position.xz + 2.0) / 9.0), vec2(12.98, 78.23))) * 43758.5);");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vShop;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= switched(vShop * 0.6);");
  };
  return material;
}

/** Shadows fall only near the player, so trees beyond this need not cast any. */
const SHADY = 80;

function Trees({ trees }: { trees: Record<TreeKind, Copies> }) {
  const shapes = useTrees();
  const parts = useMemo(
    () =>
      TREE_KINDS.flatMap((kind) => {
        const items = trees[kind];
        if (!items.count) return [];
        const { full, room } = TREES[kind];
        return (["leaves", "wood"] as const).flatMap((part) =>
          ([["", 0, full, true], ["-low", full, SHADY, true], ["-low", SHADY, part === "leaves" ? 340 : 230, false]] as const).map(([suffix, from, range, shadow]): Culled => {
            const mesh = new THREE.InstancedMesh(letGo(shapes[`${kind}${suffix}-${part}`]!), part === "leaves" ? leafMaterial("boughs") : barkMaterial(kind), Math.min(MOST, items.count));
            mesh.frustumCulled = false;
            mesh.castShadow = shadow;
            mesh.receiveShadow = true;
            // Only leaves take the tint of their tree.
            if (part === "leaves") mesh.setColorAt(0, new THREE.Color());
            return { mesh, items, from, range, room };
          }),
        );
      }),
    [shapes, trees],
  );
  useCulling(parts);
  return parts.map(({ mesh }) => <primitive key={mesh.uuid} object={mesh} />);
}


/** Warm lamps at the foot of each floor shine up a wall after dark. */
function floodlight(material: THREE.Material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying float vHigh;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvHigh = position.y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vHigh;")
      .replace("#include <emissivemap_fragment>", "float climb = mod(vHigh, 5.0);\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.5, 0.13) * switched(0.45) * (0.16 + 1.15 * exp(-climb * 0.62));");
  };
}

/** One named shape from the Malang file, repeated or placed once. */
function useMalang() {
  const { scene } = useModel(MODELS.malang);
  return useMemo(() => {
    scene.updateMatrixWorld(true);
    const find = (name: string) => {
      const parts: { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }[] = [];
      scene.getObjectByName(name)!.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        const material = (mesh.material as THREE.MeshStandardMaterial).clone();
        // The pond is full of leaves, so it mirrors less of the sky than open water.
        if (material.name === "water") material.roughness = 0.85;
        if (material.name.startsWith("roof")) {
          const tiles = clayRoof(`#${material.color.getHexString()}`);
          tiles.side = THREE.DoubleSide;
          parts.push({ geometry: toFloats(mesh.geometry, ["position", "normal"]).applyMatrix4(mesh.matrixWorld), material: tiles });
          return;
        }
        if (material.name === "wall-lit") floodlight(material);
        if (material.name === "bulb") {
          material.emissive.set("#ffc27a");
          onLight((lamps) => (material.emissiveIntensity = lamps * 9));
        }
        parts.push({ geometry: toFloats(mesh.geometry, ["position", "normal"]).applyMatrix4(mesh.matrixWorld), material });
      });
      return parts;
    };
    return { find };
  }, [scene]);
}

function Landmarks() {
  const { find } = useMalang();
  const meshes = useMemo(
    () =>
      Object.entries(LANDMARKS).flatMap(([name, { x, z, facing }]) =>
        find(name).map(({ geometry, material }) => {
          const mesh = new THREE.Mesh(geometry, material);
          mesh.position.set(x, CURB_HEIGHT, z);
          mesh.rotation.y = facing;
          // Drawn at three quarters of its true length.
          if (name === "newStation") mesh.scale.set(1.28, 1.2, 1.5);
          mesh.castShadow = mesh.receiveShadow = true;
          return mesh;
        }),
      ),
    [find],
  );
  return meshes.map((mesh) => <primitive key={mesh.uuid} object={mesh} />);
}

/** Street lamps come on one stretch after another. */
function inTurn(material: THREE.Material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vStand;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvStand = instanceMatrix[3].xz;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vStand;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= litAt(vStand);");
  };
}

function tuneLamp(material: THREE.MeshStandardMaterial) {
  if (material.name.endsWith("glass")) {
    material.transparent = true;
    material.opacity = 0.35;
    material.emissive.set("#ffb766");
    material.emissiveIntensity = 2.4;
    inTurn(material);
  } else if (material.name.endsWith("bulb")) {
    material.emissive.set("#ffc27a");
    material.emissiveIntensity = 14;
    inTurn(material);
  }
}

const propRange = () => 75;

/** The lamplight on the ground, painted by scripts/bake-city.mjs. */
function lampLight(url: string) {
  const map = loadTexture(url, false);
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  return map;
}

/** The workshop's yard: asphalt from its doors down to the road, over the kerb. */
function apronShape() {
  const { x0, x1, z0, kerb, ramp, thick } = APRON;
  const top = CURB_HEIGHT + thick;
  const rows = [[z0, top], [kerb, top], [kerb + ramp, 0.004]] as const;
  const at = rows.flatMap(([z, y]) => [x0, x1].flatMap((x) => { const p = fromSite(x, z); return [p.x, y, p.z]; }));
  // Its sides, where the ramp stands above the road.
  const foot = [x0, x1].flatMap((x) => { const [p, q] = [fromSite(x, kerb), fromSite(x, kerb - 0.6)]; return [p.x, 0, p.z, q.x, top, q.z, q.x, 0, q.z]; });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute([...at, ...foot], 3));
  shape.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5, 6, 4, 2, 9, 3, 5, 7, 8, 6, 7, 6, 2, 10, 9, 11, 10, 3, 9]);
  shape.computeVertexNormals();
  return shape;
}

export function City() {
  const gl = useThree((state) => state.gl);
  const facades = useModel(MODELS.facades);
  const files = use(cityFiles());
  const { street } = files;
  const placed = useMemo(() => {
    live.posts = street.posts;
    live.seats = planSeats(street.spots, street.things);
    day.lampMap.value = lampLight(`${files.folder}lamps.webp`);
    return {
      trees: Object.fromEntries(TREE_KINDS.map((kind) => [kind, sortCopies(street.trees[kind].map(unpackCopy))])) as Record<TreeKind, Copies>,
      lamps: sortCopies(street.lamps.map(unpackCopy)),
    };
  }, [files, street]);
  const surfaces = useMemo(createSurfaces, []);
  const apron = useMemo(apronShape, []);
  const ground = useMemo(() => Object.fromEntries(files.ground.map((part) => [part.layer, shapeOf(part)])), [files]);

  const { close, stream, look, spare } = useMemo(() => {
    const curb = new THREE.MeshStandardMaterial({ map: curbTexture(), vertexColors: true, roughness: 0.95 });
    const cloth = surface("plaster", {
      metres: 0.9,
      finish: "diffuseColor.rgb *= 0.9 + broad * 1.4;",
      settings: { vertexColors: true, side: THREE.DoubleSide },
    });
    const iron = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4 });
    const rough = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    const thin = veiled(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    const neon = neonMaterial();
    const wall = surfaces.plasterTinted;
    const kit = readKit(facades.scene);
    const close = createCloseFacades(kit, surfaces, CLOSE_RANGE, !isLowPower);
    const look = distantMaterial();
    const materials = {
      walls: wall, trim: wall, detail: wall, banks: wall, gardenWalls: wall,
      roofs: surfaces.tiles, parkRoofs: surfaces.tiles, distant: look.material,
      walk: surfaces.slabs, promenade: surfaces.promenade, avenue: surfaces.avenue, curb, plainCurb: new THREE.MeshStandardMaterial({ color: "#8f887c", roughness: 0.95 }),
      roadPaint: surfaces.paint, gardenPaint: surfaces.paint, parkLines: surfaces.paint, paths: surfaces.paving, parkGround: surfaces.paving,
      rails: rough, soil: rough, beds: rough, poles: thin, steel: thin, gardenBars: iron, cloth, parkBuilt: cloth,
      water: rippled(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16 })), signs: signMaterial(), tubes: neon, bulbs: neon, wires: new THREE.LineBasicMaterial({ color: "#14120f" }),
    };
    // One unseen speck of everything, so shaders for things further on are ready before they turn up.
    const spare = new THREE.Group();
    const speck = new THREE.PlaneGeometry(0.001, 0.001);
    const white = new Uint8Array(16).fill(255);
    speck.setAttribute("color", new THREE.BufferAttribute(white, 4, true));
    speck.setAttribute("lit", new THREE.BufferAttribute(white, 4, true));
    speck.setAttribute("laidAt", new THREE.BufferAttribute(new Float32Array(8), 2));
    for (const [name, material] of Object.entries(materials)) {
      const mesh = name === "wires" ? new THREE.LineSegments(speck, material) : new THREE.Mesh(speck, material);
      mesh.receiveShadow = name !== "tubes" && name !== "bulbs" && name !== "wires";
      mesh.visible = false;
      spare.add(mesh);
    }
    return { close, look: { ...look, kit }, spare, stream: createStream(files, materials, close) };
  }, [facades, files, surfaces]);

  const photographed = useRef<unknown>(null);
  useFrame(({ camera }, delta) => {
    sway.value += Math.min(delta, 0.1) * (0.95 + air.wind * 2.2);
    gust.value = 0.55 + air.wind * 2.6;
    screen.dots = dotsPerMetre(camera, gl.domElement.height);
    stream.update(camera);
    close.update(camera);
    if (photographed.current !== look) {
      photographed.current = look;
      look.show(photographKit(gl, look.kit));
    }
  });

  return (
    <group>
      <mesh geometry={ground.road} material={surfaces.asphalt} receiveShadow />
      <mesh geometry={apron} material={surfaces.asphalt} receiveShadow />
      <mesh geometry={ground.land} material={surfaces.ground} receiveShadow />
      <primitive object={stream.group} />
      <primitive object={spare} />
      <primitive object={close.group} />
      <Furniture things={street.things} />
      <KayutanganBoards things={street.things} />
      <Furniture things={street.gardens} />
      <Fountains />
      <Landmarks />
      <Houses path={MODELS.places} surfaces={surfaces} />
      <Pictures spots={rowArt} sheet="/textures/row-art.webp" />
      <Kampung surfaces={surfaces} />
      <Trees trees={placed.trees} />
      <ModelCopies path={MODELS.lamp} items={placed.lamps} tune={tuneLamp} range={propRange} />
    </group>
  );
}
