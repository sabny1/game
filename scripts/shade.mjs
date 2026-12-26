// How open to the sky every corner of a model is, worked out once with rays. Large
// triangles are split first, so shade can gather under a canopy or along the pavement.
import { Worker } from "node:worker_threads";
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";

/** Splits triangles until no side is longer than `most` metres. Corners are lists of `size` numbers. */
export function split(corners, size, most) {
  const done = [];
  const todo = [];
  for (let i = 0; i < corners.length; i += size * 3) todo.push([0, 1, 2].map((k) => corners.slice(i + k * size, i + (k + 1) * size)));
  while (todo.length) {
    const t = todo.pop();
    const long = [0, 1, 2].map((k) => Math.hypot(...[0, 1, 2].map((c) => t[k][c] - t[(k + 1) % 3][c])));
    const k = long.indexOf(Math.max(...long));
    // Strips are too narrow to show shade across them.
    const p = 0.5 * (long[0] + long[1] + long[2]);
    const across = (2 * Math.sqrt(Math.max(0, p * (p - long[0]) * (p - long[1]) * (p - long[2])))) / long[k];
    if (long[k] <= most || (across < 0.45 && long[k] < 9)) {
      done.push(...t[0], ...t[1], ...t[2]);
      continue;
    }
    const [a, b, c] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]];
    const m = a.map((v, i) => (v + b[i]) / 2);
    todo.push([a, m, c], [m, b, c]);
  }
  return done;
}

const RAYS = 36;
const REACH = 4.5;
/** Rays spread over a half ball, thickest around its top. */
const spread = Array.from({ length: RAYS }, (_, i) => {
  const [u, turn] = [(i + 0.5) / RAYS, i * 2.399963];
  return [Math.sqrt(u) * Math.cos(turn), Math.sqrt(u) * Math.sin(turn), Math.sqrt(1 - u)];
});

/** `solid`: corner positions of everything that throws shade, three numbers each. */
export function createShade(solid) {
  const geometry = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(Float32Array.from(solid), 3));
  const tree = new MeshBVH(geometry, { maxLeafSize: 6 });
  const ray = new THREE.Ray();
  const known = new Map();
  /** 0: under the open sky. 1: shut in on all sides. */
  return (x, y, z, nx, ny, nz) => {
    const key = `${Math.round(x * 50)},${Math.round(y * 50)},${Math.round(z * 50)},${Math.round(nx * 4)},${Math.round(ny * 4)},${Math.round(nz * 4)}`;
    const before = known.get(key);
    if (before !== undefined) return before;
    const [ux, uy, uz] = Math.abs(ny) < 0.9 ? norm(nz, 0, -nx) : norm(0, -nz, ny);
    const [vx, vy, vz] = [ny * uz - nz * uy, nz * ux - nx * uz, nx * uy - ny * ux];
    // Corners always lie in a fold. Seen from a step in front, they speak for the whole panel.
    ray.origin.set(x + nx * 0.02, y + ny * 0.02, z + nz * 0.02);
    ray.direction.set(nx, ny, nz);
    const ahead = tree.raycastFirst(ray, THREE.DoubleSide, 0.001, 0.8);
    const step = Math.min(0.35, ahead ? ahead.distance * 0.45 : 0.35);
    ray.origin.set(x + nx * step, y + ny * step, z + nz * step);
    let closed = 0;
    for (const [a, b, c] of spread) {
      ray.direction.set(ux * a + vx * b + nx * c, uy * a + vy * b + ny * c, uz * a + vz * b + nz * c);
      const hit = tree.raycastFirst(ray, THREE.DoubleSide, 0, REACH);
      const far = hit ? hit.distance : Infinity;
      // The ground gives back part of the light that falls on it.
      const down = ray.direction.y < -0.01 ? Math.max(0, ray.origin.y / -ray.direction.y) : Infinity;
      if (far <= down) closed += far < REACH ? 1 - far / REACH : 0;
      else closed += 0.4 * Math.max(0, 1 - down / 0.9);
    }
    const value = closed / RAYS;
    known.set(key, value);
    return value;
  };
}
function norm(x, y, z) {
  const long = Math.hypot(x, y, z) || 1;
  return [x / long, y / long, z / long];
}

/** The same for many corners (place and direction, six numbers each), on several processor cores. */
export async function shadeAll(solid, spots, hands = 5) {
  const count = spots.length / 6;
  const [corners, out] = [Float32Array.from(solid), new Float32Array(count)];
  // Neighbours in the list are neighbours in town, so each core gets a stretch of its own.
  const each = Math.ceil(count / hands);
  await Promise.all(Array.from({ length: hands }, (_, i) => new Promise((done, fail) => {
    const worker = new Worker(new URL("./shade.worker.mjs", import.meta.url), { workerData: { solid: corners, spots: spots.slice(i * each * 6, (i + 1) * each * 6) } });
    worker.once("message", (part) => (out.set(part, i * each), done()));
    worker.once("error", fail);
  })));
  return out;
}
