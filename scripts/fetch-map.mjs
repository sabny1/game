// Downloads the part of OpenStreetMap that covers central Malang.
//
//   node scripts/fetch-map.mjs
//
// © OpenStreetMap contributors, Open Database License 1.0
// https://www.openstreetmap.org/copyright
import { mkdirSync, writeFileSync } from "node:fs";

/** South, west, north, east: from Jalan Ijen to the station, Oro-oro Dowo to Alun-alun Merdeka. */
export const BOX = [-7.987, 112.6185, -7.97, 112.64];

const query = `[out:json][timeout:90][bbox:${BOX.join()}];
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
const response = await fetch("https://overpass-api.de/api/interpreter", {
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "map-extract/1.0" },
  body: new URLSearchParams({ data: query }),
});
if (!response.ok) throw new Error(`The map server answered ${response.status}`);
const text = await response.text();
const { elements, osm3s, remark } = JSON.parse(text);
if (remark) throw new Error(remark);
mkdirSync("assets/source/osm", { recursive: true });
writeFileSync("assets/source/osm/malang.json", text);
console.log(`${elements.length} features as of ${osm3s.timestamp_osm_base}, ${(text.length / 1e6).toFixed(1)} MB`);
}
