// What stands on the shelves of the shop at the petrol station, the doors of its cold cabinets,
// and who minds the till. Everything here is seen from the middle of the station.
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { GOOD_IDS, type GoodId, LABELS, paintLabels } from "./goods.ts";
import { hands, SLOTS } from "./hands.ts";
import { quality } from "./pace.ts";
import { createFigureMaterial, useCast } from "./people.ts";
import { fuse } from "./shapes.ts";
import { inStation } from "./Stations.tsx";
import { DOORS, nearestStation, STATIONS, toStation } from "./stations.ts";
import { liveTexture } from "./textures.ts";
import { live } from "./world.ts";

export const GOODS_MODEL = "/models/goods.glb";
let atlas: THREE.Texture | undefined;
/** The packs' pictures, painted once. */
function labels() {
  if (atlas) return atlas;
  const face = liveTexture(LABELS, LABELS);
  face.redraw(paintLabels);
  face.texture.flipY = false;
  face.texture.anisotropy = 8;
  return (atlas = face.texture);
}
/** Paper, film and tin share one material: how each shines travels in the fourth channel of the colour. */
export function goodsMaterial(settings: THREE.MeshStandardMaterialParameters = {}) {
  const material = new THREE.MeshStandardMaterial({ map: labels(), vertexColors: true, envMapIntensity: 1.1, ...settings });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <color_fragment>", "diffuseColor.rgb *= vColor.rgb;")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = vColor.a - 2.0 * step(1.5, vColor.a);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = 0.75 * step(1.5, vColor.a);");
  };
  material.customProgramCacheKey = () => "goods";
  return material;
}
const shine = (name: string) => (name === "goods-metal" ? 2.3 : name === "goods-gloss" ? 0.14 : 0.34);
export type Part = { shell: boolean; shape: THREE.BufferGeometry };
/** Every piece by name. What shines is apart from the rest, for bottles one can look into. */
export function useGoods(): Record<string, Part[]> {
  const { scene } = useGLTF(GOODS_MODEL, false, true);
  return useMemo(() => Object.fromEntries(scene.children.map((node) => [node.name, fuse(node, (name) => name === "goods-gloss", shine, true).map(([shell, shape]) => ({ shell, shape }))])), [scene]);
}
const whole = (scene: THREE.Object3D, name: string) => fuse(scene.children.find((node) => node.name === name)!, () => 0, shine, true)[0]![1];

type Doors = readonly (readonly [string, THREE.BufferGeometry, THREE.Material])[];
const nothing = new THREE.Matrix4().makeScale(0, 0, 0);

