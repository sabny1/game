// Finds the empty land of the town and turns it into parks: src/game/park-sites.json.
// Run it after scripts/build-map.mjs, then run build-map once more to grow the lawns.
import { writeFileSync } from "node:fs";
writeFileSync("src/game/park-sites.json", "[]\n");
const { BOUNDS, planTown, roadDistance, mainDistance, nearestRoad, KEDAI, SPAWN } = await import("../src/game/layout.ts");

const CELL = 2;
const MOST = 23;
const LEAST = 10;
/** Metres kept free to the edge of the map, where the town ends. */
const EDGE = 34;
const town = planTown();
const wide = Math.ceil((BOUNDS.x1 - BOUNDS.x0) / CELL);
const high = Math.ceil((BOUNDS.z1 - BOUNDS.z0) / CELL);
const away = new Float32Array(wide * high);
for (let j = 0; j < high; j++) {
  for (let i = 0; i < wide; i++) {
    const [x, z] = [BOUNDS.x0 + i * CELL, BOUNDS.z0 + j * CELL];
    // North of Oro-oro Dowo the map has nothing yet.
    if (x < -960 && z < 470) continue;
    away[j * wide + i] = roadDistance(x, z) > 4.6 && Math.hypot(x, z) > 60 && !town.blocked(x, z, 1.2) ? 1e6 : 0;
  }
}
// Distance to the nearest thing in the way, swept from both corners.
const sweep = (k, ...near) => near.forEach(([step, far]) => (away[k] = Math.min(away[k], (away[k + step] ?? 0) + far)));
for (let k = 0; k < away.length; k++) sweep(k, [-1, 1], [-wide, 1], [-wide - 1, 1.414], [-wide + 1, 1.414]);
for (let k = away.length - 1; k >= 0; k--) sweep(k, [1, 1], [wide, 1], [wide + 1, 1.414], [wide - 1, 1.414]);

const spots = [];
for (let k = 0; k < away.length; k++) {
  const [x, z] = [BOUNDS.x0 + (k % wide) * CELL, BOUNDS.z0 + Math.floor(k / wide) * CELL];
  // The grid is coarse, so what it measured may be a cell off.
  const room = Math.min(MOST, away[k] * CELL - 2.1, x - BOUNDS.x0 - EDGE, BOUNDS.x1 - EDGE - x, z - BOUNDS.z0 - EDGE, BOUNDS.z1 - EDGE - z);
  if (room >= LEAST && roadDistance(x, z) < room + 22) spots.push({ x, z, room, road: roadDistance(x, z) });
}
spots.sort((a, b) => b.room - a.room || a.road - b.road);

/** The shortest straight path to the street that nothing stands on. */
function entrance(x, z, radius) {
  let best = null;
  for (let turn = 0; turn < 32; turn++) {
    const facing = (turn / 32) * Math.PI * 2;
    const [dx, dz] = [Math.sin(facing), Math.cos(facing)];
    for (let far = radius; far < radius + 20; far += 0.4) {
      const p = { x: x + dx * far, z: z + dz * far };
      if (town.blocked(p.x, p.z, 1.3)) break;
      // Main roads have a pavement of their own.
      if (roadDistance(p.x, p.z) > 0.3 && mainDistance(p.x, p.z) > 3.3) continue;
      if (!best || far < best.path) best = { facing, path: far };
      break;
    }
  }
  return best;
}

const parks = [];
let turn = 0;
for (const { x, z, room } of spots) {
  let radius = room;
  for (const p of parks) {
    const gap = Math.hypot(p.x - x, p.z - z);
    radius = Math.min(radius, gap - p.radius - 2);
    if (radius < LEAST) break;
  }
  if (radius < LEAST || (Math.abs(x - KEDAI.x) < 40 && Math.abs(z - KEDAI.z) < 40) || Math.hypot(x - SPAWN.x, z - SPAWN.z) < 20) continue;
  // A sharp corner can slip between two points of the grid.
  for (const b of town.buildings) for (const c of b.points) radius = Math.min(radius, Math.hypot(c.x - x, c.z - z) - 0.6);
  if (radius < LEAST) continue;
  // Not every plot is a park. The ones in between are left to trees.
  const lone = parks.every((p) => p.kind === 3 || Math.hypot(p.x - x, p.z - z) > 78);
  const way = lone && entrance(x, z, radius);
  const kind = !way ? 3 : radius < 13 ? [0, 2][turn++ % 2] : [0, 1, 0, 2][turn++ % 4];
  parks.push({ x, z, radius, facing: way ? way.facing : 0, path: way ? way.path : radius, kind });
}
const round = (v) => Math.round(v * 100) / 100;
writeFileSync("src/game/park-sites.json", `[\n${parks.map((p) => `  ${JSON.stringify([p.x, p.z, p.radius, p.facing, p.path, p.kind].map(round))}`).join(",\n")}\n]\n`);
console.log(["gardens", "courts", "playgrounds", "groves"].map((name, kind) => `${name} ${parks.filter((p) => p.kind === kind).length}`).join(", "));
