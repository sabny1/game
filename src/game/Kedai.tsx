// Kedai Mampir, the one shop in town that really takes orders.
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { formatUsdc } from "../chain/money.ts";
import { STATUS } from "../chain/kedai.ts";
import { useShop } from "../shop/store.ts";
import { ACTOR_MODELS, createActorMaterial, useActorShapes, withLight } from "./actors.ts";
import { leafMaterial, useBushes } from "./foliage.ts";
import { lightness, screen, VEHICLE_ERRORS } from "./lod.ts";
import { quality } from "./pace.ts";
import { createFigureMaterial, useCast } from "./people.ts";
import { GUESTS, HALL } from "./cafe.ts";
import { CURB_HEIGHT, KEDAI } from "./layout.ts";
import { onLight } from "./light.ts";
import { clayRoof, surface } from "./materials.ts";
import { bricks, createRooms, furnish, painted, terrazzo, tiled, WARM, woven } from "./rooms.ts";
import { ShapeSet } from "./shapes.ts";
import { liveTexture, SIGN_FONT } from "./textures.ts";

const MODEL = "/models/cafe.glb";
useGLTF.preload(MODEL, false, true);

/** Long streaks along one direction read as wood grain. */
export const wood = (colour: string, metres: number) =>
  surface("plaster", {
    metres,
    finish: /* glsl */ `
      vec2 along = abs(dFdx(vWorld.y)) + abs(dFdy(vWorld.y)) > abs(dFdx(vWorld.x)) + abs(dFdy(vWorld.x)) ? vWorld.yx : vec2(vWorld.x + vWorld.z, vWorld.y);
      float grain = texture2D(map, vec2(along.x * 0.12, along.y * 2.7)).g;
      float ring = texture2D(map, vec2(along.x * 0.05 + 0.3, along.y * 0.8)).g;
      diffuseColor.rgb = vec3(${new THREE.Color(colour).toArray().map((v) => v.toFixed(4)).join(", ")}) * (0.25 + grain * 1.5 + ring * 0.9);
    `,
    settings: { normalScale: new THREE.Vector2(0.25, 0.25) },
  });

const place = { value: new THREE.Vector4(KEDAI.x, KEDAI.z, 1, 0) };
const lamp = { value: 0.6 };
/** Lamps as they hang in the model, by scripts/blender/cafe.py. */
const inRoom = createRooms(
  place,
  lamp,
  // Under the slopes of the roof, or under the terrace's battens, or in the open.
  `p.x < ${HALL.left} || p.x > ${HALL.right} || p.z < ${HALL.back.toFixed(1)} || p.z > ${HALL.front} || p.y > 3.55 + (7.5 - abs(p.x + 4.0)) * 0.55
    ? (p.y < 3.0 && p.z > ${HALL.front} && p.z < ${HALL.terrace} && p.x > ${HALL.left} && p.x < ${HALL.right} ? 0.72 : 1.0) : -1.0`,
  [
    { where: `p.z < ${HALL.bar.toFixed(1)}`, lamps: [[-9.2, 2.45, -16.4, 0.8]], colour: WARM, bounce: 0.3, openings: [[-9.6, 1.3, HALL.back, 4]] },
    {
      lamps: [
        [-6.1, 2.3, -10.9, 0.7], [0.9, 2.3, -10.9, 0.7], [-10.4, 2.05, -3.2, 0.4], [-10.4, 2.05, -7.2, 0.4],
        [-7.55, 2.05, -5, 0.5], [0.2, 2.05, -7, 0.45], [1.75, 2.05, -2.1, 0.4], [-4, 2.65, -4.6, 0.5],
      ],
      colour: WARM,
      bounce: 0.36,
      openings: [[-4, 2, HALL.front, 26], [HALL.right, 1.9, -9.8, 9], [HALL.right, 1.7, -3.2, 6], [-4, 6.6, -7.5, 9]],
    },
  ],
);

