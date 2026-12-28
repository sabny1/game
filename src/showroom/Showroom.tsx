// The showroom on Jalan Brawijaya: a glass hall with every vehicle from fleet.ts. The hall is built
// here from plain shapes, the vehicles are those of the town, and nothing is fetched for it alone.
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ACTOR_MODELS, createActorMaterial, painted as repainted, useActorShapes, withLight } from "../game/actors.ts";
import { leafMaterial, useBushes } from "../game/foliage.ts";
import { wood } from "../game/Kedai.tsx";
import { CURB_HEIGHT } from "../game/layout.ts";
import { onLight } from "../game/light.ts";
import { lightness, screen, VEHICLE_ERRORS } from "../game/lod.ts";
import { surface } from "../game/materials.ts";
import { createRooms, painted, WHITE } from "../game/rooms.ts";
import { liveTexture, SIGN_FONT } from "../game/textures.ts";
import { isBike } from "../game/vehicles.ts";
import { prepare } from "../game/warm.ts";
import { live, useWorld } from "../game/world.ts";
import { DESK, fromShowroom, HALL, POTS, SHOWROOM, SHOWROOM_NAME, showroomObstacles } from "./place.ts";
import { closeSale, figuresOf, SHOWN, type Shown, useSale } from "./sale.ts";

/** From here on the hall is drawn, and drawn with everything in it. */
const REACH = { hall: 260, things: 70 };
const { side: W, back: B, ceiling: C, top: T, glass: G, door: D, lintel: L } = HALL;

// ---- Light ----

const frame = { value: new THREE.Vector4(SHOWROOM.x, SHOWROOM.z, Math.cos(SHOWROOM.facing), Math.sin(SHOWROOM.facing)) };
const lamp = { value: 0.6 };
onLight((lamps) => void (lamp.value = 0.62 + lamps * 0.36));
/** Two bars of light hang in each of these lines. They count as one lamp between them: every lamp costs time in every pixel. */
const BARS = [-9, -3, 3, 9];
const inHall = createRooms(frame, lamp, `abs(p.x) > ${(W + 0.02).toFixed(2)} || p.z < ${B.toFixed(1)} || p.y > ${T.toFixed(2)} || p.z > 5.0 ? 1.0 : -1.0`, [
  { where: "p.z > -0.02", lamps: [[-6, 3.4, 0.6, 0.32], [6, 3.4, 0.6, 0.32], [0, 3.4, 0.6, 0.4]], colour: WHITE, bounce: 0.03, openings: [], sky: `(p.z < 1.0 && p.y < ${G.toFixed(1)} ? 0.78 : 1.0)` },
  { lamps: BARS.map((x) => [x, C - 0.2, -6.4, 4.6] as const), colour: WHITE, bounce: 0.9, openings: [[-6, 2.1, -0.1, 34], [6, 2.1, -0.1, 34]] },
]);

// ---- The hall ----

type Slab = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
const solid = (slabs: readonly Slab[]) =>
  mergeGeometries(slabs.map(([x0, y0, z0, x1, y1, z1]) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)))!;
const many = <A,>(list: readonly A[], make: (one: A, i: number) => Slab): Slab[] => list.map(make);
const range = (count: number) => Array.from({ length: count }, (_, i) => i);

/** Uprights of the glass front, from the door outwards. */
const UPRIGHTS = [-1, 1].flatMap((way) => range(6).map((i) => way * (D + ((W - D) * i) / 5)));
const PANES: Slab[] = [
  ...[-1, 1].flatMap((way) => range(5).map((i): Slab => {
    const [a, b] = [D + ((W - D) * i) / 5, D + ((W - D) * (i + 1)) / 5].map((x) => x * way).sort((p, q) => p - q) as [number, number];
    return [a + 0.03, 0.1, -0.012, b - 0.03, G, 0.012];
  })),
  [-D + 0.03, L + 0.1, -0.012, D - 0.03, G, 0.012],
];

