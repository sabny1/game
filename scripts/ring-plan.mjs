// Writes the fences and gates around the Tugu for scripts/blender/ring.py, and the
// houses of Kayutangan for scripts/blender/row.py.
//
//   node scripts/ring-plan.mjs && blender -b --factory-startup -P scripts/blender/ring.py && npm run assets:city malang
import { mkdirSync, writeFileSync } from "node:fs";
import { COUNCIL, HALL, HALL_BILLBOARD, HALL_GUARDS, HALL_ISLAND, HALL_LAWN, HALL_TERRACES, HOTEL_PLANTERS, RING_BOARDS, RING_FENCES, RING_GATES, RING_TABLES, RING_YARDS } from "../src/game/ring.ts";
import * as avenue from "../src/game/avenue.ts";
import * as photo from "../src/game/photo-houses.ts";
import * as gajahmada from "../src/game/gajahmada.ts";
import * as kahuripan from "../src/game/kahuripan.ts";
import { BOARDS, BRIDGE, DRIVE_WALL, HOARDING, HOTEL_GAP, PANEL_WALL, PLANTER, ROW, WAYS, WHITE_WALL } from "../src/game/row.ts";

mkdirSync("assets/build/ring", { recursive: true });
writeFileSync("assets/build/ring/plan.json", JSON.stringify({ council: COUNCIL, boards: RING_BOARDS, fences: RING_FENCES, gates: RING_GATES, tables: RING_TABLES, yards: RING_YARDS, hall: { ...HALL, guards: HALL_GUARDS, billboard: HALL_BILLBOARD, island: HALL_ISLAND, lawn: HALL_LAWN, terraces: HALL_TERRACES, planters: HOTEL_PLANTERS } }));
const twice = ROW.map(({ name }) => name).filter((name, i, all) => all.indexOf(name) !== i);
if (twice.length) throw new Error(`Two houses share a name, and only one would be drawn: ${twice}`);
writeFileSync("assets/build/ring/row.json", JSON.stringify({ row: ROW, boards: BOARDS, bridge: BRIDGE, planter: PLANTER, ways: WAYS, panelWall: PANEL_WALL, hoarding: HOARDING, whiteWall: WHITE_WALL, hotelGap: HOTEL_GAP, driveWall: DRIVE_WALL, kahuripan, gajahmada }));
writeFileSync("assets/build/ring/avenue.json", JSON.stringify({ photo: photo.PHOTO_HOUSES, museum: photo.MUSEUM, terusanArch: photo.TERUSAN_ARCH, riverArch: photo.RIVER_ARCH, houses: avenue.AVENUE_HOUSES, stadium: avenue.STADIUM, dividers: avenue.DIVIDERS, wall: avenue.BLUE_WALL, balls: avenue.BALLS, lotus: avenue.LOTUS, gate: avenue.COLLEGE_GATE, gates: avenue.LANE_GATES, monument: avenue.MONUMENT, boards: avenue.BOARDS, ...avenue.RIYADI }));
