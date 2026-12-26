// The museum at Karanglo. Only what the visitor can see is drawn: the yard with the
// ground floor, or one of the upper floors. Model: scripts/blender/museum.py.
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { barkMaterial, leafMaterial, useTrees } from "./foliage.ts";
import { ACTOR_MODELS, createActorMaterial, useActorShapes } from "./actors.ts";
import { Furniture, Onlookers } from "./Furniture.tsx";
import type { Onlooker } from "./kayutangan.ts";
import { CURB_HEIGHT } from "./layout.ts";
import { day, onLight } from "./light.ts";
import { clayRoof, surface } from "./materials.ts";
import { ANGKOT, EXHIBITS, exhibitNear, FLOOR_NAMES, floorOf, inGallery, MUSEUM, MUSEUM_NAME, PANES } from "./museum.ts";
import { createFigureMaterial, useTownsfolk } from "./people.ts";
import { createRooms, painted, type Room, tiled, WARM } from "./rooms.ts";
import { SIGN_FONT, signCanvas } from "./textures.ts";
import { arrive, live, useWorld } from "./world.ts";
import { wood } from "./Kedai.tsx";

const PIECES = ["yard", "floor1", "floor2", "floor3"] as const;
const MODELS = PIECES.map((piece) => `/models/museum-${piece}.glb`);
export const preloadMuseum = () => MODELS.forEach((path) => useGLTF.preload(path, false, true));

const frame = { value: new THREE.Vector4(MUSEUM.x, MUSEUM.z, 1, 0) };
const lamp = { value: 1.15 };
const spots = (floor: number, xs: number[], zs: number[], power: number) => zs.flatMap((z) => xs.map((x) => [floor * 80 + x, 3.35, z, power] as const));
const shaft = (x0: number, x1: number, base: number): Room => ({
  where: `p.z < -3.4 && p.x > ${x0.toFixed(2)} && p.x < ${x1.toFixed(2)}`,
  lamps: [[(x0 + x1) / 2, base + 2.9, -6.7, 0.55], [(x0 + x1) / 2, base + 6.9, -6.7, 0.55]],
  colour: WARM,
  bounce: 0.3,
  openings: [[(x0 + x1) / 2, base + 30, -6, 0.01]],
});
/** Museums never have daylight upstairs, so lamps burn all day. */
const inRoom = createRooms(frame, lamp, "p.z > 0.2 ? 1.0 : -1.0", [
  shaft(7.03, 10.2, 0),
  shaft(87.03, 90.2, -4),
  shaft(65.8, 68.97, 0),
  shaft(145.8, 148.97, -4),
  { where: "p.x < 40.0", lamps: [[0.6, 3.05, -4.6, 0.9], [-4.4, 3.3, -6.2, 0.55], [-4.4, 3.3, -2.5, 0.45], [4.6, 3.3, -7.6, 0.5], [4.6, 3.3, -2.5, 0.45]], colour: WARM, bounce: 0.34, openings: [[-2.9, 1.5, 0, 9]] },
  { where: "p.x < 120.0", lamps: spots(1, [-8.2, -2, 4.4], [-3.4, -10.6], 0.72), colour: WARM, bounce: 0.24, openings: [[78, 30, -7, 0.01]] },
  { lamps: spots(2, [-7.4, 0, 7], [-3.4, -10.6], 0.72), colour: WARM, bounce: 0.24, openings: [[160, 30, -7, 0.01]] },
]);

/** Carved from grey volcanic stone, darker in the hollows. */
const stone = () =>
  surface("concrete", {
    metres: 0.9,
    finish: "diffuseColor.rgb = vec3(0.2, 0.19, 0.17) * (0.45 + sampledDiffuseColor.g * 2.2) * (0.75 + broad * 0.7);",
    relief: "roughnessFactor = 0.9;",
    settings: { normalScale: new THREE.Vector2(1.1, 1.1) },
  });