function createCoverings(): Record<string, THREE.Material> {
  const inside: Record<string, THREE.MeshStandardMaterial> = {
    "wall-in": painted("#ece6d8"),
    brick: bricks(place),
    polished: surface("concrete", {
      metres: 2.4,
      finish: "diffuseColor.rgb *= vec3(1.0, 0.98, 0.94) * (0.5 + broad * 1.7);",
      relief: "normal = nonPerturbedNormal;\nroughnessFactor = 0.4;",
    }),
    terrazzo: terrazzo(),
    "tile-wall": tiled(place, 0.1, "#e6e0d0", 0.1, true),
    teak: wood("#86634a", 1.1),
    "teak-dark": wood("#4d382c", 1.1),
    board: wood("#8d7156", 1.4),
    deck: wood("#6a5344", 1.3),
    ply: wood("#a88155", 1.6),
    olive: woven(place, "#4b5236"),
    canvas: woven(place, "#d9ccb0"),
    rug: woven(place, "#6d3524", "vec2 q = own.xz / 0.3;\ndye = mix(dye, vec3(0.6, 0.45, 0.28), step(0.72, abs(fract(q.x + abs(fract(q.y) - 0.5)) - 0.5) * 2.0) * 0.8);"),
    sack: woven(place, "#a8845a"),
  };
  for (const material of Object.values(inside)) inRoom(material);
  return {
    ...inside,
    // Out in the open.
    "wall-out": inRoom(painted("#e6dfd0", 0.8)),
    roof: clayRoof("#9a5038"),
    paving: surface("pavers", { metres: 1.9, finish: "diffuseColor.rgb *= vec3(0.95, 0.93, 0.92) * (0.7 + broad * 1.5);" }),
    gravel: surface("concrete", { metres: 0.7, finish: `vec2 q = vWorld.xz * 34.0;
      vec2 i = floor(q);
      float stone = 0.0;
      for (int k = 0; k < 9; k++) {
        vec2 cell = i + vec2(float(k % 3) - 1.0, float(k / 3) - 1.0);
        vec2 luck = fract(sin(vec2(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)))) * 43758.5453);
        stone = max(stone, (1.0 - smoothstep(0.3, 0.62, length(q - cell - luck))) * (0.45 + luck.x * 0.75));
      }
      stone = mix(stone, 0.6, smoothstep(5.0, 14.0, vViewPosition.z));
      diffuseColor.rgb = vec3(0.3, 0.275, 0.235) * (0.12 + stone) * (0.7 + broad * 1.6);`, settings: { normalScale: new THREE.Vector2(2.2, 2.2) } }),
  };
}

function paintSign(ctx: CanvasRenderingContext2D, name: string) {
  ctx.fillStyle = "#16130f";
  ctx.fillRect(0, 0, 1024, 132);
  ctx.fillStyle = "#ffe9c4";
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.letterSpacing = "10px";
  ctx.font = `800 80px ${SIGN_FONT}`;
  ctx.fillText(name.toUpperCase(), 512, 58, 940);
  ctx.letterSpacing = "6px";
  ctx.font = `600 22px ${SIGN_FONT}`;
  ctx.fillStyle = "#e8935a";
  ctx.fillText("KOPI  ·  OPEN FOR ORDERS", 512, 112);
}

/** Bent glass on the brick wall: "coffee first, mate", in the way people of Malang say it. */
function paintNeon(ctx: CanvasRenderingContext2D) {
  ctx.clearRect(0, 0, 1024, 256);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "italic 700 128px Georgia, serif";
  ctx.lineJoin = "round";
  for (const [width, colour, blur] of [[9, "#ff8a3c", 34], [6, "#ffb070", 12], [2.5, "#fff2dc", 0]] as const) {
    Object.assign(ctx, { lineWidth: width, strokeStyle: colour, shadowColor: "#ff7a2a", shadowBlur: blur });
    ctx.strokeText("ngopi sek, rek", 512, 128, 980);
  }
  ctx.shadowBlur = 0;
}

function paintMenu(ctx: CanvasRenderingContext2D) {
  const { shop, menu } = useShop.getState();
  ctx.fillStyle = "#1a1816";
  ctx.fillRect(0, 0, 1024, 256);
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#e9dcc4";
  ctx.font = `700 34px ${SIGN_FONT}`;
  if (!shop) {
    ctx.textAlign = "center";
    ctx.fillText("Reading today's menu…", 512, 128);
    return;
  }
  const shown = menu.slice(0, 8);
  shown.forEach((item, i) => {
    const column = shown.length > 4 ? Math.floor(i / 4) : 0;
    const left = column * 512 + 36;
    const right = shown.length > 4 ? left + 440 : 988;
    const y = 38 + (i % 4) * 60;
    ctx.globalAlpha = item.stock > 0 ? 1 : 0.4;
    ctx.fillStyle = "#e9dcc4";
    ctx.textAlign = "left";
    ctx.fillText(item.name, left, y, right - left - 130);
    ctx.textAlign = "right";
    ctx.fillStyle = "#f0a35e";
    ctx.fillText(item.stock > 0 ? formatUsdc(item.price) : "sold out", right, y);
  });
  ctx.globalAlpha = 1;
}

