// The player's house: rooms, furniture and the light in them.
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { HOME } from "./home.ts";
import { wood } from "./Kedai.tsx";
import { CURB_HEIGHT } from "./layout.ts";
import { onLight } from "./light.ts";
import { surface } from "./materials.ts";
import { createRooms, painted, type Room, tiled, WARM, WHITE, woven } from "./rooms.ts";
import { SIGN_FONT } from "./textures.ts";
import { rippled } from "./water.ts";

const MODEL = "/models/home.glb";
useGLTF.preload(MODEL, false, true);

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

// ---- Surfaces ----

/** Rings of four seeds: the old kawung pattern of Javanese batik. */
const KAWUNG = /* glsl */ `
  vec2 q = (abs(vFace.y) > 0.6 ? own.xz : vec2(own.x + own.z, own.y)) / 0.17;
  vec2 c = fract(q) - 0.5;
  vec2 d = vec2(c.x + c.y, c.x - c.y) * 0.7071;
  float seed = min(length(vec2(abs(d.x) - 0.3, d.y) / vec2(1.0, 0.52)), length(vec2(d.x, abs(d.y) - 0.3) / vec2(0.52, 1.0)));
  float petal = smoothstep(0.27, 0.24, seed), heart = smoothstep(0.1, 0.07, seed);
  dye = mix(vec3(0.085, 0.032, 0.018), vec3(0.62, 0.44, 0.24), petal);
  dye = mix(dye, vec3(0.2, 0.075, 0.03), heart);
  dye = mix(dye, vec3(0.62, 0.44, 0.24), smoothstep(0.05, 0.03, length(c)));
`;
/** Sawn stone in long courses, each a shade of its own. */
const cladding = () =>
  surface("concrete", {
    metres: 1.1,
    header: "float seam;\nfloat chance(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }",
    finish: /* glsl */ `
      vec2 q = vec2(vWorld.x * 0.84 - vWorld.z * 0.55, vWorld.y) / vec2(0.62, 0.11);
      float row = floor(q.y);
      q.x += chance(vec2(row, 3.0)) * 7.0;
      vec2 cut = min(fract(q), 1.0 - fract(q)) * vec2(0.62, 0.11);
      float soft = clamp(vViewPosition.z * 0.0012, 0.001, 0.03);
      seam = (1.0 - smoothstep(0.002, 0.004 + soft, min(cut.x, cut.y))) * (1.0 - smoothstep(14.0, 40.0, vViewPosition.z) * 0.6);
      float tone = chance(vec2(floor(q.x), row));
      diffuseColor.rgb = mix(vec3(0.3, 0.27, 0.23), vec3(0.47, 0.43, 0.37), tone) * (0.55 + diffuseColor.g * 1.3) * (0.85 + broad * 0.4) * (1.0 - seam * 0.65);
    `,
    relief: "roughnessFactor = 0.9;",
  });
const GRASS = /* glsl */ `
  float tuft = texture2D(map, vWorld.xz * 1.9).g, blade = texture2D(map, vWorld.zx * 9.0).g;
  float mown = smoothstep(0.4, 0.6, abs(fract(dot(vWorld.xz, vec2(0.55, 0.84)) / 2.2) - 0.5) * 2.0);
  diffuseColor.rgb = mix(vec3(0.03, 0.062, 0.01), vec3(0.105, 0.17, 0.035), clamp(tuft * 1.6 + blade * 1.4 - 0.25, 0.0, 1.0)) * (0.88 + mown * 0.2) * (0.8 + broad * 0.5);
`;

