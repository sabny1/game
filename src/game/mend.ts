// Shirts were cut out of one lump of cloth and body, and where a sleeve touched the side of
// the shirt a hole was left. The arm hid it, until the arms began to swing.
import * as THREE from "three";

type Spots = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
/** One number for a place, to a tenth of a millimetre: corners in the same place have the same one. For things within four metres. */
export const placeKey = (of: Spots, i: number) => ((Math.round(of.getX(i) * 1e4) + 40_000) * 80_001 + Math.round(of.getY(i) * 1e4) + 40_000) * 80_001 + Math.round(of.getZ(i) * 1e4) + 40_000;

/** Closes the hole beside each sleeve. Leaves the hem, the neck and the sleeves open. */
export function mend(shape: THREE.BufferGeometry): THREE.BufferGeometry {
  const { index } = shape;
  const names = ["position", "normal", "uv", "rig"] as const;
  if (!index || names.some((name) => !shape.hasAttribute(name))) return shape;
  const [spots, rig] = [shape.getAttribute("position"), shape.getAttribute("rig")];
  // Corners that differ only in their place on the picture are one corner of the cloth.
  const known = new Map<number, number>();
  const one = Array.from({ length: spots.count }, (_, i) => {
    const key = placeKey(spots, i);
    const first = known.get(key);
    if (first === undefined) known.set(key, i);
    return first ?? i;
  });
  // An edge that no other triangle runs along in the opposite direction is a rim.
  const edges = new Set<number>();
  const code = (a: number, b: number) => a * spots.count + b;
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [one[index.getX(i)]!, one[index.getX(i + 1)]!, one[index.getX(i + 2)]!];
    edges.add(code(a, b)).add(code(b, c)).add(code(c, a));
  }
  const next = new Map<number, number>();
  for (const edge of edges) {
    const [a, b] = [Math.floor(edge / spots.count), edge % spots.count];
    if (a !== b && !edges.has(code(b, a))) next.set(a, b);
  }
  const caps: number[][] = [];
  const seen = new Set<number>();
  for (const start of next.keys()) {
    const rim: number[] = [];
    for (let at: number | undefined = start; at !== undefined && !seen.has(at); at = next.get(at)) {
      seen.add(at);
      rim.push(at);
    }
    const onArm = rim.map((i) => rig.getX(i) > 0.3);
    // Part sleeve, part side of the shirt: only that rim runs round such a hole.
    const [first, sleeve] = [rim.findIndex((_, k) => !onArm[k] && onArm[(k + rim.length - 1) % rim.length]), onArm.filter(Boolean).length];
    if (first < 0 || sleeve < 3 || rim.length - sleeve < 5 || rim.length > 120) continue;
    const side: number[] = [];
    for (let k = first; !onArm[k % rim.length] && side.length < rim.length; k++) side.push(rim[k % rim.length]!);
    if (side.length >= 5) caps.push(side);
  }
  if (!caps.length) return shape;

  const more = { position: [] as number[], normal: [] as number[], uv: [] as number[], rig: [] as number[] };
  const corners: number[] = [];
  let count = spots.count;
  for (const side of caps) {
    // All of it takes its colour from one plain spot, below the hole.
    const plain = side.reduce((low, i) => (spots.getY(i) < spots.getY(low) ? i : low));
    const [middle, out] = [new THREE.Vector3(), new THREE.Vector3()];
    const v = new THREE.Vector3();
    for (const i of side) {
      middle.add(v.fromBufferAttribute(spots, i));
      out.add(v.fromBufferAttribute(shape.getAttribute("normal"), i));
    }
    middle.divideScalar(side.length);
    out.y = 0;
    out.normalize();
    const add = (at: THREE.Vector3) => {
      more.position.push(at.x, at.y, at.z);
      more.normal.push(out.x, out.y, out.z);
      more.uv.push(shape.getAttribute("uv").getX(plain), shape.getAttribute("uv").getY(plain));
      more.rig.push(0, rig.getY(plain));
      return count++;
    };
    const centre = add(middle);
    const ring = side.map((i) => add(v.fromBufferAttribute(spots, i)));
    ring.forEach((corner, k) => corners.push(ring[(k + 1) % ring.length]!, corner, centre));
  }
  for (const name of names) {
    const old = shape.getAttribute(name);
    const all = new Float32Array(count * old.itemSize);
    for (let i = 0; i < old.count; i++) for (let k = 0; k < old.itemSize; k++) all[i * old.itemSize + k] = old.getComponent(i, k);
    all.set(more[name], old.count * old.itemSize);
    shape.setAttribute(name, new THREE.BufferAttribute(all, old.itemSize));
  }
  shape.setIndex([...index.array, ...corners]);
  return shape;
}
