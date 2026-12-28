// The player's house: rooms, furniture and the light in them.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { preloadModel, useModel } from "./model.ts";
import { coverings, paintings } from "./furnishings.ts";
import { HOME } from "./home.ts";
import { CURB_HEIGHT } from "./layout.ts";
import { onLight } from "./light.ts";
import { createRooms, type Room, WARM, WHITE } from "./rooms.ts";
import { rippled } from "./water.ts";

const MODEL = "/models/home.glb";
preloadModel(MODEL);

const place = { value: new THREE.Vector4(HOME.x, HOME.z, Math.cos(HOME.facing), Math.sin(HOME.facing)) };
const lamp = { value: 0.6 };
/** Lamps and openings as they stand in the model, by scripts/blender/home.py. The upper floor begins at 3.2 metres. */
const ROOMS: Room[] = [
  // Outside: under the balcony and round the pool, then the porch and the drive.
  {
    where: "p.z < -6.0",
    lamps: [[-7, 2.7, -7.4, 0.55], [1.3, 2.7, -7.4, 0.55], [8.9, 2.0, -13.4, 0.6], [11.4, 2.4, -7.6, 0.4], [-9.4, 4.9, -6.6, 0.3], [1.5, 4.9, -6.6, 0.3]],
    colour: WARM, bounce: 0.05, openings: [],
    sky: "(p.y < 3.05 && p.z > -8.4 && p.x < 5.0 && p.x > -12.0 ? 0.55 : p.y < 2.65 && p.x > 5.6 && p.x < 12.2 && p.z < -10.6 && p.z > -16.4 ? 0.5 : 1.0)",
  },
  {
    where: "p.z > (p.x < 5.0 ? 5.5 : 7.5)",
    lamps: [[2.1, 2.6, 6.7, 0.6], [-2.6, 0.5, 6.3, 0.35], [-0.4, 0.5, 6.3, 0.35], [8.5, 2.5, 8.7, 0.6], [4, 1.9, 17.5, 0.35]],
    colour: WARM, bounce: 0.03, openings: [],
    sky: "(p.y < 2.85 && p.x > 0.62 && p.x < 5.0 && p.z < 8.1 ? 0.6 : 1.0)",
  },
  { where: "p.y > 3.2 && p.x < -2.0 && p.z < 0.8", lamps: [[-9.2, 5.9, -3.6, 0.45], [-4.6, 5.9, -3.6, 0.45], [-8.5, 4.3, -0.5, 0.2], [-5.9, 4.3, -0.5, 0.2]], colour: WARM, bounce: 0.4, openings: [[-7.1, 4.7, -6, 14]] },
  { where: "p.y > 3.2 && p.x < -2.0", lamps: [[-9.5, 5.9, 3, 0.5], [-5, 5.9, 3, 0.6]], colour: WARM, bounce: 0.45, openings: [[-9.3, 5.2, 5.5, 2.6]] },
  { where: "p.y > 3.2 && p.x < 5.0", lamps: [[0.8, 5.9, -3.5, 0.5], [0.8, 5.9, 0, 0.5], [0.8, 5.9, 3.4, 0.5]], colour: WARM, bounce: 0.4, openings: [[0.8, 4.7, 5.5, 8], [1.5, 4.7, -6, 11]] },
  { where: "p.y > 3.2 && p.z < -2.0", lamps: [[7, 5.9, -3.8, 0.5], [10, 5.9, -3.8, 0.5]], colour: WARM, bounce: 0.4, openings: [[8.5, 4.9, -6, 8]] },
  { where: "p.y > 3.2", lamps: [[7, 5.9, 2.5, 0.45], [10, 5.9, 2.5, 0.45], [8.5, 5.9, 5.6, 0.45]], colour: WARM, bounce: 0.4, openings: [[8.5, 4.7, 7.5, 12], [12, 5, 2.3, 2.5]] },
  { where: "p.x > 5.0 && p.z > 0.5", lamps: [[6.4, 2.9, 4, 0.5], [8.5, 2.9, 4, 0.5], [10.6, 2.9, 4, 0.5]], colour: WHITE, bounce: 0.36, openings: [[8.5, 1.3, 7.5, 15]] },
  { where: "p.x > 5.0", lamps: [[7.7, 1.95, -2.7, 0.35], [9.1, 1.95, -2.7, 0.35], [10.6, 2.9, -4, 0.5], [6.6, 2.9, -4, 0.5]], colour: WARM, bounce: 0.42, openings: [[8.5, 1.7, -6, 5.6], [12, 1.7, -3.2, 2.6]] },
  {
    lamps: [[-9.5, 2.9, -2.6, 0.42], [-5, 2.9, -2.6, 0.42], [-9.5, 2.9, 2.4, 0.42], [-5, 2.9, 2.4, 0.42], [1.2, 1.75, -3.4, 0.55], [1, 2.9, 2.2, 0.55]],
    colour: WARM, bounce: 0.4,
    openings: [[-7, 1.5, -6, 22], [1.4, 1.5, -6, 15], [-7.7, 1.4, 5.5, 16], [1.7, 1.4, 5.5, 4]],
  },
];
const inRoom = createRooms(
  place,
  lamp,
  "p.x < -12.0 || p.x > 12.0 || p.z > 17.4 || p.z < -17.0 || (p.y > 6.3 && p.z > -6.0) ? 1.0 : -1.0",
  ROOMS,
);