const SOLIDS = {
  floor: [[-W, -0.1, B, W, 0.022, 0]],
  // A darker field under the cars, with a line of light before it.
  field: [[-W + 0.5, 0.02, B + 0.3, W - 0.5, 0.028, -8.05]],
  paving: [[-13, -0.1, 0, 13, 0.02, 4]],
  outer: [[-W - 0.25, 0, B - 0.25, -W, T, 0.12], [W, 0, B - 0.25, W + 0.25, T, 0.12], [-W, 0, B - 0.25, W, T, B]],
  inner: [[-W, 0, B, -W + 0.03, C, -0.06], [W - 0.03, 0, B, W, C, -0.06], [-W, 0, B, W, C, B + 0.03]],
  ceiling: [[-W, C, B, W, C + 0.05, 0]],
  dark: [
    // The roof reaches over the pavement, and its edge carries the name.
    [-W - 0.4, T, B - 0.35, W + 0.4, T + 0.14, 1.3],
    [-W - 0.25, G, 0.04, W + 0.25, T, 0.26],
    [-W - 0.4, T - 0.16, 0.26, W + 0.4, T, 1.3],
    ...many(UPRIGHTS, (x) => [x - 0.035, 0, -0.07, x + 0.035, G, 0.07]),
    [-W, 0, -0.06, -D, 0.1, 0.06], [D, 0, -0.06, W, 0.1, 0.06],
    [-D, L, -0.07, D, L + 0.1, 0.07],
    // Beams under the ceiling, and the rails that the lamps hang from.
    ...many([-6, 0, 6], (x) => [x - 0.09, C - 0.3, B, x + 0.09, C, -0.1]),
    ...many(BARS.flatMap((x) => [[x, -3.4], [x, -10]] as const), ([x, z]) => [x - 0.07, C - 0.22, z - 1.9, x + 0.07, C - 0.16, z + 1.9]),
    // A skirting board all round.
    [-W + 0.03, 0.02, B + 0.03, -W + 0.05, 0.16, -0.06], [W - 0.05, 0.02, B + 0.03, W - 0.03, 0.16, -0.06],
    // The screen on the desk, and a chair behind it.
    [10.62, DESK.high, -3.35, 10.66, DESK.high + 0.36, -2.85], [10.58, DESK.high - 0.01, -3.2, 10.74, DESK.high + 0.01, -3],
    [11.25, 0.44, -3.35, 11.7, 0.52, -2.88], [11.66, 0.52, -3.35, 11.72, 1.02, -2.88], [11.45, 0.03, -3.14, 11.5, 0.44, -3.09],
    ...many(POTS, ([x, z]) => [x - 0.22, 0.02, z - 0.22, x + 0.22, 0.46, z + 0.22]),
  ],
  timber: [
    ...many(range(86), (i) => [-5.16 + i * 0.12, 0.16, B + 0.03, -5.1 + i * 0.12, C - 0.3, B + 0.09]),
    [DESK.x0, 0.1, DESK.z0, DESK.x0 + 0.05, DESK.high - 0.05, DESK.z1],
    [DESK.x0 + 0.05, 0.1, DESK.z0, DESK.x1 - 0.1, DESK.high - 0.05, DESK.z0 + 0.05], [DESK.x0 + 0.05, 0.1, DESK.z1 - 0.05, DESK.x1 - 0.1, DESK.high - 0.05, DESK.z1],
  ],
  pale: [[DESK.x0 - 0.05, DESK.high - 0.05, DESK.z0 - 0.05, DESK.x1 + 0.05, DESK.high, DESK.z1 + 0.05]],
  accent: [[-W + 0.03, 1.02, B + 0.03, -W + 0.04, 1.34, -0.1], [W - 0.04, 1.02, B + 0.03, W - 0.03, 1.34, -0.1], [-W + 0.03, 1.02, B + 0.03, -5.3, 1.34, B + 0.04], [5.3, 1.02, B + 0.03, W - 0.03, 1.34, B + 0.04]],
  glow: [
    ...many(BARS.flatMap((x) => [[x, -3.4], [x, -10]] as const), ([x, z]) => [x - 0.055, C - 0.25, z - 1.88, x + 0.055, C - 0.215, z + 1.88]),
    [-W + 0.5, 0.024, -8.05, W - 0.5, 0.032, -8.01],
    [-W - 0.3, T - 0.175, 1.18, W + 0.3, T - 0.155, 1.22],
  ],
  glass: PANES,
} satisfies Record<string, readonly Slab[]>;