/** Floodlights in the yard: place, colour and strength. They stand where the photo shows their light. */
const FLOODS: readonly (readonly [x: number, y: number, z: number, colour: string, power: number])[] = [
  [6.6, 0.8, 21.8, "#ffc07a", 20], [11.9, 0.8, 21.6, "#ffc07a", 24], [-3, 7.2, 3.8, "#00cbe0", 120], [4.4, 6.5, 8, "#2a7cff", 24], [15, 8, 14, "#ffd2a0", 95], [4.6, 0.9, 9.4, "#3f8cff", 9],
  [20, 1, 1.6, "#ff7a22", 48], [-22, 1, 1.4, "#ff7a22", 48], [-16.5, 4, 6, "#ff9a50", 40], [-2.5, 0.7, 14.4, "#f4f6ff", 9], [-14.7, 1.9, 12.2, "#ff3fc0", 8], [-16.7, 1.9, 18.2, "#ff3fc0", 8], [19.2, 1.9, 11.4, "#3f6bff", 9], [19.2, 1.9, 17.4, "#3f6bff", 9],
];

/** Lets the yard's floodlights shine on a material, without a real light for each. */
function flooded<T extends THREE.MeshStandardMaterial>(material: T): T {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, gl) => {
    before(shader, gl);
    shader.uniforms["floodsOn"] = day.lampsOn;
    const list = FLOODS.map(([x, y, z, colour, power]) => {
      const { r, g, b } = new THREE.Color(colour).multiplyScalar(power * 1.5);
      return `flood += beamAt(spot, face, vec3(${[MUSEUM.x + x, CURB_HEIGHT + y, MUSEUM.z + z].map((v) => v.toFixed(2)).join(", ")}), vec3(${[r, g, b].map((v) => v.toFixed(3)).join(", ")}));`;
    }).join("\n");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform float floodsOn;
        vec3 beamAt(vec3 p, vec3 n, vec3 at, vec3 light) {
          vec3 gap = at - p;
          float far = dot(gap, gap);
          return light * max(dot(n, gap) / sqrt(far) * 0.85 + 0.15, 0.0) / (far + 1.5);
        }`)
      .replace("#include <lights_fragment_end>", `
        if (floodsOn > 0.01) {
          vec3 spot = cameraPosition + (vec4(-vViewPosition, 0.0) * viewMatrix).xyz;
          vec3 face = (vec4(normal, 0.0) * viewMatrix).xyz;
          vec3 flood = vec3(0.0);
          ${list}
          irradiance += flood * floodsOn;
          radiance += flood * floodsOn * 0.22;
        }
        #include <lights_fragment_end>`);
  };
  material.customProgramCacheKey = () => `flooded ${key}`;
  return material;
}

/** Lights that come on with the street lamps. */
function lit<T extends THREE.MeshStandardMaterial>(material: T, colour: string, night: number, day = 0): T {
  material.emissive.set(colour);
  onLight((lamps) => (material.emissiveIntensity = day + lamps * night));
  return material;
}

function coverings(): Record<"in" | "out", Record<string, THREE.Material>> {
  return {
    in: {
      gallery: inRoom(painted("#6d3529", 0.2)),
      "gallery-dark": inRoom(painted("#37343a", 0.2)),
      ceiling: inRoom(painted("#b9b2a4", 0.2)),
      facade: inRoom(painted("#c6c4be", 0.4)),
      "facade-sand": inRoom(painted("#6d3529", 0.2)),
      carving: inRoom(stone()),
      "teak-floor": inRoom(wood("#7a4f33", 1.1)),
      teak: inRoom(wood("#86634a", 1.1)),
      "teak-dark": inRoom(wood("#4d382c", 1.1)),
      deck: inRoom(wood("#6a5344", 1.3)),
      polished: inRoom(painted("#8b857a", 0.3)),
      terrazzo: inRoom(tiled(frame, 0.6, "#a3947d", 0.16, false)),
    },
    out: {
      facade: flooded(painted("#d2d0ca", 0.25)),
      "facade-lit": flooded(painted("#c3cdd0", 0.22)),
      "facade-sand": flooded(painted("#c4a27c", 0.3)),
      roof: clayRoof("#9a5038"),
    },
  };
}

