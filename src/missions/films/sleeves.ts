// Sleeves of their own.
// In the streets a shirt is one bag round the body and both arms, which is enough for arms that hang.
// In a scene they are raised, and half of each sleeve stayed behind on the ribs. So the bag is cut open
// from the armpit down, and what was cut gets its missing side: the ribs of the shirt, and the inside of the sleeve.

import * as THREE from "three";
import { BONES, REST } from "../../game/body.ts";
import { placeKey } from "../../game/mend.ts";
import { WRIST } from "./hands.ts";

/** Where the cut begins, and where a shirt is whole again: under short sleeves, and under long ones. */
const [ARMPIT, SHORT, LONG] = [1.315, 0.95, 0.835];
const [ROW, ACROSS] = [0.02, 10];
const { lerp, smoothstep } = THREE.MathUtils;

const line = [REST[BONES.indexOf("upperArmR")]!, REST[BONES.indexOf("foreArmR")]!, WRIST] as const;
/** The middle of an arm that hangs, at this height. */
function armAt(y: number) {
  const [a, b] = y > line[1][1] ? [line[0], line[1]] : [line[1], line[2]];
  const u = (y - a[1]) / (b[1] - a[1]);
  return { x: lerp(a[0], b[0], u), z: lerp(a[2], b[2], u) };
}
const cutAt = (y: number) => armAt(y).x - 0.047;

/** One corner: place 0 to 2, normal 3 to 5, picture 6 and 7, arm 8, and the rest as it was. */
type Corner = number[];
const between = (a: Corner, b: Corner, u: number) => {
  const made: Corner = new Array(a.length);
  for (let i = 0; i < a.length; i++) made[i] = lerp(a[i]!, b[i]!, u);
  return made;
};
/** Where a polygon crosses this height. */
function across(poly: Corner[], y: number): [Corner, Corner] | null {
  const line: Corner[] = [];
  poly.forEach((a, k) => {
    const b = poly[(k + 1) % poly.length]!;
    if ((a[1]! - y) * (b[1]! - y) <= 0 && a[1] !== b[1]) line.push(between(a, b, (y - a[1]!) / (b[1]! - a[1]!)));
  });
  return line.length > 1 ? [line[0]!, line[1]!] : null;
}
/** Finds what crosses a height without asking every polygon in full. */
function sorted(polys: readonly Corner[][]) {
  const [low, high] = [new Float64Array(polys.length), new Float64Array(polys.length)];
  polys.forEach((poly, i) => {
    low[i] = Infinity;
    high[i] = -Infinity;
    for (const c of poly) [low[i], high[i]] = [Math.min(low[i]!, c[1]!), Math.max(high[i]!, c[1]!)];
  });
  return (y: number) => {
    const lines: [Corner, Corner][] = [];
    for (let i = 0; i < polys.length; i++) {
      const line = low[i]! <= y && high[i]! >= y ? across(polys[i]!, y) : null;
      if (line) lines.push(line);
    }
    return lines;
  };
}
/** Cuts a polygon where `of` is 0: first what is above it, then what is below. */
function split(shape: Corner[], of: (c: Corner) => number): [Corner[], Corner[]] {
  const [over, under]: [Corner[], Corner[]] = [[], []];
  shape.forEach((a, i) => {
    const b = shape[(i + 1) % shape.length]!;
    const [fa, fb] = [of(a), of(b)];
    if (fa >= 0) over.push(a);
    if (fa <= 0) under.push(a);
    if (fa * fb < 0) {
      const c = between(a, b, fa / (fa - fb));
      over.push(c);
      under.push(c);
    }
  });
  return [over.length > 2 ? over : [], under.length > 2 ? under : []];
}

