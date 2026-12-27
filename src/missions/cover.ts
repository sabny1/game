// The cover on the old car.
// Nobody drags a cover off a car: they lay its sides on the roof and roll it up from the tail.
// Everything here is in the metres of the car with its nose along +z.

import * as THREE from "three";

const CLOTH = { wide: 3.5, long: 6.1 };
export const [ACROSS, ALONG] = [44, 84];
/** Squares of the height map, and where it starts. */
const [CELL, SX, SZ] = [0.07, 36, 78];
const [OX, OZ] = [-(SX * CELL) / 2, -(SZ * CELL) / 2];

export interface Drape {
  /** Of the cloth that lies on the car, and how far the car goes to the side there. */
  top(x: number, z: number): number;
  half(z: number): number;
  tail: number;
  nose: number;
}
/** What a cloth over this shape looks like: it touches the high places and hangs between them. */
export function createDrape(shape: THREE.BufferGeometry): Drape {
  const at = shape.getAttribute("position");
  const index = shape.index;
  const car = new Float32Array(SX * SZ);
  const count = index ? index.count : at.count;
  const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
  for (let i = 0; i < count; i += 3) {
    p.forEach((v, k) => v.fromBufferAttribute(at, index ? index.getX(i + k) : i + k));
    // Points all over the triangle, close enough together for the squares.
    const steps = Math.min(24, Math.ceil(Math.max(p[0].distanceTo(p[1]), p[1].distanceTo(p[2]), p[2].distanceTo(p[0])) / (CELL * 0.7)) + 1);
    for (let a = 0; a <= steps; a++)
      for (let b = 0; b <= steps - a; b++) {
        const [u, v] = [a / steps, b / steps];
        const w = 1 - u - v;
        const x = -(p[0].x * w + p[1].x * u + p[2].x * v);
        const z = -(p[0].z * w + p[1].z * u + p[2].z * v);
        const [cx, cz] = [Math.floor((x - OX) / CELL), Math.floor((z - OZ) / CELL)];
        if (cx < 0 || cz < 0 || cx >= SX || cz >= SZ) continue;
        const k = cz * SX + cx;
        car[k] = Math.max(car[k]!, p[0].y * w + p[1].y * u + p[2].y * v);
      }
  }
  // Mirrors poke out; cloth goes over them in a wide bow, so widths are those of the body.
  const halves = Array.from({ length: SZ }, (_, cz) => {
    let wide = 0;
    for (let cx = 0; cx < SX; cx++) if (car[cz * SX + cx]! > 0.35) wide = Math.max(wide, Math.abs(OX + (cx + 0.5) * CELL));
    return wide;
  });
  // Cloth has a thickness: mirrors and wipers do not come through between two of its threads.
  const bare = car.slice();
  for (let cz = 0; cz < SZ; cz++)
    for (let cx = 0; cx < SX; cx++)
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          const [nx, nz] = [cx + dx, cz + dz];
          if (nx >= 0 && nz >= 0 && nx < SX && nz < SZ) car[cz * SX + cx] = Math.max(car[cz * SX + cx]!, bare[nz * SX + nx]!);
        }
  const cloth = car.slice();
  const next = cloth.slice();
  for (let round = 0; round < 260; round++) {
    for (let cz = 0; cz < SZ; cz++)
      for (let cx = 0; cx < SX; cx++) {
        const k = cz * SX + cx;
        const wide = halves[cz]!;
        if (Math.abs(OX + (cx + 0.5) * CELL) > wide + 0.01) continue;
        const near = (dx: number, dz: number) => {
          const [nx, nz] = [Math.max(0, Math.min(SX - 1, cx + dx)), Math.max(0, Math.min(SZ - 1, cz + dz))];
          return Math.abs(OX + (nx + 0.5) * CELL) > halves[nz]! + 0.01 ? cloth[k]! : cloth[nz * SX + nx]!;
        };
        next[k] = Math.max(car[k]!, (near(1, 0) + near(-1, 0) + near(0, 1) + near(0, -1)) / 4 - 0.0009);
      }
    cloth.set(next);
  }
  const [first, last] = [halves.findIndex((w) => w > 0.4), halves.length - 1 - [...halves].reverse().findIndex((w) => w > 0.4)];
  const [tail, nose] = [OZ + first * CELL, OZ + (last + 1) * CELL];
  const half = (z: number) => {
    const f = Math.max(first, Math.min(last, (z - OZ) / CELL - 0.5));
    const k = Math.floor(f);
    return halves[k]! + ((halves[Math.min(last, k + 1)]! || halves[k]!) - halves[k]!) * (f - k);
  };
  return {
    tail, nose, half,
    top(x, z) {
      const wide = half(z) - CELL;
      const fx = Math.max(-wide, Math.min(wide, x));
      const [gx, gz] = [(fx - OX) / CELL - 0.5, Math.max(first + 0.5, Math.min(last - 0.5, (z - OZ) / CELL - 0.5))];
      const [ix, iz] = [Math.floor(gx), Math.floor(gz)];
      const [u, v] = [gx - ix, gz - iz];
      const c = (a: number, b: number) => cloth[Math.min(SZ - 1, iz + b) * SX + Math.min(SX - 1, ix + a)]!;
      return c(0, 0) * (1 - u) * (1 - v) + c(1, 0) * u * (1 - v) + c(0, 1) * (1 - u) * v + c(1, 1) * u * v;
    },
  };
}

