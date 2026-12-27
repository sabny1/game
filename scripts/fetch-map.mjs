// Downloads the part of OpenStreetMap that covers central Malang.
//
//   node scripts/fetch-map.mjs          the parts that are not here yet
//
// © OpenStreetMap contributors, Open Database License 1.0
// https://www.openstreetmap.org/copyright
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

/** South, west, north, east: from Jalan Ijen to the station, Oro-oro Dowo to Alun-alun Merdeka. */
export const BOX = [-7.987, 112.6185, -7.97, 112.64];
/** The north of Jalan Ijen with its church, up to Jalan Bandung. */
export const NORTH_BOX = [-7.97, 112.6185, -7.9615, 112.629];
/** Jalan Bandung, Bogor, Veteran, Jakarta, Slamet Riyadi and Mayjen Panjaitan, with the campuses. Not used by the game yet. */
export const WEST_BOX = [-7.9745, 112.6075, -7.9525, 112.6305];
/** What the game uses of it: as far as the roundabout of Simpang Balapan. */
const NORTH_USED = [-7.97, 112.6185, -7.9645, 112.6297];
const within = ({ lat, lon }, [south, west, north, east]) => lat > south && lat <= north && lon > west && lon < east;
export const inBox = (g) => within(g, BOX) || within(g, NORTH_USED);
/** Everything downloaded, each feature once. */
export function readMap() {
  const all = new Map();
  for (const name of ["malang", "north"]) for (const e of JSON.parse(readFileSync(`assets/source/osm/${name}.json`, "utf8")).elements) all.set(`${e.type}${e.id}`, e);
  return [...all.values()];
}

const query = (box) => `[out:json][timeout:90][bbox:${box.join()}];
(
  way["building"];
  relation["building"];
  way["highway"];
  node["highway"~"^(traffic_signals|crossing|street_lamp|bus_stop)$"];
  node["natural"="tree"];
  way["natural"~"^(tree_row|water|wood|scrub)$"];
  way["waterway"];
  way["railway"="rail"];
  way["leisure"~"^(park|garden|pitch|playground)$"];
  way["landuse"~"^(grass|forest|cemetery|recreation_ground|village_green)$"];
  way["amenity"="fountain"];
  node["historic"];
);
out body geom qt;`;

if (process.argv[1]?.endsWith("fetch-map.mjs")) {
for (const [name, box] of [["malang", BOX], ["north", NORTH_BOX], ["west", WEST_BOX]]) {
if (existsSync(`assets/source/osm/${name}.json`)) continue;
const response = await fetch("https://overpass-api.de/api/interpreter", {
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "map-extract/1.0" },
  body: new URLSearchParams({ data: query(box) }),
});
if (!response.ok) throw new Error(`The map server answered ${response.status}`);
const text = await response.text();
const { elements, osm3s, remark } = JSON.parse(text);
if (remark) throw new Error(remark);
mkdirSync("assets/source/osm", { recursive: true });
writeFileSync(`assets/source/osm/${name}.json`, text);
console.log(`${name}: ${elements.length} features as of ${osm3s.timestamp_osm_base}, ${(text.length / 1e6).toFixed(1)} MB`);
}
}
