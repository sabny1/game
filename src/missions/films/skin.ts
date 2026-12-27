// How high a car is under every point, so that a palm lies on its bonnet and not in it or over it.
import type * as THREE from "three";

const [CELL, SX, SZ] = [0.02, 120, 250];
/** The height above the wheels in the metres of the car, which looks along -z; 0 where there is no car. */
export type Skin = (x: number, z: number) => number;

const made = new WeakMap<THREE.BufferGeometry, Skin>();
export function skinOf(shape: THREE.BufferGeometry): Skin {
  const kept = made.get(shape);
  if (kept) return kept;
  const [at, index] = [shape.getAttribute("position"), shape.index];
  const high = new Float32Array(SX * SZ);
  const count = index ? index.count : at.count;
  const p = new Float64Array(9);
  for (let i = 0; i < count; i += 3) {
    for (let k = 0; k < 3; k++) {
      const n = index ? index.getX(i + k) : i + k;
      p[k * 3] = at.getX(n) / CELL + SX / 2;
      p[k * 3 + 1] = at.getY(n);
      p[k * 3 + 2] = at.getZ(n) / CELL + SZ / 2;
    }
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = p as unknown as [number, number, number, number, number, number, number, number, number];
    const whole = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(whole) < 1e-9) continue;
    const [x0, x1] = [Math.max(0, Math.ceil(Math.min(ax, bx, cx))), Math.min(SX - 1, Math.floor(Math.max(ax, bx, cx)))];
    const [z0, z1] = [Math.max(0, Math.ceil(Math.min(az, bz, cz))), Math.min(SZ - 1, Math.floor(Math.max(az, bz, cz)))];
    for (let z = z0; z <= z1; z++)
      for (let x = x0; x <= x1; x++) {
        const v = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / whole;
        const w = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / whole;
        if (v < -1e-6 || w < -1e-6 || v + w > 1 + 1e-6) continue;
        const y = ay + (by - ay) * v + (cy - ay) * w;
        if (y > high[z * SX + x]!) high[z * SX + x] = y;
      }
  }
  // Seams and vents are too narrow for a finger: whatever is less than 10 cm wide counts as closed.
  const widest = (from: Float32Array, pick: (a: number, b: number) => number) => {
    let now = from;
    for (const step of [1, SX]) {
      const next = now.slice();
      for (let i = 0; i < next.length; i++) for (let d = -2; d <= 2; d++) next[i] = pick(next[i]!, now[Math.max(0, Math.min(now.length - 1, i + d * step))]!);
      now = next;
    }
    return now;
  };
  high.set(widest(widest(high, Math.max), Math.min));
  const skin: Skin = (x, z) => {
    const [u, w] = [x / CELL + SX / 2, z / CELL + SZ / 2];
    const [i, k] = [Math.floor(u), Math.floor(w)];
    if (i < 0 || k < 0 || i >= SX - 1 || k >= SZ - 1) return 0;
    const [a, b] = [u - i, w - k];
    return (high[k * SX + i]! * (1 - a) + high[k * SX + i + 1]! * a) * (1 - b) + (high[(k + 1) * SX + i]! * (1 - a) + high[(k + 1) * SX + i + 1]! * a) * b;
  };
  made.set(shape, skin);
  return skin;
}