/** How often each hand goes over the roll on its way from the tail to past the bonnet. */
const REACHES = 3;
/** Of each reach, how much the hand lies on the cloth. The rest it is in the air, on its way back. */
const ON = 0.64;
/** The roll. `u` is how much of the time has gone. Steady hands, but no two reaches take the same time. */
export function rollAt(u: number) {
  const s = Math.max(0, Math.min(1, u));
  const reach = REACHES * s + 0.1 * Math.sin(s * 7.3) + 0.045 * Math.sin(s * 17.1 + 1);
  // It starts heavy, and goes a little faster each time a hand lands behind it.
  const way = s - 0.07 * Math.sin(s * Math.PI) * (1 - s) - Math.sin(reach * Math.PI * 4 + 0.6) * 0.008 * Math.sin(s * Math.PI);
  return { z: -2.02 + 3.95 * way, turn: way * 24, thick: Math.sqrt(0.09 ** 2 + s * 0.2 ** 2), reach };
}
export interface Grasp {
  /** Round the roll, in radians: 0 is on top of it, more is towards the nose of the car. */
  round: number;
  /** Metres off the cloth. */
  off: number;
  /** 1 while it holds the cloth. */
  holds: number;
}
/** Where a hand is on the roll: it lands behind, goes over the top with the cloth, lets go in front, and swings back. */
export function graspAt(reach: number, i: 0 | 1): Grasp {
  // Not quite in turns: the left one is a bit late.
  const all = reach + 0.2 + i * 0.46;
  const [n, p] = [Math.floor(all), all - Math.floor(all)];
  // One reach goes further than the next.
  const far = (k: number) => 0.88 + 0.12 * Math.sin(k * 2.7 + i * 1.9);
  const [back, front] = [-0.9 * far(n), 0.67 * far(n + 5)];
  if (p < ON) return { round: back + (front - back) * (p / ON), off: 0, holds: 1 };
  const w = (p - ON) / (1 - ON);
  const next = -0.9 * far(n + 1);
  // Leaves and lands as fast as the cloth goes, so nothing jerks.
  const [leave, land] = [((front - back) / ON) * (1 - ON), ((0.67 * far(n + 6) - next) / ON) * (1 - ON)];
  const [w2, w3] = [w * w, w * w * w];
  const round = (2 * w3 - 3 * w2 + 1) * front + (w3 - 2 * w2 + w) * leave + (3 * w2 - 2 * w3) * next + (w3 - w2) * land;
  const up = Math.sin(Math.PI * w ** 0.85) ** 2;
  return { round, off: up * (0.032 + 0.014 * far(n + 3)), holds: 1 - up };
}

const shade = (fold: number) => 0.86 + Math.max(-1, Math.min(1, fold)) * 0.14;
/** Lays the cloth that is not rolled up yet over the car, from the roll at `from` to the hem at the nose. */
export function layCover(drape: Drape, at: THREE.BufferAttribute, colour: THREE.BufferAttribute, from: number | null, time: number) {
  const back = from ?? -CLOTH.long / 2;
  let i = 0;
  for (let k = 0; k <= ALONG; k++) {
    const v = k / ALONG;
    const s = back + (CLOTH.long / 2 - back) * v;
    // Close to the roll its sides are already up on the roof.
    const ahead = from === null ? 1 : THREE.MathUtils.smoothstep(s - back, 0.05, 1.25);
    for (let j = 0; j <= ACROSS; j++) {
      const u = (j / ACROSS - 0.5) * CLOTH.wide;
      const [side, end] = [Math.sign(u), Math.sign(s)];
      const z = Math.max(drape.tail + 0.03, Math.min(drape.nose - 0.03, s));
      const wide = drape.half(z);
      const pull = 0.62 + 0.38 * ahead;
      const over = Math.max(0, Math.abs(u) - wide) * (0.1 + 0.9 * ahead);
      const beyond = Math.max(0, Math.abs(s) - Math.abs(z));
      const flat = Math.max(-wide, Math.min(wide, u)) * (over > 0 ? 1 : ahead < 1 ? pull + (1 - pull) * (Math.abs(u) / wide) ** 2 : 1);
      const lies = drape.top(flat, z);
      // It hangs as far as it is long, and what is left lies on the floor.
      const down = Math.hypot(over, beyond);
      const drop = Math.min(down, lies - 0.025);
      const spare = down - drop;
      const hangs = THREE.MathUtils.smoothstep(down, 0.02, 0.45);
      const ripple = Math.sin(s * 8.3 + side * 1.7) * 0.55 + Math.sin(s * 15.1 + side) * 0.3 + Math.sin(u * 7.7 + 0.6) * 0.45 * (beyond > 0 ? 1 : 0);
      const crease = (1 - 2 * Math.abs(Math.sin(u * 2.4 + s * 3.7 + Math.sin(s * 2.1) * 1.3)) ** 0.5) * 0.55 + Math.sin(s * 9.1 - u * 6.4) * 0.3 + Math.sin(u * 12 + s * 1.2) * (1 - ahead) * 0.9;
      const swing = from === null ? 0 : Math.sin(time * 5.2 + s * 3) * 0.012 * hangs * (1 - ahead * 0.6);
      // Bumpers stand out further than what lies above them.
      const bumper = 0.17 * THREE.MathUtils.smoothstep(beyond, 0.0, 0.3);
      const out = 0.022 + bumper + hangs * (0.05 + ripple * 0.042) + spare * 0.7 + swing;
      const share = down > 1e-4 ? [over / down, beyond / down] : [0, 0];
      at.setXYZ(i, flat + side * out * share[0]!, Math.max(0.012 + (spare > 0 ? 0.012 * (1 + ripple) : 0), lies + 0.03 + 0.035 * THREE.MathUtils.smoothstep(Math.abs(s), 1.5, 2.1) + crease * 0.011 * (1 - hangs) + (1 - ahead) * 0.02 - drop), z + end * out * share[1]!);
      const light = shade(hangs > 0.1 ? ripple * 1.2 : crease);
      colour.setXYZ(i++, light, light, light);
    }
  }
  at.needsUpdate = colour.needsUpdate = true;
}