/** Leaded glass: amber and yellow bars, with small red, green and blue pieces between them. */
function paintGlass(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const rows = 40;
  const step = h / rows;
  const across = [0, 0.13, 0.36, 0.64, 0.87, 1];
  const ambers = ["#e8a417", "#d98a10", "#f2bd35", "#c9760c", "#eeb024", "#f6d06a"];
  for (let i = 0; i < rows; i++) {
    for (let k = 0; k < 5; k++) {
      const edge = k === 0 || k === 4;
      const luck = (i * 7 + k * 13) % 29;
      ctx.fillStyle = edge && i % 5 === 0 ? "#a32013" : k === 2 && i % 8 === 2 ? "#b3231a" : luck === 3 ? "#2f6f9c" : luck === 11 ? "#3c7a48" : ambers[(i * 5 + k * 3) % 6]!;
      ctx.fillRect(across[k]! * w, i * step, (across[k + 1]! - across[k]!) * w, step);
    }
  }
  // Old glass is cloudy: lighter in the middle of a pane, brown towards the lead.
  const cloud = ctx.createLinearGradient(0, 0, w, 0);
  for (const [at, colour] of [[0, "rgba(70,30,0,0.6)"], [0.3, "rgba(90,40,0,0.12)"], [0.5, "rgba(255,235,170,0.22)"], [0.7, "rgba(90,40,0,0.12)"], [1, "rgba(70,30,0,0.6)"]] as const) cloud.addColorStop(at, colour);
  ctx.fillStyle = cloud;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#160d05";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i <= rows; i++) {
    ctx.moveTo(0, i * step);
    ctx.lineTo(w, i * step);
  }
  for (const x of across) {
    ctx.moveTo(x * w, 0);
    ctx.lineTo(x * w, h);
  }
  ctx.stroke();
  ctx.lineWidth = 7;
  ctx.strokeRect(0, 0, w, h);
  ctx.strokeRect(0, h / 2, w, 0);
}

function glassPanes() {
  const pieces = PANES.map(([x, y, z, width, height, facing]) => {
    const plane = new THREE.PlaneGeometry(width, height);
    const uv = plane.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * Math.max(0.25, Math.round(height / width) / 4));
    return plane.applyMatrix4(new THREE.Matrix4().makeRotationY(facing).setPosition(x, y, z));
  });
  const map = signCanvas(192, 1024, paintGlass);
  map.wrapT = THREE.RepeatWrapping;
  return new THREE.Mesh(mergeGeometries(pieces)!, lit(new THREE.MeshStandardMaterial({ map, emissiveMap: map, roughness: 0.25 }), "#ffd090", 0.95, 0.04));
}

/** Gold letters along the rim of the gong. */
function paintGong(ctx: CanvasRenderingContext2D, w: number) {
  ctx.clearRect(0, 0, w, w);
  ctx.translate(w / 2, w / 2);
  ctx.fillStyle = "#d9a13a";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const write = (text: string, radius: number, size: number, below: boolean) => {
    ctx.font = `800 ${size}px Georgia, serif`;
    const step = (size * 0.86) / radius;
    [...text].forEach((letter, i) => {
      const angle = (i - (text.length - 1) / 2) * step * (below ? -1 : 1);
      ctx.save();
      ctx.rotate(angle);
      ctx.fillText(letter, 0, below ? radius : -radius);
      ctx.restore();
    });
  };
  write(MUSEUM_NAME.toUpperCase(), w * 0.4, w * 0.082, false);
  write("KARANGLO MALANG", w * 0.4, w * 0.062, true);
  ctx.strokeStyle = "#8c6420";
  ctx.lineWidth = w * 0.004;
  for (const r of [0.475, 0.32]) {
    ctx.beginPath();
    ctx.arc(0, 0, w * r, 0, 7);
    ctx.stroke();
  }
}

