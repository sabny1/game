// What the online part adds to the streets: the board of the property office, a plate at the
// gate of every house in the list, and the line of a street race.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Path } from "../game/layout.ts";
import { onLight } from "../game/light.ts";
import { SIGN_FONT } from "../game/textures.ts";
import { groundAt } from "../game/walk.ts";
import { live, whereabouts } from "../game/world.ts";
import { limitAt } from "../missions/track.ts";
import { CHEAPEST, type Home, HOMES } from "./homes.ts";
import { nameOf } from "./names.ts";
import { type Base, BASES } from "../game/bases.ts";
import { usePerks } from "../game/perks.ts";
import { OFFICE } from "./open.ts";
import { usePurse } from "./purse.ts";
import { race, trackNow, useRace } from "./race.ts";
import { coins, coinText } from "./rewards.ts";

/** Painted by hand once; a little light of its own at night, so that it can still be read. */
function useBoard(wide: number, high: number, draw: (ctx: CanvasRenderingContext2D) => void, key: string) {
  const parts = useMemo(() => {
    const canvas = Object.assign(document.createElement("canvas"), { width: wide, height: high });
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    return { canvas, map, material: new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: "#ffffff", emissiveIntensity: 0, roughness: 0.55 }) };
  }, [wide, high]);
  useEffect(() => {
    draw(parts.canvas.getContext("2d")!);
    parts.map.needsUpdate = true;
  }, [parts, key]);
  useEffect(() => () => {
    parts.map.dispose();
    parts.material.dispose();
  }, [parts]);
  useFrame(() => void (parts.material.emissiveIntensity = glow.value));
  return parts.material;
}
const glow = { value: 0 };
onLight((on) => (glow.value = on * 0.55));

function Board() {
  const paint = useBoard(1024, 176, (ctx) => {
    ctx.fillStyle = "#0b4a3f";
    ctx.fillRect(0, 0, 1024, 176);
    ctx.strokeStyle = "#e9dcb9";
    ctx.lineWidth = 7;
    ctx.strokeRect(11, 11, 1002, 154);
    ctx.fillStyle = "#f6eed6";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 82px ${SIGN_FONT}`;
    ctx.fillText("PROPERTY OFFICE", 512, 74);
    ctx.font = `600 36px ${SIGN_FONT}`;
    ctx.fillText(`Houses for sale, from ${CHEAPEST} OJIR`, 512, 136);
  }, "");
  const { x, y, z, heading } = OFFICE.board;
  return (
    <group position={[x, y, z]} rotation-y={heading}>
      <mesh castShadow>
        <boxGeometry args={[4.5, 0.78, 0.07]} />
        <meshStandardMaterial color="#22302c" roughness={0.7} />
      </mesh>
      <mesh position-z={0.037} material={paint}>
        <planeGeometry args={[4.44, 0.76]} />
      </mesh>
    </group>
  );
}

/** Where a motorbike can be borrowed. */
function BaseSign({ base }: { base: Base }) {
  const paint = useBoard(512, 384, (ctx) => {
    ctx.fillStyle = "#14693f";
    ctx.fillRect(0, 0, 512, 384);
    ctx.strokeStyle = "#f6eed6";
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, 484, 356);
    ctx.fillStyle = "#f6eed6";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 74px ${SIGN_FONT}`;
    ctx.fillText("PANGKALAN", 256, 92, 460);
    ctx.font = `700 46px ${SIGN_FONT}`;
    ctx.fillText("Motorbike to borrow", 256, 196, 450);
    ctx.fillText("Free, bring it back", 256, 254, 450);
    ctx.font = `600 36px ${SIGN_FONT}`;
    ctx.fillStyle = "#cfe3cf";
    ctx.fillText(base.name, 256, 326, 450);
  }, base.name);
  const { x, z, heading } = base.sign;
  const floor = useMemo(() => groundAt({ x, z, storey: 0 }), [x, z]);
  return (
    <group position={[x, floor, z]} rotation-y={heading}>
      <mesh position-y={1.1} castShadow>
        <cylinderGeometry args={[0.03, 0.03, 2.2, 10]} />
        <meshStandardMaterial color="#2c3331" roughness={0.5} metalness={0.6} />
      </mesh>
      <mesh position={[0, 1.86, 0.035]} castShadow>
        <boxGeometry args={[0.92, 0.7, 0.03]} />
        <meshStandardMaterial color="#1b2a22" roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.86, 0.052]} material={paint}>
        <planeGeometry args={[0.9, 0.675]} />
      </mesh>
      <mesh position={[0, 1.86, 0.018]} rotation-y={Math.PI} material={paint}>
        <planeGeometry args={[0.9, 0.675]} />
      </mesh>
    </group>
  );
}