export function Mart({ doors }: { doors: Doors }) {
  const { scene } = useGLTF(GOODS_MODEL, false, true);
  const staff = useCast().barista!;
  const inRoom = inStation.petrol;
  const root = useRef<THREE.Group>(null);
  const cashier = useRef<THREE.Mesh>(null);

  const shelves = useMemo(() => {
    const material = inRoom(goodsMaterial());
    return GOOD_IDS.map((id) => {
      const own = SLOTS.map((slot, index) => ({ ...slot, index })).filter(({ good }) => good === id);
      // Those in front first: the ones behind them are left out where the picture must be simple.
      const rows = own.flatMap((slot) => Array.from({ length: slot.behind + 1 }, (_, back) => ({ ...slot, back }))).sort((a, b) => a.back - b.back);
      const shape = whole(scene, `${id}-shelf`);
      shape.computeBoundingBox();
      const { max, min } = shape.boundingBox!;
      const mesh = new THREE.InstancedMesh(shape, material, rows.length);
      const [turn, size] = [new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)];
      const deep = max.z - min.z + 0.012;
      const at = rows.map(({ x, y, z, turn: way, outX, outZ, back }) => new THREE.Matrix4().compose(new THREE.Vector3(x - outX * back * deep, y, z - outZ * back * deep), turn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, way), size));
      at.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      return { mesh, rows, at, front: own.length };
    });
  }, [scene]);
  useEffect(() => () => shelves.forEach(({ mesh }) => mesh.dispose()), [shelves]);

  const cold = useMemo(
    () =>
      doors.map(([matter, shape, material]) => {
        const mesh = new THREE.InstancedMesh(shape, material, DOORS.length);
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        if (matter === "glass") mesh.renderOrder = 2;
        return mesh;
      }),
    [doors],
  );
  /** The one the player looks at, a little lit. */
  const pick = useMemo(() => {
    const material = inRoom(goodsMaterial({ emissive: "#fff2d8", emissiveIntensity: 0.16 }));
    const shapes = Object.fromEntries(GOOD_IDS.map((id) => [id, whole(scene, id)])) as Record<GoodId, THREE.BufferGeometry>;
    const mesh = new THREE.Mesh(shapes.water, material);
    mesh.visible = false;
    return { mesh, shapes };
  }, [scene]);
  const face = useMemo(() => inRoom(createFigureMaterial(staff)), [staff]);

  const seen = useRef({ gone: -1, station: -1, look: -1, open: DOORS.map(() => 0), moved: true });
  useFrame(({ clock, camera }, dt) => {
    const s = seen.current;
    const station = nearestStation(camera.position, "petrol");
    const which = STATIONS.indexOf(station);
    const eye = toStation(station, camera.position);
    const away = Math.hypot(eye.x + 2.9, eye.z + 7.5);
    root.current!.visible = away < 34;
    if (!root.current!.visible) return;

    const gone = hands.gone[which]!;
    const { look } = hands;
    if (gone.size !== s.gone || which !== s.station || look !== s.look) {
      for (const { mesh, rows, at } of shelves) {
        rows.forEach(({ index, back }, i) => mesh.setMatrixAt(i, !back && (gone.has(index) || index === look) ? nothing : at[i]!));
        mesh.instanceMatrix.needsUpdate = true;
      }
      pick.mesh.visible = look >= 0;
      if (look >= 0) {
        const { good, x, y, z, turn, outX, outZ } = SLOTS[look]!;
        pick.mesh.geometry = pick.shapes[good];
        pick.mesh.position.set(x + outX * 0.02, y + 0.002, z + outZ * 0.02);
        pick.mesh.rotation.y = turn;
      }
      Object.assign(s, { gone: gone.size, station: which, look });
    }
    const deep = quality.reach > 0.7 && away < 14;
    for (const { mesh, rows, front } of shelves) mesh.count = deep ? rows.length : front;

    // Doors of the cabinets fall shut by themselves.
    const wanted = hands.act?.name === "shelf" ? hands.door : -1;
    s.open = s.open.map((at, i) => {
      const to = i === wanted ? 1 : 0;
      if (Math.abs(to - at) < 0.001) return to;
      s.moved = true;
      return at + (to - at) * (1 - Math.exp(-dt * (to ? 7 : 3.5)));
    });
    if (s.moved) {
      s.moved = false;
      const matrix = new THREE.Matrix4();
      DOORS.forEach(([x, z], i) => cold.forEach((mesh) => mesh.setMatrixAt(i, matrix.makeRotationY(-1.45 * s.open[i]!).setPosition(x, 0, z))));
      for (const mesh of cold) mesh.instanceMatrix.needsUpdate = true;
    }

    const person = cashier.current!;
    const t = clock.elapsedTime;
    const me = toStation(station, live.walker);
    // Looks at whoever comes in.
    const to = Math.abs(me.x + 2.9) < 6.5 && me.z < -4.5 && me.z > -10.8 ? Math.atan2(person.position.x - me.x, person.position.z - me.z) : 0;
    const off = Math.atan2(Math.sin(to - person.rotation.y), Math.cos(to - person.rotation.y));
    person.rotation.y += Math.max(-1, Math.min(1, off)) * dt * 2;
    person.position.y = 0.18 + Math.sin(t * 1.6) * 0.003;
    // Bends over the counter to scan what is held out, and nods.
    const scans = hands.act?.name === "till" && STATIONS.indexOf(station) === (hands.held?.station ?? -1) ? 0.16 : 0;
    person.rotation.x += (scans - person.rotation.x) * (1 - Math.exp(-dt * 8));
  });

  return (
    <group ref={root}>
      {[...shelves.map(({ mesh }) => mesh), ...cold, pick.mesh].map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      <mesh ref={cashier} rotation-order="YXZ" geometry={staff.near} material={face} position={[1.35, 0.18, -5.5]} receiveShadow />
    </group>
  );
}
