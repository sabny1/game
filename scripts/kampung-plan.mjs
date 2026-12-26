// Lines up the houses of the kampung behind Kayutangan, wall to wall along its lanes.
//
//   node scripts/kampung-plan.mjs [picture.svg]
//
// The ten old houses go first, on the lane and side where the village's own map has them.
// The rest fill what is left. Writes src/game/kampung-plan.json.
import { writeFileSync } from "node:fs";
import { inKampung } from "../src/game/kampung.ts";

const FILE = "src/game/kampung-plan.json";
writeFileSync(FILE, '{ "lots": [], "walls": [], "lanes": [] }\n');
const { planTown, roadDistance, ROADS } = await import("../src/game/layout.ts");
const { ROW } = await import("../src/game/row.ts");

let seed = 1870;
const random = () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};
const round = (v) => Math.round(v * 100) / 100;

// ---- Lanes ----

const lanes = ROADS
  .filter(({ kind }) => kind === 2)
  .map(({ width, path }) => ({ width, points: path.points.map(({ x, z }) => ({ x: round(x), z: round(z) })) }))
  .filter(({ points }) => points.some((p) => p.x > 40 && p.x < 200 && p.z > 520 && p.z < 690));
const segments = lanes.flatMap(({ width, points }) => points.slice(1).map((b, i) => ({ a: points[i], b, half: width / 2 })));
// The lanes meet others that the town drew, so the town itself says how far away they are.
const fromLane = roadDistance;

// ---- What is there already ----

const holds = (loop, x, z) => {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [a, b] = [loop[i], loop[j]];
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
};
const middle = (points) => ({ x: points.reduce((s, p) => s + p.x, 0) / points.length, z: points.reduce((s, p) => s + p.z, 0) / points.length });
const town = planTown();
const others = [...ROW.map((h) => h.points), ...town.buildings.map((b) => b.points).filter((points) => !inKampung(middle(points).x, middle(points).z))].filter((points) => points.some((p) => p.x > 30 && p.x < 210 && p.z > 510 && p.z < 700));
const lots = [];

/** A house on the lane: from `a` along the front for `wide` metres, `deep` metres back. */
const lotAt = (a, right, wide, deep) => {
  const back = { x: right.z, z: -right.x };
  const b = { x: a.x + right.x * wide, z: a.z + right.z * wide };
  return [a, b, { x: b.x + back.x * deep, z: b.z + back.z * deep }, { x: a.x + back.x * deep, z: a.z + back.z * deep }];
};
/** Spots all over an outline, a little inside its edge. */
function spots(points) {
  const [a, b, , d] = points;
  const list = [];
  const [wide, deep] = [Math.hypot(b.x - a.x, b.z - a.z), Math.hypot(d.x - a.x, d.z - a.z)];
  const [m, n] = [Math.ceil(wide / 0.8), Math.ceil(deep / 0.8)];
  for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) {
    const [u, v] = [0.01 + (i / m) * 0.98, 0.01 + (j / n) * 0.98];
    list.push({ x: a.x + (b.x - a.x) * u + (d.x - a.x) * v, z: a.z + (b.z - a.z) * u + (d.z - a.z) * v, edge: i === 0 || j === 0 || i === m || j === n });
  }
  return list;
}
const fits = (points) => {
  const list = spots(points);
  if (!list.every(({ x, z }) => inKampung(x, z) && fromLane(x, z) > 0.1)) return false;
  for (const other of [...others, ...lots.map((l) => l.points)]) {
    if (Math.abs(middle(other).x - points[0].x) > 60) continue;
    if (list.some(({ x, z }) => holds(other, x, z)) || other.some((p) => holds(points, p.x, p.z))) return false;
  }
  return !town.rivers.some(({ bank }) => list.some(({ x, z }) => holds(bank, x, z)));
};

/** Steps along both sides of a lane segment: `right` is to the right of whoever faces the houses. */
const sides = segments.flatMap(({ a, b, half }) => {
  const long = Math.hypot(b.x - a.x, b.z - a.z);
  if (long < 2) return [];
  const u = { x: (b.x - a.x) / long, z: (b.z - a.z) / long };
  return [1, -1].map((way) => {
    const right = { x: u.x * way, z: u.z * way };
    const back = { x: right.z, z: -right.x };
    const from = way === 1 ? a : b;
    return { long, right, back, half, at: (s, out = 0.14) => ({ x: from.x + right.x * s + back.x * (half + out), z: from.z + right.z * s + back.z * (half + out) }) };
  });
});