function Plate({ home, owner, price }: { home: Home; owner: string | null; price: string }) {
  const paint = useBoard(384, 192, (ctx) => {
    ctx.fillStyle = owner ? "#1d2f2b" : "#f3ead2";
    ctx.fillRect(0, 0, 384, 192);
    ctx.strokeStyle = owner ? "#d9bd7a" : "#a8322a";
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 368, 176);
    ctx.fillStyle = owner ? "#f6eed6" : "#a8322a";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 ${owner ? 46 : 62}px ${SIGN_FONT}`;
    ctx.fillText(owner ?? "FOR SALE", 192, 74, 340);
    ctx.fillStyle = owner ? "#d9c79b" : "#3a2c22";
    ctx.font = `650 34px ${SIGN_FONT}`;
    ctx.fillText(owner ? home.title : `${price} OJIR`, 192, 138, 340);
  }, `${owner}|${price}`);
  const { x, z, facing } = home.plate;
  const floor = useMemo(() => groundAt({ x, z, storey: 0 }), [x, z]);
  return (
    <group position={[x, floor + 1.32, z]} rotation-y={facing}>
      <mesh castShadow>
        <boxGeometry args={[0.8, 0.42, 0.03]} />
        <meshStandardMaterial color="#2a2522" roughness={0.8} />
      </mesh>
      <mesh position-z={0.017} material={paint}>
        <planeGeometry args={[0.77, 0.385]} />
      </mesh>
    </group>
  );
}
const [PLATES_TO, MOST_PLATES] = [75, 8];
function Plates() {
  const deeds = usePurse((s) => s.deeds);
  const prices = usePurse((s) => s.prices);
  const [near, setNear] = useState<readonly Home[]>([]);
  const since = useRef(1);
  useFrame((_, delta) => {
    if ((since.current += delta) < 0.7) return;
    since.current = 0;
    const me = whereabouts();
    const far = (h: Home) => Math.hypot(h.plate.x - me.x, h.plate.z - me.z);
    const next = HOMES.filter((h) => far(h) < PLATES_TO).sort((a, b) => far(a) - far(b)).slice(0, MOST_PLATES).sort((a, b) => a.id - b.id);
    if (next.length !== near.length || next.some((h, i) => h !== near[i])) setNear(next);
  });
  return <>{near.map((home) => <Plate key={home.id} home={home} owner={deeds.has(home.id) ? nameOf(deeds.get(home.id)!.name) : null} price={coinText(prices?.get(home.id) ?? coins(home.price))} />)}</>;
}

const ARROWS = 7;
const [AMBER, RED] = [new THREE.Color("#ffb627"), new THREE.Color("#ff4a30")];
/** Arrows on the road ahead: red where one has to brake. */
function RaceLine() {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const [shape, at] = useMemo(() => {
    const s = new THREE.Shape([[-1.4, -1.8], [0, 0.4], [1.4, -1.8], [1.4, -0.2], [0, 2.1], [-1.4, -0.2]].map(([x, y]) => new THREE.Vector2(x, y)));
    return [new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), new THREE.Object3D()] as const;
  }, []);
  useEffect(() => () => shape.dispose(), [shape]);
  useFrame(() => {
    const [own, now] = [mesh.current, race.now];
    if (!own || !now) return;
    const track = trackNow();
    const first = Math.ceil((now.me + 9) / 16);
    for (let i = 0; i < ARROWS; i++) {
      const d = (first + i) * 16;
      const p = track.path.at(Math.min(track.length, d));
      at.position.set(p.x, 0.75, p.z);
      at.rotation.set(0.24, p.heading, 0, "YXZ");
      at.scale.setScalar(d > track.length ? 0 : 1);
      at.updateMatrix();
      own.setMatrixAt(i, at.matrix);
      const room = Math.max(0, d - now.me - 8);
      own.setColorAt(i, live.car.speed ** 2 - 14 * room > (limitAt(track, d) * 1.15) ** 2 ? RED : AMBER);
    }
    own.instanceMatrix.needsUpdate = true;
    if (own.instanceColor) own.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={mesh} args={[shape, undefined, ARROWS]} frustumCulled={false} renderOrder={1}>
      <meshBasicMaterial transparent opacity={0.85} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
    </instancedMesh>
  );
}
/** Two rows of chequers across the street. */
export function Chequers({ path, d }: { path: Path; d: number }) {
  const at = useMemo(() => path.at(d), [path, d]);
  return (
    <group position={[at.x, 0.09, at.z]} rotation-y={at.heading}>
      {Array.from({ length: 24 }, (_, i) => (
        <mesh key={i} position={[(i % 12) * 0.85 - 4.7, 0, i < 12 ? -2.9 : -3.75]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[0.85, 0.85]} />
          <meshBasicMaterial color={(i + (i < 12 ? 0 : 1)) % 2 ? "#17191b" : "#d9d5c9"} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
      ))}
    </group>
  );
}

export function Signs() {
  const racing = useRace((s) => s.sign !== null);
  const driver = usePerks((s) => s.driver);
  return (
    <>
      <Board />
      <Plates />
      {driver && BASES.map((base) => <BaseSign key={base.name} base={base} />)}
      {racing && (
        <>
          <RaceLine />
          {race.now?.course === "day" && [0, trackNow().length - 1].map((d) => <Chequers key={d} path={trackNow().path} d={d} />)}
        </>
      )}
    </>
  );
}