/** One shadow puppet, drawn from the side, with holes cut into it. */
function shadowPuppet(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, way: number, stout: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s * way, s);
  ctx.beginPath();
  // Headdress curling back, long nose, slim neck, sloping shoulders, wide skirt.
  ctx.moveTo(26, -196);
  ctx.quadraticCurveTo(52, -188, 58, -178);
  ctx.quadraticCurveTo(40, -174, 32, -166);
  ctx.lineTo(16, -150);
  ctx.lineTo(38 + stout * 14, -134);
  ctx.quadraticCurveTo(46 + stout * 34, -96, 24 + stout * 24, -62);
  ctx.quadraticCurveTo(70 + stout * 22, -40, 62 + stout * 12, 40);
  ctx.lineTo(74, 60);
  ctx.lineTo(34, 60);
  ctx.quadraticCurveTo(30, 10, 0, -6);
  ctx.quadraticCurveTo(-22, 24, -30, 60);
  ctx.lineTo(-66, 60);
  ctx.quadraticCurveTo(-62, -8, -26 - stout * 20, -62);
  ctx.quadraticCurveTo(-50 - stout * 26, -100, -26 - stout * 8, -134);
  ctx.lineTo(-4, -150);
  ctx.quadraticCurveTo(-34, -160, -36, -190);
  ctx.quadraticCurveTo(-64, -206, -50, -238);
  ctx.quadraticCurveTo(-30, -252, -20, -232);
  ctx.quadraticCurveTo(-30, -226, -28, -216);
  ctx.quadraticCurveTo(0, -238, 26, -196);
  ctx.fill();
  // Thin arms with two joints.
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  for (const [ex, ey, hx, hy] of [[70, -76, 112, -118], [-58, -60, -34, -4]] as const) {
    ctx.beginPath();
    ctx.moveTo(ex > 0 ? 34 : -28, -128);
    ctx.lineTo(ex, ey);
    ctx.lineTo(hx, hy);
    ctx.stroke();
  }
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(112, -118);
  ctx.lineTo(80, 130);
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 150);
  ctx.stroke();
  // Light through the carving.
  ctx.fillStyle = "rgba(255, 196, 110, 0.85)";
  for (let i = 0; i < 46; i++) {
    const [px, py] = [((i * 37) % 86) - 44, ((i * 61) % 104) - 48];
    if (Math.abs(px) > 8 || py > -10) {
      ctx.beginPath();
      ctx.arc(px * (py < 0 ? 0.42 : 1), py, 2.3, 0, 7);
      ctx.fill();
    }
  }
  for (let i = 0; i < 9; i++) ctx.fillRect(-34 + i * 1.6, -230 + i * 7, 7, 2.2);
  ctx.beginPath();
  ctx.ellipse(22, -186, 5, 1.8, 0.2, 0, 7);
  ctx.fill();
  ctx.restore();
}

function paintScreen(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const glow = ctx.createRadialGradient(w / 2, h * 0.28, 20, w / 2, h * 0.4, w * 0.62);
  glow.addColorStop(0, "#fff0c4");
  glow.addColorStop(0.35, "#f3b862");
  glow.addColorStop(1, "#6e3614");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = ctx.strokeStyle = "rgba(28, 12, 4, 0.94)";
  // The mountain in the middle, then the two sides facing each other.
  ctx.beginPath();
  ctx.moveTo(w / 2, h * 0.08);
  ctx.bezierCurveTo(w * 0.53, h * 0.3, w * 0.585, h * 0.42, w * 0.572, h * 0.7);
  ctx.quadraticCurveTo(w * 0.57, h * 0.86, w * 0.545, h * 0.9);
  ctx.lineTo(w * 0.455, h * 0.9);
  ctx.quadraticCurveTo(w * 0.43, h * 0.86, w * 0.428, h * 0.7);
  ctx.bezierCurveTo(w * 0.415, h * 0.42, w * 0.47, h * 0.3, w / 2, h * 0.08);
  ctx.fill();
  ctx.save();
  ctx.strokeStyle = "rgba(255, 190, 100, 0.8)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w / 2, h * 0.84);
  ctx.lineTo(w / 2, h * 0.24);
  for (let k = 0; k < 7; k++) {
    for (const side of [-1, 1]) {
      const y = h * (0.72 - k * 0.07);
      ctx.moveTo(w / 2, y);
      ctx.quadraticCurveTo(w / 2 + side * (52 - k * 5), y - 6, w / 2 + side * (46 - k * 5), y - 30);
    }
  }
  ctx.stroke();
  ctx.restore();
  for (const [x, s, way, stout] of [[0.08, 0.92, 1, 0], [0.2, 1.08, 1, 0], [0.335, 1.24, 1, 0], [0.665, 1.42, -1, 1], [0.81, 1.2, -1, 1], [0.93, 1, -1, 0]] as const) {
    ctx.fillStyle = ctx.strokeStyle = "rgba(28, 12, 4, 0.94)";
    shadowPuppet(ctx, w * x, h * 0.82, s, way, stout);
  }
}