function coverings(): Record<string, THREE.MeshStandardMaterial> {
  const pool = tiled(place, 0.12, "#7fc6cc", 0.12, false);
  pool.emissive.set("#1c8fa0");
  onLight((lamps) => (pool.emissiveIntensity = 0.05 + lamps * 0.9));
  return {
    "wall-in": painted("#ece7dc", 0.15),
    "wall-room": painted("#c9cfc4", 0.15),
    "wall-out": painted("#ebe7de", 0.35),
    ceiling: painted("#f2efe8", 0.08),
    charcoal: painted("#3a3a3b", 0.4),
    clad: cladding(),
    marble: tiled(place, 0.9, "#ddd7cc", 0.32, false),
    pool,
    cement: surface("concrete", { metres: 2.2, finish: "diffuseColor.rgb *= vec3(1.05, 1.0, 0.94) * (0.6 + broad * 1.2);", relief: "roughnessFactor = 0.42;" }),
    paving: surface("concrete", { metres: 2.6, finish: "diffuseColor.rgb *= vec3(0.86, 0.84, 0.8) * (0.7 + broad * 0.9);" }),
    pebble: surface("concrete", { metres: 0.6, finish: "diffuseColor.rgb = vec3(0.4, 0.37, 0.32) * (0.3 + diffuseColor.g * 2.2) * (0.8 + broad * 0.5);" }),
    gravel: surface("concrete", { metres: 0.9, finish: "diffuseColor.rgb = vec3(0.42, 0.4, 0.37) * (0.3 + diffuseColor.g * 2.0);" }),
    lawn: surface("plaster", { metres: 1.4, finish: GRASS, relief: "roughnessFactor = 1.0;" }),
    teak: wood("#a9713f", 1.1),
    "teak-dark": wood("#5c3b28", 1.1),
    "teak-floor": wood("#93663f", 1.4),
    deck: planks("#8b6446"),
    ply: wood("#b08a5c", 1.6),
    sofa: woven(place, "#4a6355"),
    moss: woven(place, "#4d5b48"),
    linen: woven(place, "#cfc8ba"),
    cream: woven(place, "#cdbf9f"),
    batik: woven(place, "#7a4a30", KAWUNG),
  };
}

/** Narrow boards beside each other, along the house. */
function planks(colour: string) {
  const material = wood(colour, 1.4);
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, gl) => {
    before(shader, gl);
    shader.uniforms.house = place;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec4 house;")
      .replace(
        "#include <roughnessmap_fragment>",
        /* glsl */ `#include <roughnessmap_fragment>
        vec2 off = vWorld.xz - house.xy;
        float plank = (house.w * off.x + house.z * off.y) / 0.14;
        float slit = min(fract(plank), 1.0 - fract(plank)) * 0.14;
        diffuseColor.rgb *= 0.86 + 0.28 * fract(sin(floor(plank) * 12.9898) * 43758.5453);
        diffuseColor.rgb *= 1.0 - 0.75 * (1.0 - smoothstep(0.003, 0.006 + vViewPosition.z * 0.0012, slit)) * (1.0 - smoothstep(8.0, 30.0, vViewPosition.z) * 0.7);`,
      );
  };
  material.customProgramCacheKey = () => "planks";
  return material;
}

