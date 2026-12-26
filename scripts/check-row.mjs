// Lists houses of the Kayutangan row that stand on a street or on a neighbour.
import { contains, nearestOn, planTown, roadDistance } from "../src/game/layout.ts";
import { KEDAI, onPlot } from "../src/game/cafe.ts";
import { BOARDS, BRIDGE, ROW } from "../src/game/row.ts";
const steps = (points) => points.flatMap((a, i) => { const b = points[(i + 1) % points.length]; const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)); return Array.from({ length: n }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n })); });
for (const { name, points } of ROW) {
  const line = steps(points);
  const near = Math.min(...line.map((p) => roadDistance(p.x, p.z)));
  const hits = ROW.filter((o) => o.name !== name && line.some((p) => contains(o.points, p.x, p.z) && nearest(o.points, p) > 0.5)).map((o) => o.name);
  const others = planTown().buildings.filter((b) => line.some((p) => contains(b.points, p.x, p.z)) || b.points.some((p) => contains(points, p.x, p.z))).map((b) => `${b.style}@${b.x.toFixed(0)},${b.z.toFixed(0)}`);
  if (near < 1 || hits.length || others.length || line.some((p) => onPlot(p, 0))) console.log(name, "road", near.toFixed(1), hits.join(" "), "| town:", others.join(" "));
}
function nearest(points, p) { return Math.min(...points.map((a, i) => { const b = points[(i + 1) % points.length]; const q = nearestOn({ ax: a.x, az: a.z, bx: b.x, bz: b.z }, p.x, p.z); return Math.hypot(q.x - p.x, q.z - p.z); })); }
for (const b of [...BOARDS, BRIDGE.from, BRIDGE.to]) console.log(b.art ?? "bridge", roadDistance(b.x, b.z).toFixed(1));