const covers = (): Record<keyof typeof SOLIDS, THREE.Material> => {
  const steel = (color: string, roughness: number, metalness = 0.5) => inHall(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  const polished = (light: number) => inHall(surface("concrete", { metres: 2.6, finish: `diffuseColor.rgb *= vec3(1.0, 0.99, 0.965) * (${(light * 0.75).toFixed(2)} + broad * ${(light * 0.45).toFixed(2)});`, relief: "normal = nonPerturbedNormal;\nroughnessFactor = 0.24;" }));
  return {
    floor: polished(1.9),
    field: polished(0.55),
    paving: inHall(surface("concrete", { metres: 2.2, finish: "diffuseColor.rgb *= 0.55 + broad * 1.1;" })),
    outer: inHall(painted("#3a3d3f", 0.7)),
    inner: inHall(painted("#eceae4", 0.04)),
    ceiling: inHall(painted("#4a4d50", 0.2)),
    dark: steel("#191b1d", 0.42),
    timber: inHall(wood("#9a6a42", 1.1)),
    pale: steel("#dcd8cf", 0.3, 0),
    accent: steel("#c4511c", 0.45, 0),
    glow: new THREE.MeshBasicMaterial({ color: new THREE.Color("#f4f7ff").multiplyScalar(1.7) }),
    glass: new THREE.MeshStandardMaterial({ color: "#b9ccca", roughness: 0.04, transparent: true, opacity: 0.14, depthWrite: false }),
  };
};

// ---- Lettering ----

function paintSign(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#17191b";
  ctx.fillRect(0, 0, 2048, 176);
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.letterSpacing = "22px";
  ctx.font = `850 122px ${SIGN_FONT}`;
  ctx.fillStyle = "#f6f2ea";
  ctx.fillText(SHOWROOM_NAME.toUpperCase(), 1035, 94, 1900);
}
function paintLogo(ctx: CanvasRenderingContext2D) {
  ctx.clearRect(0, 0, 1024, 256);
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff4e4";
  ctx.font = `850 150px ${SIGN_FONT}`;
  ctx.fillText("GARASI SATU", 512, 92, 980);
  ctx.font = `650 50px ${SIGN_FONT}`;
  ctx.fillText("Pay with OJIR. Drive off today.", 512, 206, 980);
}
const CARD = { across: 6, down: Math.ceil(SHOWN.length / 6), wide: 330, high: 220 } as const;
function paintCards(ctx: CanvasRenderingContext2D) {
  ctx.textBaseline = "middle";
  SHOWN.forEach(({ one }, i) => {
    const [x, y] = [(i % CARD.across) * CARD.wide, Math.floor(i / CARD.across) * CARD.high];
    const { power, top } = figuresOf(one.id);
    ctx.fillStyle = "#f3f0e8";
    ctx.fillRect(x, y, CARD.wide, CARD.high);
    ctx.fillStyle = "#c4511c";
    ctx.fillRect(x, y, CARD.wide, 14);
    ctx.textAlign = "left";
    ctx.fillStyle = "#17191b";
    ctx.font = `800 48px ${SIGN_FONT}`;
    ctx.fillText(one.name, x + 22, y + 58, CARD.wide - 44);
    ctx.font = `700 36px ${SIGN_FONT}`;
    ctx.fillStyle = "#2b2f32";
    ctx.fillText(`${power} hp, ${top} km/h`, x + 22, y + 108, CARD.wide - 44);
    ctx.fillStyle = "#17191b";
    ctx.font = `850 58px ${SIGN_FONT}`;
    ctx.fillText(`${one.price} OJIR`, x + 22, y + 172, CARD.wide - 44);
  });
}
/** A tilted card on a post before each vehicle, where people come past. */
const cardSpot = ({ one, stand }: Shown) => (stand.z > 0 ? { x: stand.x, z: 3.45 } : one.kind === "car" ? { x: stand.x + 1.2, z: -8.35 } : { x: stand.x - Math.sign(stand.turn) * -0.62 - 0.02, z: -4.5 });
function cardShapes() {
  const faces = SHOWN.map((shown, i) => {
    const { x, z } = cardSpot(shown);
    const face = new THREE.PlaneGeometry(0.42, 0.28);
    const uv = face.getAttribute("uv");
    for (let k = 0; k < uv.count; k++) uv.setXY(k, ((i % CARD.across) + uv.getX(k)) / CARD.across, 1 - (Math.floor(i / CARD.across) + 1 - uv.getY(k)) / CARD.down);
    // Cards of the motorbikes and of the cars are both read from the way between them.
    const turned = shown.one.kind === "car" ? 0 : Math.PI;
    return face.rotateX(-0.62).rotateY(turned).translate(x, 0.985, z);
  });
  const posts = SHOWN.flatMap((shown): Slab[] => {
    const { x, z } = cardSpot(shown);
    return [[x - 0.018, 0.02, z - 0.018, x + 0.018, 0.94, z + 0.018], [x - 0.13, 0.022, z - 0.13, x + 0.13, 0.036, z + 0.13]];
  });
  return { faces: mergeGeometries(faces)!, posts: solid(posts) };
}

function useHall() {
  return useMemo(() => {
    const cover = covers();
    const root = new THREE.Group();
    for (const [name, slabs] of Object.entries(SOLIDS) as [keyof typeof SOLIDS, readonly Slab[]][]) {
      const mesh = new THREE.Mesh(solid(slabs), cover[name]);
      mesh.castShadow = name === "outer" || name === "dark" || name === "timber";
      mesh.receiveShadow = name !== "glow" && name !== "glass";
      if (name === "glass") mesh.renderOrder = 2;
      root.add(mesh);
    }
    const lit = (width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void, glow: number, clear = false) => {
      const { texture, redraw } = liveTexture(width, height);
      redraw(paint);
      return inHall(new THREE.MeshStandardMaterial({ map: texture, emissive: "#ffffff", emissiveMap: texture, emissiveIntensity: glow, roughness: 0.6, transparent: clear, polygonOffset: true, polygonOffsetFactor: -2 }));
    };
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 0.894), lit(2048, 176, paintSign, 1.1));
    sign.position.set(0, (G + T - 0.16) / 2, 0.266);
    const logo = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.3), lit(1024, 256, paintLogo, 0.9, true));
    logo.position.set(0, 3.2, B + 0.1);
    const { faces, posts } = cardShapes();
    const things = new THREE.Group();
    const cards = new THREE.Group();
    cards.add(new THREE.Mesh(faces, lit(CARD.across * CARD.wide, CARD.down * CARD.high, paintCards, 0.22)), new THREE.Mesh(posts, cover.dark));
    things.add(logo, cards);
    root.add(sign);
    return { root, things, cards };
  }, []);
}

