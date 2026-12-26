// The barriers and signs that street.ts and barriers.ts place on and beside the road.
import { use, useMemo } from "react";
import * as THREE from "three";
import { BARRIER_STEP, WATER_BARRIERS } from "./barriers.ts";
import { createPath, CURB_HEIGHT } from "./layout.ts";
import { ShapeSet } from "./shapes.ts";
import { Solids } from "./solids.ts";
import type { RoadSign, SignKind } from "./street.ts";
import { signCanvas } from "./textures.ts";
import { cityFiles } from "./tiles.ts";

/** One barrier: a wide foot, a waist, and a panel of chevrons on either side. */
function barrierShape() {
  const s = new Solids().at({ x: 0, y: 0, z: 0, facing: 0 });
  // Half depth at each height, from the ground up.
  const profile = [[0.27, 0], [0.27, 0.2], [0.14, 0.42], [0.11, 0.88], [0.08, 0.95]] as const;
  const half = 0.76;
  const orange = "#ffffff";
  profile.slice(1).forEach(([d1, y1], i) => {
    const [d0, y0] = profile[i]!;
    s.face([[-half, y0, d0], [half, y0, d0], [half, y1, d1], [-half, y1, d1]], orange);
    s.face([[half, y0, -d0], [-half, y0, -d0], [-half, y1, -d1], [half, y1, -d1]], orange);
    s.face([[half, y0, d0], [half, y0, -d0], [half, y1, -d1], [half, y1, d1]], orange);
    s.face([[-half, y0, -d0], [-half, y0, d0], [-half, y1, d1], [-half, y1, -d1]], orange);
  });
  s.face([[-half, 0.95, 0.08], [half, 0.95, 0.08], [half, 0.95, -0.08], [-half, 0.95, -0.08]], orange);
  // Slots for a forklift, dark from far away.
  for (const x of [-0.34, 0.34]) for (const side of [1, -1]) s.face([[x - 0.12 * side, 0.03, 0.275 * side], [x + 0.12 * side, 0.03, 0.275 * side], [x + 0.12 * side, 0.12, 0.275 * side], [x - 0.12 * side, 0.12, 0.275 * side]], "#2a0c05");
  for (const side of [1, -1]) {
    const z = (y: number) => (0.14 - ((y - 0.42) / 0.46) * 0.03 + 0.006) * side;
    s.face([[-0.42 * side, 0.5, z(0.5)], [0.42 * side, 0.5, z(0.5)], [0.42 * side, 0.76, z(0.76)], [-0.42 * side, 0.76, z(0.76)]], "#0d0c0a");
    for (let k = 0; k < 5; k++) {
      const x = -0.37 + k * 0.155;
      const [low, mid, high] = [0.51, 0.63, 0.75].map((y) => [y, z(y) + 0.004 * side] as const);
      s.face([[x * side, low![0], low![1]], [(x + 0.08) * side, low![0], low![1]], [(x + 0.14) * side, mid![0], mid![1]], [(x + 0.06) * side, mid![0], mid![1]]], "#f0b21c");
      s.face([[(x + 0.06) * side, mid![0], mid![1]], [(x + 0.14) * side, mid![0], mid![1]], [(x + 0.08) * side, high![0], high![1]], [x * side, high![0], high![1]]], "#f0b21c");
    }
  }
  return s.build()[0]!;
}