// ---- The old houses ----

/** Name, width, depth with its yard, yard, about where it stands, and which way it looks. */
const OLD = [
  // Gang 6: next to each other on the northern side, and a little further on the oldest one.
  ["penghulu", 8.4, 10, 1.7, [119, 552], [1, 0]],
  ["jengki", 8.6, 12, 3, [115, 562], [1, 0]],
  ["eighteen-seventy", 8, 10.4, 1.9, [104, 586], [1, 0]],
  ["rindu", 9, 10, 2.2, [99, 600], [1, 0]],
  // Gang 4: the northern side.
  ["aisyah", 9.4, 9.4, 1.8, [165, 548], [1, 0]],
  ["ndut", 9, 13, 3.6, [162, 560], [1, 0]],
  ["jacoeb", 7, 9, 1.6, [140, 575], [0, 1]],
  ["ningrat", 7.6, 9, 1.4, [128, 600], [1, 0]],
  ["jamu", 8.4, 10, 2, [120, 600], [-1, 0]],
  ["kartini", 8, 11, 1.8, [140, 619], [0, -1]],
];
for (const [name, wide, deep, yard, [x, z], [lookX, lookZ]] of OLD) {
  let best = null;
  for (const side of sides) {
    // The front looks away from the back.
    if (-side.back.x * lookX - side.back.z * lookZ < 0.75) continue;
    for (let s = 0; s + wide <= side.long + 0.4; s += 0.25) {
      const points = lotAt(side.at(s), side.right, wide, deep);
      const m = { x: (points[0].x + points[1].x) / 2, z: (points[0].z + points[1].z) / 2 };
      const away = Math.hypot(m.x - x, m.z - z);
      if (away < 16 && (!best || away < best.away) && fits(points)) best = { away, points };
    }
  }
  if (!best) console.log("no room for", name);
  else lots.push({ name, yard, points: best.points });
}

// ---- Everybody else ----

let count = 0;
for (const side of [...sides].sort((p, q) => q.long - p.long)) {
  for (let s = 0; s < side.long - 2.6; ) {
    let found = null;
    const wish = 5 + random() * 4;
    for (const wide of [wish, 6.4, 5.2, 4.2, 3.4, 2.8]) {
      for (const deep of [9 + random() * 3, 8, 6.4, 5, 3.8, 2.6]) {
        if (found || wide > side.long - s + 0.6) continue;
        const points = lotAt(side.at(s), side.right, wide, deep);
        if (fits(points)) found = { wide, deep, points };
      }
    }
    if (!found) {
      s += 0.25;
      continue;
    }
    const roll = random();
    lots.push({ name: `home-${count++}`, yard: found.deep > 7 && roll < 0.42 ? round(1.3 + random() * 0.9) : 0, points: found.points });
    s += found.wide + 0.02;
  }
}

// A second row fills what can still be seen between and above the first.
for (let pass = 0; pass < 900; pass++) {
  const p = { x: 62 + random() * 110, z: 540 + random() * 120 };
  if (!inKampung(p.x, p.z) || fromLane(p.x, p.z) < 1) continue;
  const near = sides.reduce((best, side) => {
    const m = side.at(side.long / 2);
    const gap = Math.hypot(m.x - p.x, m.z - p.z);
    return !best || gap < best.gap ? { gap, side } : best;
  }, null).side;
  for (const [wide, deep] of [[8, 9], [6.5, 7], [5, 6], [4, 4.5]]) {
    const points = lotAt(p, near.right, wide, deep);
    if (!fits(points)) continue;
    lots.push({ name: `back-${count++}`, yard: 0, back: true, points });
    break;
  }
}

// ---- Garden walls across what is still open to a lane ----