/** x, y, z, width, height, turn, picture, and whether it glows. */
const HUNG = [
  [-7.2, 5.22, 0.655, 1.62, 0.82, Math.PI, "volcano", false],
  [-1.855, 5.12, -4.6, 1.12, 1.12, Math.PI / 2, "dusk", false],
  [5.145, 5.07, 3.4, 1.32, 0.82, Math.PI / 2, "volcano", false],
  [-11.75, 1.46, 1.2, 1.66, 0.92, Math.PI / 2, "screen", true],
  [8.0 + Math.sin(0.18) * 0.023, 4.53, -5.6 + Math.cos(0.18) * 0.023, 0.82, 0.345, 0.18, "song", true],
  [8.95 - Math.sin(0.18) * 0.023, 4.53, -5.6 + Math.cos(0.18) * 0.023, 0.82, 0.345, -0.18, "song", true],
] as const;

export function Home() {
  const { scene } = useModel(MODEL);
  const group = useRef<THREE.Group>(null);

  const things = useMemo(() => {
    const covers = coverings(place);
    const made = new Map<string, THREE.MeshStandardMaterial>();
    const materialOf = (from: THREE.MeshStandardMaterial) => {
      const known = made.get(from.name);
      if (known) return known;
      const material = covers[from.name] ?? new THREE.MeshStandardMaterial({ color: from.color, roughness: from.roughness, metalness: from.metalness });
      if (from.name === "pane") Object.assign(material, { transparent: true, opacity: 0.14, depthWrite: false, roughness: 0.03 });
      // The water keeps its depth, so the last step of the picture can find what it mirrors.
      if (from.name === "swim") rippled(Object.assign(material, { transparent: true, opacity: 0.42, roughness: 0.05 }), 0.035).color.set("#2f9fae");
      if (from.name === "leafy") material.side = THREE.DoubleSide;
      if (from.name === "bulb") {
        material.emissive.set("#ffd9a0");
        onLight((lamps) => (material.emissiveIntensity = 0.8 + lamps * 3));
      }
      made.set(from.name, inRoom(material));
      return material;
    };
    const root = new THREE.Group();
    const inside = new THREE.Group();
    for (const node of scene.children) {
      const copy = node.clone(true);
      copy.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.material = materialOf(mesh.material as THREE.MeshStandardMaterial);
        mesh.castShadow = !(mesh.material as THREE.Material).transparent;
        mesh.receiveShadow = true;
      });
      (node.name === "inside" ? inside : root).add(copy);
    }
    const art = paintings();
    for (const [x, y, z, w, h, turn, name, glows] of HUNG) {
      const map = art[name];
      const material = glows
        ? new THREE.MeshStandardMaterial({ color: "#000000", roughness: 0.25, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.9 })
        : inRoom(new THREE.MeshStandardMaterial({ map, roughness: 0.7 }));
      const picture = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
      picture.position.set(x, y, z);
      picture.rotation.y = turn;
      picture.receiveShadow = !glows;
      inside.add(picture);
    }
    root.add(inside);
    return { root, inside };
  }, [scene]);

  useEffect(() => onLight((lamps) => void (lamp.value = 0.3 + lamps * 0.5)), []);

  useFrame(({ camera }) => {
    const at = group.current;
    if (!at) return;
    const away = Math.hypot(camera.position.x - HOME.x, camera.position.z - HOME.z);
    at.visible = away < 320;
    // Furniture is too small to make out from the far end of the street.
    things.inside.visible = away < 60;
  });

  return (
    <group ref={group} position={[HOME.x, CURB_HEIGHT, HOME.z]} rotation-y={HOME.facing}>
      <primitive object={things.root} />
    </group>
  );
}