function barriers() {
  const spots = WATER_BARRIERS.flatMap((line) => {
    const path = createPath([...line]);
    return Array.from({ length: Math.floor(path.length / BARRIER_STEP) }, (_, i) => path.at((i + 0.5) * BARRIER_STEP));
  });
  const mesh = new THREE.InstancedMesh(barrierShape(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), spots.length);
  const [turn, at, one] = [new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(1, 1, 1)];
  const matrix = new THREE.Matrix4();
  const colour = new THREE.Color();
  spots.forEach(({ x, z, heading }, i) => {
    // Pushed about a little, as they are in the street.
    const nudge = Math.sin(i * 12.9898) * 0.07;
    turn.setFromEuler(new THREE.Euler(0, heading + Math.PI / 2 + nudge, 0));
    mesh.setMatrixAt(i, matrix.compose(at.set(x + nudge, 0, z), turn, one));
    mesh.setColorAt(i, colour.set(i % 5 === 3 ? "#c8201c" : i % 3 === 1 ? "#e2431b" : "#ea4f1f"));
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

const KINDS: SignKind[] = ["one-way", "no-entry", "no-parking", "lights-ahead", "keep-left"];
const CELL = 256;
/** All plates on one sheet, drawn by hand after the Indonesian standard. */
const plates = () =>
  signCanvas(CELL * KINDS.length, CELL, (ctx, _, h) => {
    ctx.clearRect(0, 0, CELL * KINDS.length, h);
    const c = CELL / 2;
    const arrow = (wide: number, long: number) => {
      ctx.beginPath();
      ctx.moveTo(0, -long);
      for (const [x, y] of [[wide * 2.4, -long + wide * 2.8], [wide * 1.5, -long + wide * 3.4], [wide * 0.55, -long + wide * 2.1], [wide * 0.55, long], [-wide * 0.55, long], [-wide * 0.55, -long + wide * 2.1], [-wide * 1.5, -long + wide * 3.4], [-wide * 2.4, -long + wide * 2.8]] as const) ctx.lineTo(x, y);
      ctx.fill();
    };
    const board = (fill: string) => {
      ctx.fillStyle = "#e9edf0";
      ctx.fillRect(-c + 4, -c + 4, CELL - 8, CELL - 8);
      ctx.fillStyle = fill;
      ctx.fillRect(-c + 13, -c + 13, CELL - 26, CELL - 26);
    };
    const disc = (r: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    };
    KINDS.forEach((kind, i) => {
      ctx.save();
      ctx.translate(i * CELL + c, h / 2);
      if (kind === "one-way" || kind === "keep-left") {
        board("#0b4ea8");
        ctx.fillStyle = "#f4f7f9";
        if (kind === "keep-left") ctx.rotate((-3 * Math.PI) / 4);
        arrow(26, 92);
      } else if (kind === "no-entry") {
        disc(122, "#e9edf0");
        disc(114, "#c4161c");
        ctx.fillStyle = "#f4f7f9";
        ctx.fillRect(-80, -20, 160, 40);
      } else if (kind === "no-parking") {
        disc(122, "#c4161c");
        disc(96, "#f1f3f2");
        ctx.fillStyle = "#14181a";
        ctx.font = "800 150px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("P", 4, 8);
        ctx.strokeStyle = "#c4161c";
        ctx.lineWidth = 22;
        ctx.beginPath();
        ctx.moveTo(-76, -76);
        ctx.lineTo(76, 76);
        ctx.stroke();
      } else {
        ctx.rotate(Math.PI / 4);
        const w = 86;
        ctx.fillStyle = "#16140f";
        ctx.fillRect(-w - 2, -w - 2, w * 2 + 4, w * 2 + 4);
        ctx.fillStyle = "#eab01e";
        ctx.fillRect(-w + 6, -w + 6, w * 2 - 12, w * 2 - 12);
        ctx.rotate(-Math.PI / 4);
        ctx.fillStyle = "#16140f";
        ctx.fillRect(-27, -64, 54, 128);
        for (const [y, colour] of [[-41, "#d4261d"], [0, "#f0b21c"], [41, "#1d9b50"]] as const) {
          ctx.fillStyle = colour;
          ctx.beginPath();
          ctx.arc(0, y, 16, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    });
  });

function signs(planned: readonly RoadSign[]) {
  const metal = new ShapeSet();
  const [positions, uvs]: [number[], number[]] = [[], []];
  const point = new THREE.Vector3();
  for (const { x, z, facing, kind, up } of planned) {
    const low = up < 1;
    const half = low ? 0.4 : kind === "lights-ahead" ? 0.42 : 0.3;
    const frame = new THREE.Matrix4().makeRotationY(facing).setPosition(x, low ? 0 : CURB_HEIGHT, z);
    const post = new ShapeSet(frame);
    if (low) {
      // A sandwich board on the asphalt.
      post.box([half * 2 + 0.1, 1.06, 0.04], { at: [0, 0.55, -0.02], colour: "#c9501d" });
      post.box([half * 2 + 0.1, 0.06, 0.5], { at: [0, 0.03, -0.2], colour: "#3a3b3b" });
    } else {
      post.cylinder(0.03, 0.03, up + half, { at: [0, (up + half) / 2, -0.035], colour: "#8b8f90" }, 8);
      post.box([half * 0.9, half * 0.9, 0.012], { at: [0, up, -0.008], colour: "#74797b" });
    }
    metal.include(post);
    const cell = KINDS.indexOf(kind);
    const [u0, u1] = [cell / KINDS.length, (cell + 1) / KINDS.length];
    for (const [px, py, u, v] of [[-1, -1, u0, 0], [1, -1, u1, 0], [1, 1, u1, 1], [-1, -1, u0, 0], [1, 1, u1, 1], [-1, 1, u0, 1]] as const) {
      point.set(px * half, up + py * half, 0.012).applyMatrix4(frame);
      positions.push(point.x, point.y, point.z);
      uvs.push(u, v);
    }
  }
  const faces = new THREE.BufferGeometry();
  faces.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  faces.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  faces.computeVertexNormals();
  return { metal: metal.build(), faces };
}

export function RoadThings() {
  const { street } = use(cityFiles());
  const { row, metal, faces, materials } = useMemo(
    () => ({
      row: barriers(),
      ...signs(street.signs),
      materials: {
        metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 }),
        // Road signs throw light back, so they stay readable at night. Both sides show; the back is behind a grey plate.
        plate: new THREE.MeshStandardMaterial({ map: plates(), roughness: 0.45, alphaTest: 0.5, side: THREE.DoubleSide }),
      },
    }),
    [street],
  );
  return (
    <>
      <primitive object={row} />
      <mesh geometry={metal} material={materials.metal} castShadow />
      <mesh geometry={faces} material={materials.plate} />
    </>
  );
}