const walls = [];
const built = (x, z) => lots.some((l) => holds(l.points, x, z)) || others.some((o) => holds(o, x, z));
for (const side of sides) {
  let from = null;
  const end = (s) => {
    if (from !== null && s - from > 0.45) walls.push([side.at(from, 0.2), side.at(s, 0.2)]);
    from = null;
  };
  for (let s = 0; s <= side.long; s += 0.15) {
    const p = side.at(s, 0.5);
    const free = inKampung(p.x, p.z) && fromLane(p.x, p.z) > 0.3 && !built(p.x, p.z);
    if (free && from === null) from = s;
    if (!free) end(s);
  }
  end(side.long);
}

// Pieces of one lane become one line again, from the gates inwards.
const MOUTH = 529.4;
const runs = lanes
  .filter(({ points }) => points.every((p) => inKampung(p.x, p.z) || (p.x > 110 && p.z < 545 && p.x < 176)))
  .map(({ width, points }) => ({
    width,
    points: points.flatMap((p, i) => {
      if (p.z >= MOUTH) return [p];
      return [points[i - 1], points[i + 1]].filter((q) => q && q.z > MOUTH).map((q) => ({ x: round(p.x + ((q.x - p.x) * (MOUTH - p.z)) / (q.z - p.z)), z: MOUTH }));
    }),
  }))
  .filter(({ points }) => points.length > 1);
const key = (p) => `${p.x},${p.z}`;
const ends = new Map();
for (const { points } of runs) for (const p of [points[0], points.at(-1)]) ends.set(key(p), (ends.get(key(p)) ?? 0) + 1);
for (let i = 0; i < runs.length; i++) {
  for (let j = 0; j < runs.length; j++) {
    const [a, b] = [runs[i], runs[j]];
    if (i === j || a.width !== b.width) continue;
    const at = key(a.points.at(-1));
    if (ends.get(at) !== 2) continue;
    if (key(b.points.at(-1)) === at) b.points.reverse();
    if (key(b.points[0]) !== at) continue;
    a.points = [...a.points, ...b.points.slice(1)];
    runs.splice(j, 1);
    [i, j] = [j < i ? i - 1 : i, -1];
  }
}

// Points almost on top of each other would fold the paving over.
for (const run of runs) run.points = run.points.filter((p, i, all) => i === 0 || i === all.length - 1 || Math.hypot(p.x - all[i - 1].x, p.z - all[i - 1].z) > 0.8);

const plan = {
  lots: lots.map(({ points, ...lot }) => ({ ...lot, points: points.map((p) => ({ x: round(p.x), z: round(p.z) })) })),
  walls: walls.map((w) => w.map((p) => ({ x: round(p.x), z: round(p.z) }))),
  lanes: runs,
};
writeFileSync(FILE, `{\n"lots": [\n${plan.lots.map((l) => JSON.stringify(l)).join(",\n")}\n],\n"walls": ${JSON.stringify(plan.walls)},\n"lanes": ${JSON.stringify(plan.lanes)}\n}\n`);
console.log(lots.length, "houses,", lots.filter((l) => l.back).length, "behind,", walls.length, "garden walls,", plan.lanes.length, "lanes");
if (process.argv[2]) {
  const k = 9;
  const path = (points) => points.map((p) => `${((p.x - 55) * k).toFixed(1)},${((p.z - 525) * k).toFixed(1)}`).join(" ");
  const label = (l) => { const m = middle(l.points); return `<text x="${(m.x - 55) * k}" y="${(m.z - 525) * k}" font-size="12" text-anchor="middle">${l.name.replace("home-", "").replace("back-", "b")}</text>`; };
  writeFileSync(process.argv[2], `<svg xmlns="http://www.w3.org/2000/svg" width="1110" height="1260"><rect width="100%" height="100%" fill="#dfe6cf"/>${segments.map(({ a, b, half }) => `<polyline points="${path([a, b])}" stroke="#c96" stroke-width="${half * 2 * k}"/>`).join("")}${others.map((o) => `<polygon points="${path(o)}" fill="#9ab"/>`).join("")}${lots.map((l) => `<polygon points="${path(l.points)}" fill="${l.back ? "#ccc" : /home/.test(l.name) ? "#e9c9a0" : "#e07a5a"}" stroke="#333"/><polyline points="${path(l.points.slice(0, 2))}" stroke="#d00" stroke-width="3"/>${label(l)}`).join("")}${walls.map((w) => `<polyline points="${path(w)}" stroke="#00c" stroke-width="3"/>`).join("")}</svg>`);
}