function paintSign(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.clearRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f3c25a";
  ctx.letterSpacing = "14px";
  ctx.font = `800 ${h * 0.62}px Georgia, serif`;
  ctx.fillText(MUSEUM_NAME.toUpperCase(), w / 2, h * 0.54, w * 0.96);
}

function paintDirectory(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#efe6d2";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#6a1f16";
  ctx.fillRect(0, 0, w, h * 0.2);
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f3d9a0";
  ctx.font = `800 ${h * 0.1}px ${SIGN_FONT}`;
  ctx.fillText(MUSEUM_NAME, w * 0.05, h * 0.105);
  FLOOR_NAMES.forEach((name, i) => {
    const y = h * (0.86 - i * 0.24);
    ctx.fillStyle = "#b8862c";
    ctx.beginPath();
    ctx.arc(w * 0.1, y, h * 0.075, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.font = `800 ${h * 0.1}px ${SIGN_FONT}`;
    ctx.fillText(String(i + 1), w * 0.1, y + 3);
    ctx.textAlign = "left";
    ctx.fillStyle = "#2a1a12";
    ctx.font = `700 ${h * 0.085}px ${SIGN_FONT}`;
    ctx.fillText(name, w * 0.18, y + 2, w * 0.6);
  });
  ctx.font = `700 ${h * 0.07}px ${SIGN_FONT}`;
  ctx.fillStyle = "#6a1f16";
  ctx.textAlign = "right";
  ctx.fillText("Stairs →", w * 0.95, h * 0.5);
}

const printed = (width: number, height: number, pixels: number, paint: Parameters<typeof signCanvas>[2], glow = 0, clear = false) => {
  const map = signCanvas(pixels, Math.round((pixels * height) / width), paint);
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.75, transparent: clear, depthWrite: !clear, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  if (glow) Object.assign(material, { emissive: new THREE.Color("#ffffff"), emissiveMap: map, emissiveIntensity: glow });
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
};

/** Small cards beside the pieces, readable from close by. */
const paintCard = (title: string) => (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  ctx.fillStyle = "#f0ead9";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#2a1a12";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 ${h * 0.34}px ${SIGN_FONT}`;
  ctx.fillText(title, w / 2, h * 0.52, w * 0.92);
};

const VISITORS: readonly (readonly [model: string, floor: number, x: number, z: number, facing: number])[] = [
  ["sari", 0, -4.4, -8.35, 0],
  ["dito", 0, 2.6, -8.2, 2.7],
  ["nadia", 1, -4.0, -4.4, 2.6],
  ["raka", 1, 2.9, -7.4, 1.9],
  ["yati", 1, -9.0, -5.6, 0.4],
  ["bima", 2, -4.6, -11.7, 3.3],
  ["kiki", 2, 1.9, -10.1, 2.75],
  ["slamet", 2, 5.2, -10.2, 3.3],
];
const CROWD: Onlooker[] = ([["raka", 0.2, 20.4, 3.3], ["nadia", 1.2, 20.2, 3.0], ["dito", 4.2, 21.4, 3.4], ["yati", -10.2, 13.4, -1.4], ["kiki", 15, 12.4, 1.4], ["slamet", -11.6, 18.8, 2.4], ["sari", -4.4, 15.2, 3.4], ["bima", -3.4, 21.6, 3.2]] as const).map(
  ([model, x, z, facing], i) => ({ x: MUSEUM.x + x, z: MUSEUM.z + z, facing, model, colour: ["#2a3340", "#7a3a30", "#cfc7b6", "#4a5138"][i % 4]! }),
);
const PLANTS = {
  cycad: [[-21.5, 3.4], [-15.4, 3], [12.4, 2.6], [17, 2.8], [21.5, 3], [-22.8, 26], [22, 28]].map(([x, z], i) => ({ x: MUSEUM.x + x!, z: MUSEUM.z + z!, facing: i, size: 1.1 })),
  bench: [[-23.6, 24], [-23.6, 30], [22, 24.5]].map(([x, z], i) => ({ x: MUSEUM.x + x!, z: MUSEUM.z + z!, facing: i < 2 ? Math.PI / 2 : Math.PI })),
  lamp: [[-7.6, 37], [6.4, 37], [-9.4, 26]].map(([x, z]) => ({ x: MUSEUM.x + x!, z: MUSEUM.z + z!, facing: 0 })),
};

export function Museum() {
  const models = useGLTF(MODELS, false, true);
  const trees = useTrees();
  const vehicles = useActorShapes(ACTOR_MODELS.vehicles);
  const figures = useTownsfolk();
  const gl = useThree((s) => s.gl);
  const world = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);

  const parts = useMemo(() => {
    const covers = coverings();
    const made = new Map<string, THREE.Material>();
    const materialOf = (from: THREE.MeshStandardMaterial, side: "in" | "out") => {
      const key = `${side} ${from.name}`;
      const known = made.get(key);
      if (known) return known;
      let material = covers[side][from.name];
      if (!material) {
        const plain = new THREE.MeshStandardMaterial({ color: from.color, roughness: from.roughness, metalness: Math.min(0.65, from.metalness) });
        if (from.name === "pane") Object.assign(plain, { transparent: true, opacity: 0.1, depthWrite: false, roughness: 0.04 });
        if (/leafy|cloth|steel|stall|bronze|lacquer|arch/.test(from.name)) plain.side = THREE.DoubleSide;
        if (from.name === "bulb") {
          plain.emissive.set("#ffd7a0");
          plain.emissiveIntensity = 3.4;
          if (side === "out") lit(plain, "#ffd09a", 5, 0.5);
        }
        if (from.name === "arch-lit") lit(plain, "#ff5a08", 1.5, 0.3);
        if (from.name === "white") lit(plain, "#cfeaff", 0.1);
        material = side === "in" ? inRoom(plain) : flooded(plain);
      }
      made.set(key, material);
      return material;
    };
    const floors: THREE.Object3D[] = [];
    PIECES.forEach((name, i) => {
      const piece = models[i]!.scene.clone(true);
      floors.push(piece);
      piece.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.material = materialOf(mesh.material as THREE.MeshStandardMaterial, name === "yard" ? "out" : "in");
        mesh.castShadow = !(mesh.material as THREE.Material).transparent;
        mesh.receiveShadow = true;
      });
    });
    const [yard, ...rooms] = floors as [THREE.Object3D, ...THREE.Object3D[]];
    const extras = [0, 1, 2, 3].map(() => new THREE.Group());
    const put = (group: number, mesh: THREE.Object3D, x: number, y: number, z: number, facing = 0) => {
      mesh.position.set(x, y, z);
      mesh.rotation.y = facing;
      extras[group]!.add(mesh);
    };
    const indoor = (mesh: THREE.Mesh) => {
      inRoom(mesh.material as THREE.MeshStandardMaterial);
      return mesh;
    };
    extras[0]!.add(glassPanes());
    const gong = printed(3.44, 3.44, 1024, paintGong, 0.5, true);
    put(0, gong, 9, 3.55, 18.06);
    put(0, printed(7.4, 0.8, 1536, paintSign, 0.9, true), -4.9, 5.75, 7.2);
    put(1, indoor(printed(2.34, 1.54, 1024, paintDirectory)), 1.4, 1.97, -9.82);
    put(3, indoor(printed(5.84, 2.05, 2048, paintScreen, 1.05)), 164.2, 1.83, -12.62);
    for (const { title, card, x } of EXHIBITS) {
      if (!card) continue;
      put(floorOf({ x, z: 0 }) + 1, indoor(printed(0.46, 0.115, 384, paintCard(title))), card.x - MUSEUM.x, card.y, card.z - MUSEUM.z, card.facing);
    }
    for (const [model, floor, x, z, facing] of VISITORS) {
      const figure = figures[model]!;
      const mesh = new THREE.Mesh(figure.near, inRoom(createFigureMaterial(figure)));
      mesh.castShadow = mesh.receiveShadow = true;
      put(floor + 1, mesh, floor * 80 + x, 0.12, z, facing);
    }
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 220).rotateX(-Math.PI / 2), flooded(surface("pavers", { metres: 2.4, finish: "diffuseColor.rgb *= vec3(0.62, 0.6, 0.6) * (0.7 + broad * 1.5);" })));
    ground.receiveShadow = true;
    put(0, ground, 0, 0, 60);
    for (const [x, z, high] of [[-30, 14, 9], [-31, 34, 10], [-14, 46, 8], [16, 47, 9], [30, 38, 10], [30, 14, 9], [15.4, 13.4, 4.6]] as const) {
      const copy = new THREE.Group();
      copy.add(new THREE.Mesh(trees["street-leaves"], leafMaterial("boughs")), new THREE.Mesh(trees["street-wood"], barkMaterial("street")));
      copy.scale.setScalar(high / 7.9);
      for (const mesh of copy.children) mesh.castShadow = true;
      put(0, copy, x, 0, z, x);
    }
    const paint = createActorMaterial();
    const angkot = new THREE.InstancedMesh(vehicles["angkot"]!, paint, 1);
    angkot.setMatrixAt(0, new THREE.Matrix4());
    angkot.setColorAt(0, new THREE.Color("#1d5fa6"));
    angkot.frustumCulled = false;
    angkot.castShadow = true;
    put(0, angkot, ANGKOT.x - MUSEUM.x, 0, ANGKOT.z - MUSEUM.z, ANGKOT.heading);
    return { yard, rooms, extras, gong };
  }, [...models, trees, vehicles, figures]);

  const frames = useRef(0);
  const compiled = useRef(false);
  useEffect(() => {
    // Everything is built behind the curtain, so nothing stutters on the first look.
    const done = () => (compiled.current = true);
    gl.compileAsync(world, camera).then(done, done);
    return () => useWorld.setState({ exhibit: null });
  }, [gl, world, camera, parts]);

  useFrame(() => {
    if (compiled.current && ++frames.current === 8) arrive();
    const { walker } = live;
    const floor = floorOf(walker);
    const { yard, rooms, extras } = parts;
    yard.visible = extras[0]!.visible = floor === 0;
    rooms.forEach((room, i) => (room.visible = extras[i + 1]!.visible = floor === i));
    const near = exhibitNear(walker);
    if (near !== useWorld.getState().exhibit) useWorld.setState({ exhibit: near });
  });

  return (
    <>
      <group position={[MUSEUM.x, CURB_HEIGHT, MUSEUM.z]}>
        {[parts.yard, ...parts.rooms, ...parts.extras].map((piece) => (
          <primitive key={piece.uuid} object={piece} />
        ))}
      </group>
      <Outdoors />
    </>
  );
}

/** Lamps, benches and people in the yard, hidden from upstairs. */
function Outdoors() {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    if (group.current) group.current.visible = floorOf(live.walker) === 0 && (!inGallery(live.walker) || live.walker.z > MUSEUM.z - 7);
  });
  return (
    <group ref={group}>
      <Furniture things={PLANTS} />
      <Onlookers people={CROWD} />
    </group>
  );
}