/** Pictures, the calendar and the television, drawn here and hung in the house. */
function paintings() {
  const canvas = (w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) => {
    const element = Object.assign(document.createElement("canvas"), { width: w, height: h });
    paint(element.getContext("2d")!);
    const texture = new THREE.CanvasTexture(element);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  };
  /** Mountains over rice fields, as painted by every street artist in Java. */
  const landscape = (ctx: CanvasRenderingContext2D, w: number, h: number, warm: boolean) => {
    const air = ctx.createLinearGradient(0, 0, 0, h * 0.6);
    for (const [at, colour] of (warm ? [[0, "#4d5f8f"], [0.55, "#e2925e"], [1, "#f8d08a"]] : [[0, "#4f8fc4"], [1, "#dcebea"]]) as [number, string][]) air.addColorStop(at, colour);
    ctx.fillStyle = air;
    ctx.fillRect(0, 0, w, h);
    const ridge = (base: number, high: number, at: number, wide: number, colour: string) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 2) {
        const off = Math.abs(x / w - at) / wide;
        ctx.lineTo(x, h * (base - high * Math.max(0, 1 - off ** 0.8)) - Math.sin(x * 0.11) * 2 - Math.sin(x * 0.043) * 4);
      }
      ctx.lineTo(w, h);
      ctx.fill();
    };
    ridge(0.6, 0.4, 0.62, 0.5, warm ? "#5b5575" : "#6f8fa6");
    ridge(0.62, 0.16, 0.18, 0.34, warm ? "#4b4a5f" : "#58808a");
    ridge(0.66, 0.05, 0.5, 0.9, warm ? "#38433c" : "#3f6b4a");
    for (let k = 0; k < 9; k++) {
      const y = h * (0.67 + (k / 9) ** 1.4 * 0.33);
      ctx.fillStyle = warm ? `hsl(${48 + k * 3} 38% ${24 + (k % 2) * 8}%)` : `hsl(${84 + k * 3} 46% ${30 + (k % 2) * 9}%)`;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 8) ctx.lineTo(x, y + Math.sin(x * 0.012 + k * 1.7) * (3 + k * 1.6));
      ctx.lineTo(w, h);
      ctx.fill();
    }
    // Brush strokes.
    for (let i = 0; i < 1400; i++) {
      const [x, y] = [Math.random() * w, Math.random() * h];
      ctx.strokeStyle = `rgba(${Math.random() < 0.5 ? "255,240,210" : "20,24,36"},0.05)`;
      ctx.lineWidth = 1 + Math.random() * 3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 6 + Math.random() * 16, y + (Math.random() - 0.5) * 6);
      ctx.stroke();
    }
  };
  return {
    volcano: canvas(768, 480, (ctx) => landscape(ctx, 768, 480, false)),
    dusk: canvas(400, 520, (ctx) => landscape(ctx, 400, 520, true)),
    // A song on the desk in the studio, half way through.
    song: canvas(1024, 432, (ctx) => {
      ctx.fillStyle = "#14171b";
      ctx.fillRect(0, 0, 1024, 432);
      const colours = ["#e08a3c", "#4fa39a", "#c9505a", "#7f8fd0", "#b9b04e"];
      for (let row = 0; row < 8; row++) {
        ctx.fillStyle = "#1d2127";
        ctx.fillRect(110, 40 + row * 46, 900, 42);
        ctx.fillStyle = "#2a2f37";
        ctx.fillRect(8, 40 + row * 46, 96, 42);
        for (let x = 116 + (row % 3) * 60; x < 1000; ) {
          const long = 70 + ((x * 7 + row * 53) % 170);
          ctx.fillStyle = colours[(row * 3 + x) % 5]!;
          ctx.globalAlpha = 0.85;
          ctx.fillRect(x, 43 + row * 46, Math.min(long, 1004 - x), 36);
          ctx.globalAlpha = 1;
          ctx.fillStyle = "rgba(10,12,16,0.65)";
          for (let k = 2; k < Math.min(long, 1004 - x) - 2; k += 3) {
            const high = 4 + 13 * Math.abs(Math.sin(k * 0.21 + x) * Math.sin(k * 0.037 + row));
            ctx.fillRect(x + k, 61 + row * 46 - high, 1.6, high * 2);
          }
          x += long + 8 + ((x + row * 31) % 60);
        }
      }
      ctx.fillStyle = "#f4f0e6";
      ctx.fillRect(604, 30, 2, 384);
    }),
    screen: canvas(1024, 576, (ctx) => {
      landscape(ctx, 1024, 576, true);
      ctx.fillStyle = "rgba(12,16,20,0.82)";
      ctx.fillRect(0, 440, 1024, 136);
      ctx.fillStyle = "#ffb627";
      ctx.fillRect(0, 440, 12, 136);
      ctx.fillStyle = "#ffffff";
      ctx.font = `800 54px ${SIGN_FONT}`;
      ctx.fillText("Sore di Kayutangan", 44, 504);
      ctx.fillStyle = "#e8dcc4";
      ctx.font = `600 30px ${SIGN_FONT}`;
      ctx.fillText("Kedai kopi buka. Motor dan mobil ada di garasi.", 44, 548);
    }),
  };
}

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
  const { scene } = useGLTF(MODEL, false, true);
  const group = useRef<THREE.Group>(null);

  const things = useMemo(() => {
    const covers = coverings();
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