export function cutSleeves(shape: THREE.BufferGeometry) {
  const names = ["position", "normal", "uv", "rig", "bare"] as const;
  const all = names.map((name) => shape.getAttribute(name));
  const at = shape.index!;
  // Each corner is made once, so whatever is not cut stays shared between its triangles.
  const corners_ = new Array<Corner | undefined>(all[0]!.count);
  const corner = (i: number): Corner => {
    const known = corners_[i];
    if (known) return known;
    const made: Corner = [];
    for (const of of all) for (let k = 0; k < of.itemSize; k++) made.push(of.getComponent(i, k));
    return (corners_[i] = made);
  };
  // Pieces that hang together; a shirt is one that has arms in it and is no hand.
  const ids = new Map<number, number>();
  const up: number[] = [];
  const spot = Array.from({ length: all[0]!.count }, (_, i) => {
    const key = placeKey(all[0]!, i);
    if (!ids.has(key)) up.push(ids.size), ids.set(key, ids.size);
    return ids.get(key)!;
  });
  const top = (i: number) => {
    while (up[i] !== i) i = up[i]!;
    return i;
  };
  for (let i = 0; i < at.count; i += 3) for (const k of [1, 2]) up[top(spot[at.getX(i + k)]!)] = top(spot[at.getX(i)]!);
  const shirts = new Set<number>();
  const [rig, bare] = [all[3]!, all[4]!];
  spot.forEach((id, i) => rig.getX(i) > 0.5 && !bare.getX(i) && all[0]!.getY(i) > 1.2 && shirts.add(top(id)));
  if (!shirts.size) return shape;
  // Scraps of it that hang on nothing come along.
  const tall = new Map<number, [number, number]>();
  spot.forEach((id, i) => {
    const y = all[0]!.getY(i);
    const [low, high] = tall.get(top(id)) ?? [9, 0];
    tall.set(top(id), [Math.min(low, y), Math.max(high, y)]);
  });
  for (const [piece, [low, high]] of tall) if (low > 0.8 && high < 1.36) shirts.add(piece);

  const [kept, cut]: [Corner[][], Corner[][]] = [[], []];
  for (let i = 0; i < at.count; i += 3) {
    const three = [0, 1, 2].map((k) => corner(at.getX(i + k)));
    const own = shirts.has(top(spot[at.getX(i)]!)) && !bare.getX(at.getX(i));
    (own && three.some((c) => c[1]! < ARMPIT) ? cut : kept).push(three);
  }
  // Who carries a bag has that hand in one piece with it, and it stays at their side; so does its sleeve.
  const free = [1, -1].map((side) => kept.some((poly) => poly.some((c) => c[10]! > 0 && c[0]! * side > 0)));
  const beyond = (c: Corner) => Math.abs(c[0]!) - cutAt(c[1]!);
  // A sleeve ends where it is still whole all the way round its outside; below that it is in rags.
  const hems = [1, -1].map((side) => {
    const low = new Array<number>(7).fill(9);
    for (const three of cut)
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]] as const)
        for (const u of [0, 0.25, 0.5, 0.75]) {
          const [from, to] = [three[a]!, three[b]!];
          const c = [lerp(from[0]!, to[0]!, u), lerp(from[1]!, to[1]!, u), lerp(from[2]!, to[2]!, u)];
          if (c[0]! * side < 0 || beyond(c) < 0 || lerp(from[8]!, to[8]!, u) < 0.5) continue;
          const arm = armAt(c[1]!);
          const k = Math.floor(((Math.atan2(c[2]! - arm.z, Math.abs(c[0]!) - arm.x + 0.02) + Math.PI / 2) / Math.PI) * 7);
          if (k >= 0 && k < 7) low[k] = Math.min(low[k]!, c[1]!);
        }
    return Math.max(...low.filter((y) => y < 9), 0.8) + 0.004;
  });

  const whole = hems.map((y) => (y > 1.03 ? SHORT : LONG));

  /** From the armpit down, cloth belongs to the arm or to the body and no longer to both. */
  const owned = [new Map<Corner, Corner>(), new Map<Corner, Corner>()] as const;
  const only = (c: Corner, arm: 0 | 1) => {
    const known = owned[arm].get(c);
    if (known) return known;
    const own = c.slice();
    owned[arm].set(c, own);
    own[8] = lerp(arm, c[8]!, smoothstep(c[1]!, ARMPIT - 0.075, ARMPIT));
    if (arm) own[9] = 0;
    return own;
  };
  /** Both halves are cut in the same rows, or they would not bend alike. */
  const rows = (poly: Corner[]) => {
    const made: Corner[][] = [];
    for (let y = ARMPIT - ROW; poly.length; y -= ROW) {
      const [row, more] = split(poly, (c) => c[1]! - y);
      if (row.length) made.push(row);
      poly = more;
    }
    return made;
  };
  // The skin in a short sleeve ends in rags too, further up: it stops where it is whole all the way round.
  const tops = [1, -1].map((side) => {
    const high = new Array<number>(8).fill(0);
    for (const poly of kept)
      for (const c of poly) {
        if (!c[10] || c[0]! * side < 0) continue;
        const arm = armAt(c[1]!);
        const k = Math.floor(((Math.atan2(c[2]! - arm.z, Math.abs(c[0]!) - arm.x) + Math.PI) / (2 * Math.PI)) * 8) % 8;
        high[k] = Math.max(high[k]!, c[1]!);
      }
    return Math.max(1.1, Math.min(...high));
  });
  for (const [n, poly] of kept.entries()) if (poly[0]![10] && poly.some((c) => c[1]! > 1.1)) kept[n] = split(poly, (c) => c[1]! - tops[c[0]! > 0 ? 0 : 1]!)[1];

  const parts = [1, -1].map(() => ({ body: [] as Corner[][], sleeve: [] as Corner[][] }));
  for (const three of cut) {
    const [over, under] = split(three, (c) => c[1]! - ARMPIT);
    if (over.length) kept.push(over);
    if (!under.length) continue;
    const i = under.reduce((sum, c) => sum + c[0]!, 0) > 0 ? 0 : 1;
    if (!free[i]) {
      kept.push(under);
      continue;
    }
    const [out, inside] = split(under, beyond);
    if (inside.length) parts[i]!.body.push(...rows(inside).map((poly) => poly.map((c) => only(c, 0))));
    if (!out.length) continue;
    const [sleeve, rest] = split(out, (c) => c[1]! - hems[i]!);
    if (sleeve.length) parts[i]!.sleeve.push(...rows(sleeve).map((poly) => poly.map((c) => only(c, 1))));
    // Under a sleeve there is only what belongs to the hips.
    if (rest.length) {
      const [scraps, hips] = split(rest, (c) => c[1]! - whole[i]!);
      if (hips.length && hips.every((c) => c[8]! < 0.5)) kept.push(hips);
      // A long shirt goes on there, without the bulge that the cuff made in it.
      if (scraps.length && whole[i] === LONG)
        kept.push(...rows(scraps).map((poly) => poly.map((c) => {
          const own = only(c, 0).slice();
          const flat = 1 - 0.85 * smoothstep(c[1]!, LONG, LONG + 0.05);
          own[0] = Math.sign(c[0]!) * (cutAt(c[1]!) + beyond(c) * flat);
          return own;
        })));
    }
  }

  /** The edges of a cut at this height, in front and behind: as far as the cloth is whole, seen from its middle. */
  const edges = (of: [Corner, Corner][], y: number, side: number, outer: boolean) => {
    const middle = armAt(y).z;
    const found = [0, 1].map((end) => {
      const lines: [Corner, Corner][] = [];
      for (const line of of) {
        if (line[0][0]! * side < -0.01 || (line[0][2]! + line[1][2]! < middle * 2 ? 0 : 1) !== end) continue;
        const near = Math.abs(line[0][0]!) < Math.abs(line[1][0]!);
        lines.push(near === outer ? line : [line[1], line[0]]);
      }
      const way = outer ? 1 : -1;
      const far = (c: Corner) => Math.abs(c[0]!) * way;
      lines.sort((a, b) => far(a[0]) - far(b[0]));
      let edge = lines[0]?.[1];
      for (const [from, to] of lines) if (edge && far(from) <= far(edge) + 0.004 && far(to) > far(edge)) edge = to;
      return edge;
    });
    return found[0] && found[1] ? (found as [Corner, Corner]) : null;
  };
  const backs = new Map<number, [Corner, Corner][]>();
  const cutLines = sorted(cut);
  const backLines = (y: number) => {
    const known = backs.get(y) ?? cutLines(y).filter(([a, b]) => a[2]! + b[2]! >= 0.1);
    backs.set(y, known);
    return known;
  };
  /** The picture on the back at this height, so far from its middle: checks go on where they were. */
  const backAt = (y: number, x: number): [number, number] => {
    let best: [number, number, number] = [9, 0, 0];
    for (const [a, b] of backLines(y)) {
      const u = THREE.MathUtils.clamp(a[0] === b[0] ? 0 : (x - a[0]!) / (b[0]! - a[0]!), 0, 1);
      const off = Math.abs(lerp(a[0]!, b[0]!, u) - x);
      if (off < best[0]) best = [off, lerp(a[6]!, b[6]!, u), lerp(a[7]!, b[7]!, u)];
    }
    return [best[1], best[2]];
  };
  const panels: Corner[][] = [];
  const panel = (of: Corner[][], side: number, arm: 0 | 1, end: number) => {
    let last: Corner[] | null = null;
    const lines = sorted(of);
    for (let y = ARMPIT; y > end - ROW; y -= ROW) {
      const h = Math.max(y, end + 0.0005);
      // Just under the row itself, where there is cloth for sure.
      const found = edges(lines(h - 1e-4), h - 1e-4, side, !arm);
      if (!found) {
        last = null;
        continue;
      }
      const [a, b] = found;
      const out = arm ? -side : side;
      // At the armpit both sides are one line, and lower down each gets round.
      const round = (arm ? 0.034 : 0.016) * smoothstep(ARMPIT - h, 0, 0.09);
      const row = Array.from({ length: ACROSS + 1 }, (_, k): Corner => {
        const u = k / ACROSS;
        const [c, s] = [Math.cos(u * Math.PI), Math.sin(u * Math.PI)];
        const z = lerp(a[2]! + 0.003, b[2]! - 0.003, (1 - c) / 2);
        // Its edges lie a little under the cloth they are sewn to.
        const x = lerp(a[0]!, b[0]!, u) + out * (round * s - 0.012 * (1 - s) * smoothstep(ARMPIT - h, 0, 0.03));
        const n = new THREE.Vector3(out * s, 0, -c);
        if (k === 0) n.set(a[3]!, a[4]!, a[5]!);
        if (k === ACROSS) n.set(b[3]!, b[4]!, b[5]!);
        n.normalize();
        return [x, h, z, n.x, n.y, n.z, ...backAt(h, (u - 0.5) * 0.13), lerp(arm, lerp(a[8]!, b[8]!, u), smoothstep(h, ARMPIT - 0.075, ARMPIT)), 0, 0];
      });
      if (last)
        for (let k = 0; k < ACROSS; k++) {
          const four = [last[k]!, row[k]!, row[k + 1]!, last[k + 1]!];
          // Where the picture of the back is in two pieces, one spot of it does for all four.
          const wide = Math.max(...[1, 2, 3].map((n) => Math.hypot(four[n]![6]! - four[0]![6]!, four[n]![7]! - four[0]![7]!)));
          if (wide > 0.035) for (const n of [1, 2, 3]) four[n] = [...four[n]!.slice(0, 6), four[0]![6]! + (n > 1 ? 0.0012 : 0), four[0]![7]! + (n < 3 ? 0.0012 : 0), ...four[n]!.slice(8)];
          panels.push(out > 0 ? four.reverse() : four);
        }
      last = row;
      if (h !== y) break;
    }
  };
  [1, -1].forEach((side, i) => {
    if (!free[i]) return;
    panel(parts[i]!.body, side, 0, whole[i]!);
    panel(parts[i]!.sleeve, side, 1, hems[i]!);
  });

  const corners: number[][] = names.map(() => []);
  const [index, places] = [[] as number[], new Map<Corner, number>()];
  for (const poly of [...kept, ...parts.flatMap(({ body, sleeve }) => [...body, ...sleeve]), ...panels])
    for (let k = 1; k < poly.length - 1; k++)
      for (const c of [poly[0]!, poly[k]!, poly[k + 1]!]) {
        const known = places.get(c);
        index.push(known ?? places.size);
        if (known !== undefined) continue;
        places.set(c, places.size);
        let from = 0;
        all.forEach((of, n) => {
          for (let d = 0; d < of.itemSize; d++) corners[n]!.push(c[from + d]!);
          from += of.itemSize;
        });
      }
  const made = new THREE.BufferGeometry();
  names.forEach((name, n) => made.setAttribute(name, new THREE.Float32BufferAttribute(corners[n]!, all[n]!.itemSize)));
  return made.setIndex(index);
}