/** Takeaway cup, 13 cm tall: on the counter when ready, on the scooter after pickup. */
export const cupGeometry = () =>
  new ShapeSet()
    .cylinder(0.043, 0.031, 0.115, { at: [0, 0.0575, 0], colour: "#efe4cf" }, 24)
    .cylinder(0.0445, 0.038, 0.05, { at: [0, 0.062, 0], colour: "#8a4a2c" }, 24)
    .cylinder(0.041, 0.047, 0.014, { at: [0, 0.122, 0], colour: "#1b1918" }, 24)
    .build();

/** Clipped bushes for the planters. */
function usePlants() {
  const shapes = useBushes();
  return useMemo(() => {
    // Bushes along the planters: middle, length, and whether it runs away from the street.
    const troughs = [[-8.8, 2.9, 4.9, 0], [0.7, 2.9, 4.9, 0], [4.65, 0.9, 3.4, 1], [-11.9, -23.2, 4.4, 1], [-4.2, -32.4, 9, 0], [3.3, -23.2, 4.4, 1]] as const;
    const spots = troughs.flatMap(([x, z, length, away]) =>
      Array.from({ length: Math.round(length / 0.62) }, (_, k) => {
        const off = ((k + 0.5) / Math.round(length / 0.62) - 0.5) * length;
        return [away ? x : x + off, away ? z + off : z, 0.72 + ((k * 7) % 5) * 0.07] as const;
      }),
    );
    const mesh = new THREE.InstancedMesh(shapes.shrub!, leafMaterial("leaves"), spots.length);
    spots.forEach(([x, z, high], i) => {
      mesh.setColorAt(i, new THREE.Color(["#5d7a2a", "#48661f", "#6d8a2c"][i % 3]));
      const matrix = new THREE.Matrix4()
        .makeRotationY(i * 1.9)
        .premultiply(new THREE.Matrix4().makeScale(0.58, high * 0.9, 0.48))
        .setPosition(x, 0.4, z);
      mesh.setMatrixAt(i, matrix);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }, [shapes]);
}

/** Cars and scooters of the other guests, in the yard. */
function useGuests() {
  const shapes = useActorShapes(ACTOR_MODELS.vehicles);
  return useMemo(() => {
    const material = createActorMaterial();
    return [...new Set(GUESTS.map(({ model }) => model))].map((model) => {
      const guests = GUESTS.filter((guest) => guest.model === model);
      const pair = withLight(shapes, [model]);
      const mesh = new THREE.InstancedMesh(pair[0], material, guests.length);
      guests.forEach(({ x, z, heading, colour, bike }, i) => {
        mesh.setMatrixAt(i, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, heading, bike ? 0.13 : 0, "YXZ")).setPosition(x, CURB_HEIGHT + 0.02, z));
        mesh.setColorAt(i, new THREE.Color(colour));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      return { mesh, pair, stands: guests };
    });
  }, [shapes]);
}

/** Height of the bar's top above the pavement. */
const BAR_TOP = 1.21;
const TILL = -3.4;
const MACHINE = -1.2;

export function Kedai() {
  const { scene } = useGLTF(MODEL, false, true);
  const staff = useCast().barista!;
  const plants = usePlants();
  const guests = useGuests();
  const whole = useRef<THREE.Group>(null);
  const barista = useRef<THREE.Mesh>(null);
  const cup = useRef<THREE.Mesh>(null);
  const parts = useMemo(() => {
    const neon = liveTexture(1024, 256);
    neon.redraw(paintNeon);
    const parking = liveTexture(128, 128);
    parking.redraw((ctx) => {
      ctx.fillStyle = "#12448a";
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = `800 104px ${SIGN_FONT}`;
      ctx.fillText("P", 64, 70);
    });
    return {
      staff: inRoom(createFigureMaterial(staff)),
      cup: cupGeometry(),
      cupMaterial: inRoom(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })),
      sign: liveTexture(1024, 132),
      board: liveTexture(1024, 256),
      neon,
      parking,
    };
  }, [staff]);

  const things = useMemo(() => {
    const root = furnish(scene, createCoverings(), inRoom);
    return { root, contents: root.getObjectByName("things")! };
  }, [scene]);

  useEffect(() => onLight((lamps) => void (lamp.value = 0.34 + lamps * 0.5)), []);

  // The boards show what the contract says, whenever that changes.
  useEffect(() => {
    const paint = () => {
      parts.sign.redraw((ctx) => paintSign(ctx, useShop.getState().shop?.name ?? "Kedai"));
      parts.board.redraw(paintMenu);
    };
    paint();
    return useShop.subscribe((now, before) => {
      if (now.menu !== before.menu || now.shop !== before.shop) paint();
    });
  }, [parts]);

  useFrame(({ clock, camera }) => {
    const away = Math.hypot(camera.position.x - KEDAI.x, camera.position.z - KEDAI.z);
    if (whole.current) whole.current.visible = away < 400;
    // Cups and chairs are too small to see from down the street.
    things.contents.visible = plants.visible = away < 55;
    for (const { mesh, pair, stands } of guests) {
      mesh.visible = away < 140 * Math.max(0.6, quality.reach);
      const gap = Math.min(...stands.map(({ x, z }) => Math.hypot(camera.position.x - x, camera.position.z - z)));
      mesh.geometry = pair[lightness(VEHICLE_ERRORS, gap - 1.5, screen.dots)]!;
    }
    const status = useShop.getState().order?.status;
    const t = clock.elapsedTime;
    const brewing = status === STATUS.Accepted;
    const person = barista.current;
    if (person) {
      person.visible = away < 55;
      // Works the espresso machine while brewing, otherwise minds the till.
      const x = brewing ? MACHINE + Math.sin(t * 0.9) * 0.12 : TILL + Math.sin(t * 0.25) * 0.1;
      person.position.x += (x - person.position.x) * 0.03;
      const turn = Math.PI + (brewing ? Math.sin(t * 1.7) * 0.15 : Math.sin(t * 0.4) * 0.12);
      person.rotation.y += (turn - person.rotation.y) * 0.05;
      person.position.y = 0.12 + Math.sin(t * 1.6) * 0.004;
    }
    if (cup.current) cup.current.visible = status === STATUS.Ready;
  });

  return (
    <>
      {guests.map(({ mesh }) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      <group ref={whole} position={[KEDAI.x, CURB_HEIGHT, KEDAI.z]}>
        <primitive object={things.root} />
        <primitive object={plants} />
        <mesh ref={barista} geometry={staff.near} material={parts.staff} position={[TILL, 0.12, -11.85]} rotation-y={Math.PI} castShadow receiveShadow />
        <mesh ref={cup} geometry={parts.cup} material={parts.cupMaterial} position={[-2.35, BAR_TOP, -10.82]} scale={1.25} visible={false} castShadow />
        <mesh position={[-4, 4.12, -0.11]}>
          <planeGeometry args={[7, 0.9]} />
          <meshStandardMaterial map={parts.sign.texture} roughness={0.6} emissive="#ffffff" emissiveMap={parts.sign.texture} emissiveIntensity={0.9} />
        </mesh>
        <mesh position={[-2.6, 2.755, -13.855]}>
          <planeGeometry args={[5.15, 1.2875]} />
          <meshStandardMaterial map={parts.board.texture} roughness={0.8} emissive="#ffffff" emissiveMap={parts.board.texture} emissiveIntensity={0.7} />
        </mesh>
        <mesh position={[-11.34, 2.5, -5.2]} rotation-y={Math.PI / 2}>
          <planeGeometry args={[3.4, 0.85]} />
          <meshBasicMaterial map={parts.neon.texture} transparent depthWrite={false} color={[2.2, 2.2, 2.2]} />
        </mesh>
        {[0, Math.PI].map((turn) => (
          <mesh key={turn} position={[5, 3.15, 5.6 + (turn ? -0.045 : 0.045)]} rotation-y={turn}>
            <planeGeometry args={[0.82, 0.82]} />
            <meshStandardMaterial map={parts.parking.texture} roughness={0.5} emissive="#ffffff" emissiveMap={parts.parking.texture} emissiveIntensity={0.45} />
          </mesh>
        ))}
      </group>
    </>
  );
}