/** How thick the roll is there: few deep creases that run askew round it, and the edges of the layers in between. */
function swell(x: number, a: number, turn: number, thick: number): [number, number] {
  // The part of it that is on the ground side turns against the way it goes.
  const on = a + turn * 0.55;
  const askew = Math.sin(on * 2 + x * 9 + Math.sin(x * 5) * 1.4);
  const fold = (1 - 2 * Math.abs(askew) ** 0.6) * 0.6 + Math.sin(on * 5 - x * 6.5) * 0.3 + Math.sin(x * 23 + on * 3) * 0.22;
  return [thick * (1 + fold * 0.13), fold];
}
export type Roll = ReturnType<typeof rollAt>;
/** How far a point is from the cloth that somebody rolls up: less than nothing is inside it. */
export function clearOf(drape: Pick<Drape, "top">, { z, turn, thick }: Roll, p: { x: number; y: number; z: number }) {
  // In front of the roll the rest of the cover still lies on the car.
  const flat = p.z > z ? p.y - drape.top(p.x, p.z) - 0.045 : Infinity;
  const u = p.x / (1.72 + thick * 0.5);
  if (Math.abs(u) > 0.5) return flat;
  const end = THREE.MathUtils.smoothstep(Math.abs(u), 0.4, 0.5);
  const up = (p.y - (drape.top(p.x, z) - end * 0.03 + 0.02 + thick * 0.86)) / 0.86;
  const on = (p.z - z - Math.sin(p.x * 2.3) * 0.02) / 1.08;
  return Math.min(flat, (Math.hypot(up, on) - swell(p.x, Math.atan2(on, -up), turn, thick)[0] * (1 - end * 0.3)) * 0.95);
}

export const [ROUND, WIDTH] = [30, 72];
/** The roll itself: cloth round cloth, never quite even, bent over the car, with loose ends. */
export function layRoll(drape: Drape, at: THREE.BufferAttribute, colour: THREE.BufferAttribute, z: number, turn: number, thick: number) {
  let i = 0;
  for (let k = 0; k <= WIDTH; k++) {
    const u = k / WIDTH - 0.5;
    // The last ring is the middle of the end, sunk in a little and dark, as between layers.
    const middle = k === 0 || k === WIDTH;
    const x = u * (1.72 + thick * 0.5) * (middle ? 0.965 : 1);
    const end = THREE.MathUtils.smoothstep(Math.abs(u), 0.4, 0.5);
    const lies = drape.top(x, z) - end * 0.03;
    for (let j = 0; j <= ROUND; j++) {
      const a = (j / ROUND) * Math.PI * 2;
      const [round, fold] = swell(x, a, turn, thick);
      const r = round * (middle ? 0.12 : 1 - end * 0.3);
      // Its own weight makes it lower than wide.
      at.setXYZ(i, x, lies + 0.02 + thick * 0.86 - Math.cos(a) * r * 0.86, z + Math.sin(a) * r * 1.08 + Math.sin(x * 2.3) * 0.02);
      const light = shade(fold * 1.4) * (middle ? 0.4 : 1);
      colour.setXYZ(i++, light, light, light);
    }
  }
  at.needsUpdate = colour.needsUpdate = true;
}

export function clothOf(across: number, along: number) {
  const shape = new THREE.PlaneGeometry(1, 1, across, along);
  shape.setAttribute("color", new THREE.BufferAttribute(new Float32Array(shape.getAttribute("position").count * 3).fill(1), 3));
  return shape;
}

