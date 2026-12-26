// Draws the city as the game sees it to docs/malang-map.png, north up.
import sharp from "sharp";
const { ROADS, BOUNDS, KEDAI, LANDMARKS, SIGNALS, SPAWN, RIVERS, NORTH, planTown, routeToShop } = await import("../src/game/layout.ts");

const { PARKS } = await import("../src/game/parks.ts");

const line = (points) => points.map(({ x, z }) => `${x.toFixed(1)},${z.toFixed(1)}`).join(" ");
const COLOURS = { home: "#c9a78f", house: "#c9a78f", villa: "#c9a78f", shop: "#d98a55", modern: "#8b97a8", tower: "#5f6f86" };
const parts = [
  ...PARKS.filter((p) => p.kind !== "grove").map((p) => `<circle cx="${p.x}" cy="${p.z}" r="${p.radius}" fill="#9cc48a"/>`),
  ...RIVERS.map((r) => `<polyline points="${line(r)}" fill="none" stroke="#7fb2c9" stroke-width="12"/>`),
  ...planTown().buildings.map((b) => `<polygon points="${line(b.points)}" fill="${COLOURS[b.style] ?? "#a99bb5"}"/>`),
  ...ROADS.map((r) => `<polyline points="${line(r.path.points)}" fill="none" stroke="${r.kind === 0 ? "#30363a" : "#8c8a84"}" stroke-width="${Math.max(3, r.width)}"/>`),
  `<polyline points="${line(routeToShop(SPAWN))}" fill="none" stroke="#0b8a73" stroke-width="9"/>`,
  ...SIGNALS.map((s) => `<circle cx="${s.x}" cy="${s.z}" r="9" fill="#e0342b"/>`),
  ...Object.values(LANDMARKS).map((l) => `<circle cx="${l.x}" cy="${l.z}" r="17" fill="none" stroke="#7a1fa2" stroke-width="7"/>`),
  `<circle cx="${KEDAI.x}" cy="${KEDAI.z}" r="19" fill="#ffb627" stroke="#171a1c" stroke-width="6"/>`,
];
const [w, h] = [BOUNDS.x1 - BOUNDS.x0, BOUNDS.z1 - BOUNDS.z0];
const [cx, cz] = [BOUNDS.x0 + w / 2, BOUNDS.z0 + h / 2];
const turn = (NORTH * 180) / Math.PI;
// Turned until north points up, on a sheet that then holds the whole city.
const quarter = Math.abs(Math.sin(NORTH)) > 0.7;
const [W, H] = quarter ? [h, w] : [w, h];
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" viewBox="${cx - W / 2} ${cz - H / 2} ${W} ${H}"><rect x="-9999" y="-9999" width="19999" height="19999" fill="#f2efe6"/><g transform="rotate(${turn} ${cx} ${cz})">${parts.join("")}</g></svg>`;
await sharp(Buffer.from(svg)).png({ palette: true }).toFile("docs/malang-map.png");
console.log("docs/malang-map.png");