function Plants() {
  const shapes = useBushes();
  const mesh = useMemo(() => {
    const name = Object.keys(shapes).find((one) => /palm|sansev|areca|tall/.test(one) && !one.endsWith("-low")) ?? Object.keys(shapes)[0]!;
    const herd = new THREE.InstancedMesh(shapes[name]!, leafMaterial("leaves"), POTS.length);
    const [matrix, turn] = [new THREE.Matrix4(), new THREE.Quaternion()];
    shapes[name]!.computeBoundingBox();
    const size = 0.95 / shapes[name]!.boundingBox!.max.y;
    POTS.forEach(([x, z], i) => {
      turn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, i * 2.1);
      herd.setMatrixAt(i, matrix.compose(new THREE.Vector3(x, 0.42, z), turn, new THREE.Vector3().setScalar(size)));
      herd.setColorAt(i, new THREE.Color("#5d7a2a"));
    });
    return herd;
  }, [shapes]);
  useEffect(() => () => void mesh.dispose(), [mesh]);
  return <primitive object={mesh} />;
}

// ---- What is for sale ----

/** The floor is dark under whatever stands on it. */
const shade = () => {
  const { texture, redraw } = liveTexture(64, 128);
  redraw((ctx) => {
    ctx.clearRect(0, 0, 64, 128);
    ctx.filter = "blur(7px)";
    ctx.fillStyle = "rgb(0 0 0 / 0.72)";
    ctx.fillRect(13, 14, 38, 100);
  });
  const shapes = SHOWN.map(({ one, stand }) => {
    const [wide, long] = one.kind === "car" ? [2.7, 5.6] : [0.95, 2.5];
    return new THREE.PlaneGeometry(wide, long).rotateX(-Math.PI / 2).rotateY(stand.turn).translate(stand.x, 0.032, stand.z);
  });
  return new THREE.Mesh(mergeGeometries(shapes)!, new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
};

function Vehicle({ one, stand, material }: Shown & { material: THREE.Material }) {
  const shapes = useActorShapes(ACTOR_MODELS.vehicles);
  const pair = useMemo(() => withLight(shapes, [one.model], (shape) => repainted(shape, one.coat)), [shapes, one]);
  const mesh = useRef<THREE.Mesh>(null);
  const at = useMemo(() => fromShowroom(stand.x, stand.z), [stand]);
  useEffect(() => () => pair.forEach((shape) => shape.dispose()), [pair]);
  useFrame(({ camera }) => {
    const far = Math.hypot(camera.position.x - at.x, camera.position.z - at.z);
    mesh.current!.geometry = pair[lightness(VEHICLE_ERRORS, far - 2, screen.dots)]!;
  });
  return <mesh ref={mesh} position={[stand.x, 0.028, stand.z]} rotation-y={stand.turn} geometry={pair[0]} material={material} receiveShadow />;
}

/** One more each frame, so that nobody notices all of them being painted. */
function Vehicles() {
  const [count, setCount] = useState(0);
  const [material, under] = useMemo(() => [inHall(createActorMaterial({ roll: { value: new THREE.Vector2() } })), shade()], []);
  useFrame(() => count < SHOWN.length && setCount(count + 1));
  return (
    <>
      <primitive object={under} />
      {SHOWN.slice(0, count).map((shown) => <Vehicle key={shown.one.id} {...shown} material={material} />)}
    </>
  );
}

// ---- The view of the one that is looked at ----

const [eye, aim, away, turned] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Quaternion()];
const look = new THREE.Matrix4();
/** This runs after Rider.tsx, which was there first and holds the camera otherwise. */
function Eye() {
  const held = useRef({ on: false, at: new THREE.Vector3(), turn: new THREE.Quaternion() });
  useFrame(({ camera }, delta) => {
    const { id } = useSale.getState();
    const shown = id && SHOWN.find(({ one }) => one.id === id);
    const h = held.current;
    if (!shown) return void (h.on = false);
    // Whoever is taken elsewhere, by a mission or a lift home, does not keep looking at it.
    if (useWorld.getState().mode !== "walking" || Math.hypot(live.walker.x - SHOWROOM.x, live.walker.z - SHOWROOM.z) > 30) return closeSale();
    const { stand } = shown;
    const bike = isBike(shown.one.id);
    const me = live.walker;
    const at = fromShowroom(stand.x, stand.z);
    // From the side that shows most of it, unless the player stands in the picture, and never through a wall.
    const views = (bike && stand.turn > 0 ? [1, -1] : [-1, 1]).map((way) => stand.x + way * (bike ? 1.25 : 2.6)).filter((x) => Math.abs(x) < W - 0.7).map((x) => fromShowroom(x, stand.z + (bike ? -2.5 : 4.3)));
    const clear = (p: { x: number; z: number }) => {
      const [dx, dz] = [p.x - at.x, p.z - at.z];
      const along = Math.max(0, Math.min(1, ((me.x - at.x) * dx + (me.z - at.z) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(at.x + dx * along - me.x, at.z + dz * along - me.z);
    };
    const from = views.reduce((a, b) => (clear(b) > clear(a) + 0.2 ? b : a));
    const wide = (camera as THREE.PerspectiveCamera).aspect > 1;
    const back = wide ? 1 : 1.3;
    aim.set(at.x, CURB_HEIGHT + (bike ? 0.56 : 0.62), at.z);
    eye.set(from.x, CURB_HEIGHT + (bike ? 1.15 : 1.5), from.z).sub(aim).multiplyScalar(back).add(aim);
    // Room for the panel: beside it when wide, below it when tall.
    away.subVectors(aim, eye).setY(0).normalize();
    const by = eye.distanceTo(aim) * 0.3;
    if (wide) aim.addScaledVector(away.set(-away.z, 0, away.x), by);
    else aim.y -= by * 1.2;
    turned.setFromRotationMatrix(look.lookAt(eye, aim, camera.up));
    if (!h.on) {
      h.on = true;
      h.at.copy(camera.position);
      h.turn.copy(camera.quaternion);
    }
    const ease = 1 - Math.exp(-Math.min(delta, 0.05) * 6);
    camera.position.copy(h.at.lerp(eye, ease));
    camera.quaternion.copy(h.turn.slerp(turned, ease));
  });
  return null;
}

function Hall() {
  const { root, things, cards } = useHall();
  const whole = useRef<THREE.Group>(null);
  const contents = useRef<THREE.Group>(null);
  const { camera, gl, scene } = useThree();
  const [filled, setFilled] = useState(false);
  useEffect(() => prepare(gl, whole.current!, camera, scene), [root, filled, camera, gl, scene]);
  useFrame(() => {
    const near = Math.hypot(camera.position.x - SHOWROOM.x, camera.position.z - SHOWROOM.z) < REACH.things;
    if (near && !filled) setFilled(true);
    if (contents.current) contents.current.visible = near;
    // They would stand in the way of the closer look, and the panel says the same.
    cards.visible = useSale.getState().id === null;
  });
  useEffect(() => {
    const boxes = showroomObstacles(SHOWN);
    live.placed.push(...boxes);
    return () => void (live.placed = live.placed.filter((box) => !boxes.includes(box)));
  }, []);
  return (
    <group ref={whole} position={[SHOWROOM.x, CURB_HEIGHT, SHOWROOM.z]} rotation-y={SHOWROOM.facing}>
      <primitive object={root} />
      <group ref={contents}>
        <primitive object={things} />
        {filled && <Suspense fallback={null}><Vehicles /></Suspense>}
        {filled && <Suspense fallback={null}><Plants /></Suspense>}
      </group>
    </group>
  );
}

export function Showroom() {
  const [near, setNear] = useState(false);
  const [there, setThere] = useState(false);
  useFrame(({ camera }) => {
    const far = Math.hypot(camera.position.x - SHOWROOM.x, camera.position.z - SHOWROOM.z);
    // A margin, so that nobody on the line makes it come and go.
    if (near !== far < (near ? REACH.hall + 30 : REACH.hall)) setNear(!near);
    if (near && !there) setThere(true);
  });
  return there ? <><group visible={near}><Hall /></group><Eye /></> : null;
}
