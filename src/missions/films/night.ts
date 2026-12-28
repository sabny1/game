// The night job, as scenes: Pak Darmo's engine is in Bos Rudi's warehouse, and it has to be out before morning.
// Three sets: the workshop, the old station, and the blue doors on the square. Same measures as catalog.ts.
import { CURB_HEIGHT } from "../../game/layout.ts";
import { STREET } from "../bengkel.ts";
import { STATION, WAREHOUSE, WORKSHOP_SITE } from "../quests.ts";
import type { Role } from "./acting.ts";
import type { FilmDef, FilmId } from "./catalog.ts";

const { PI } = Math;
const [EAST, WEST] = [-PI / 2, PI / 2];
type Make = (id: "darmo" | "raka" | "galang" | "sari" | "budi" | "lilis" | "rudi" | "courier" | "guard" | "watch", start: Role["start"], more?: Partial<Role>) => Role;
type Self = (start: Role["start"], more?: Partial<Role>) => Role;

export type NightId = Extract<FilmId, `night-${string}`>;
/** In the order in which they are seen. */
export const NIGHT: readonly NightId[] = ["night-0-plan", "night-1-spy", "night-1-key", "night-2-decoy", "night-2-galang", "night-3-dark", "night-3-mercy"];

const AT_WORKSHOP = { origin: WORKSHOP_SITE, floor: CURB_HEIGHT };
const AT_WAREHOUSE = { origin: WAREHOUSE, floor: CURB_HEIGHT };
const AT_STATION = { origin: STATION, floor: CURB_HEIGHT };
/** The box with the switch hangs between two of the doors. */
const BOX = [4.72, 1.36] as const;
const COLD = "#b9cdf2";
const WARM = "#ffc98a";
const TORCH = "#fff0d2";

export const nightFilms = (role: Make, player: Self, rival: { shape: string; colour: string }, own: string): Record<NightId, FilmDef> => ({
  "night-0-plan": {
    id: "night-0-plan",
    title: "The Night Job: The Plan",
    duration: 25.4,
    ...AT_WORKSHOP,
    night: true,
    place: ["Bengkel Roda Teduh", "That night"],
    dim: 1.15,
    quiet: 60,
    doors: [0.42, 1],
    events: [{ t: 0, open: [0.42, 1], look: "before" }],
    tarp: { from: -9, until: -8 },
    props: [{ kind: "map", keys: [{ t: 0, at: [0.45, 0, 1.55] }] }],
    roles: [
      role("raka", [-0.62, 1.12, -2.2], {
        faces: [{ t: 0, to: [0.45, 1, 1.55] }],
        looks: [{ t: 0, at: [0.45, 0.95, 1.55] }, { t: 1.7, at: "darmo" }, { t: 3, at: [0.6, 0.95, 1.5] }, { t: 5.6, at: "sari" }, { t: 9.8, at: "budi" }, { t: 13.6, at: "lilis" }, { t: 18.6, at: "darmo" }],
        does: [{ t: 0.6, end: 5.3, what: "touch", at: [0.36, 0.95, 1.44] }, { t: 6.4, end: 9.6, what: "hips" }, { t: 18.6, end: 25.4, what: "crossed" }, { t: 23.6, end: 25, what: "nod" }],
      }),
      role("darmo", [0.5, 0.42, PI], {
        looks: [{ t: 0, at: [0.45, 0.95, 1.55] }, { t: 5.6, at: "sari" }, { t: 9.8, at: "budi" }, { t: 13.6, at: "lilis" }, { t: 18.5, at: [0.45, 0.95, 1.5] }, { t: 20.2, at: "player" }],
        does: [{ t: 0, end: 18, what: "crossed" }, { t: 18.6, end: 20.6, what: "palms" }, { t: 21, end: 25.4, what: "heart" }],
      }),
      role("sari", [1.66, 1.0, 2.2], {
        faces: [{ t: 0, to: [0.45, 1, 1.55] }],
        looks: [{ t: 0, at: [0.45, 0.95, 1.55] }, { t: 5.7, at: "raka" }, { t: 7.7, at: "player" }, { t: 9.8, at: "budi" }, { t: 13.6, at: "lilis" }, { t: 18.6, at: "darmo" }],
        does: [{ t: 7.2, end: 9.4, what: "offer" }, { t: 18.6, end: 25.4, what: "crossed" }],
      }),
      role("budi", [1.72, 2.2, 1.0], {
        faces: [{ t: 0, to: [0.45, 1, 1.55] }],
        looks: [{ t: 0, at: [0.45, 0.95, 1.55] }, { t: 5.6, at: "sari" }, { t: 9.8, at: "darmo" }, { t: 11.6, at: "player" }, { t: 13.6, at: "lilis" }, { t: 18.6, at: "darmo" }],
        does: [{ t: 0, end: 9, what: "hips" }, { t: 9.9, end: 11.4, what: "offer" }, { t: 11.8, end: 13.4, what: "shrug" }],
      }),
      role("lilis", [-0.86, 2.28, -0.9], {
        faces: [{ t: 0, to: [0.45, 1, 1.55] }],
        looks: [{ t: 0, at: [0.45, 0.95, 1.55] }, { t: 5.6, at: "sari" }, { t: 9.8, at: "budi" }, { t: 13.7, at: "raka" }, { t: 15.8, at: "player" }, { t: 18.6, at: "darmo" }],
        does: [{ t: 14, end: 15.6, what: "one" }, { t: 16, end: 18.2, what: "palms" }],
      }),
      player([0.5, 3.05, 0], { looks: [{ t: 0, at: [0.45, 0.95, 1.55] }, { t: 1, at: "raka" }, { t: 5.6, at: "sari" }, { t: 9.8, at: "budi" }, { t: 13.6, at: "lilis" }, { t: 18.6, at: "darmo" }], does: [{ t: 23.4, end: 25.2, what: "nod" }] }),
    ],
    shots: [
      { start: 0, end: 2.7, fov: 44, fovTo: 38, from: [4.1, 2.9, 7.4], to: [3.0, 2.3, 5.6], aim: [0.45, 1.1, 1.3], lamp: { colour: WARM, power: 1.5 } },
      { start: 2.7, end: 5.6, fov: 34, fovTo: 30, from: [0.95, 2.35, 2.55], to: [0.75, 2.1, 2.3], aim: [0.42, 0.93, 1.5], linear: true, lamp: { colour: WARM, power: 0.36 } },
      { start: 5.6, end: 9.7, fov: 32, fovTo: 28, from: [0.05, 1.5, 2.25], to: [0.15, 1.5, 2.15], aim: "sari", low: 0.14, lamp: { side: -1, colour: WARM, power: 1.49 } },
      { start: 9.7, end: 13.5, fov: 33, fovTo: 29, from: [0.1, 1.42, 1.3], to: [0.2, 1.42, 1.36], aim: "budi", low: 0.14, lamp: { side: 1, colour: WARM, power: 1.49 } },
      { start: 13.5, end: 18.4, fov: 32, fovTo: 27, from: [0.72, 1.45, 1.35], to: [0.6, 1.46, 1.42], aim: "lilis", low: 0.13, lamp: { side: -1, colour: WARM, power: 1.49 } },
      { start: 18.4, end: 23.3, fov: 31, fovTo: 25, from: [0.12, 1.45, 2.45], to: [0.2, 1.47, 2.3], aim: "darmo", low: 0.12, lamp: { side: 1, colour: WARM, power: 1.7 } },
      { start: 23.3, end: 25.4, fov: 40, fovTo: 34, from: [0.72, 1.5, 0.95], to: [0.68, 1.5, 1.1], aim: "player", low: 0.12, lamp: { colour: WARM, power: 1.7 } },
    ],
    lines: [
      { t: 2.5, end: 5.5, who: "raka", speaker: "Raka", text: "It's in his warehouse, behind the blue doors on the square.", mood: "firm" },
      { t: 5.75, end: 9.65, who: "sari", speaker: "Mbak Sari", text: "One courier carries the key. He passes the old station every night.", mood: "plain" },
      { t: 9.85, end: 13.4, who: "budi", speaker: "Budi", text: "Two guards. Give them some tyre smoke to chase, and they're gone.", mood: "teasing" },
      { t: 13.8, end: 18.3, who: "lilis", speaker: "Tante Lilis", text: "And I know the box that feeds that street. One switch, and it all goes dark.", mood: "proud" },
      { t: 18.7, end: 23.2, who: "darmo", speaker: "Pak Darmo", text: "Forty years of my life are in that engine. Bring her home.", mood: "tender" },
    ],
    after: [0.5, 3.6, 0],
  },

  // ---- One: the key ----

  "night-1-spy": {
    id: "night-1-spy",
    title: "The Night Job: The Courier",
    duration: 15.2,
    ...AT_STATION,
    night: true,
    place: ["Jl. Trunojoyo", "Outside the old station"],
    dim: 1.05,
    quiet: 75,
    wide: 40,
    cars: [{ id: "bike", shape: "matic", colour: "#2f6b4f", keys: [{ t: 0, x: -8.4, z: 3.7, heading: EAST - 0.1 }], until: 10.9 },
      { id: "gone", shape: "matic", colour: "#2f6b4f", rider: "matic", from: 10.9, keys: [{ t: 10.9, x: -10, z: 3.7, heading: EAST }, { t: 13.5, x: 11, z: 4.4, heading: EAST, how: "go" }, { t: 15.2, x: 34, z: 4.4, heading: EAST, how: "roll" }] }],
    things: [{ kind: "phone", holder: "courier", hand: "r", until: 10.9 }],
    roles: [
      role("sari", [0, 0, 0.5], {
        faces: [{ t: 0, to: 0.9 }, { t: 11, to: 2.6 }, { t: 13.2, to: "player" }],
        looks: [{ t: 0, at: [-9, 1.3, 1.6] }, { t: 3.8, at: "player" }, { t: 5.0, at: [-9, 1.3, 1.6] }, { t: 11, at: "gone" }, { t: 13.3, at: "player" }, { t: 14.3, at: "gone" }],
        does: [{ t: 0, end: 4, what: "crossed" }, { t: 13.3, end: 15.2, what: "point", at: [30, 1, 5] }],
      }),
      player([1.05, -0.55, 0.9], { faces: [{ t: 0, to: 1.1 }, { t: 11, to: 2.6 }], looks: [{ t: 0, at: "sari" }, { t: 5.2, at: [-9, 1.3, 1.6] }, { t: 11, at: "gone" }, { t: 13.6, at: "sari" }] }),
      role("courier", [-8.6, 1.3, 2.2], {
        faces: [{ t: 0, to: 2.4 }, { t: 9.4, to: -2.6 }],
        looks: [{ t: 0, at: [-12, 1, 8] }, { t: 8.7, at: [0, 1.4, 0] }, { t: 10, at: [-12, 1, 9] }],
        walks: [{ t: 10.9, to: [-8, 40], snap: 0 }],
        does: [{ t: 0, end: 10.9, what: "call" }],
      }),
    ],
    shots: [
      { start: 0, end: 3.7, fov: 47, fovTo: 42, from: [-20, 1.1, 36], to: [-20.6, 2.2, 32], aim: [-22, 5.4, -10], linear: true },
      { start: 3.7, end: 7.7, fov: 34, fovTo: 30, from: [-1.9, 1.5, 1.15], to: [-1.7, 1.5, 1.1], aim: "sari", with: "player", share: 0.22, low: 0.13, lamp: { side: 1, colour: WARM, power: 1.62 } },
      { start: 7.7, end: 10.9, fov: 20, fovTo: 20, from: [1.5, 1.62, 1.9], to: [1.2, 1.62, 1.9], aim: "courier", low: 0.25, shake: 2, lamp: { colour: WARM, power: 0.9 } },
      { start: 10.9, end: 13.2, fov: 42, fovTo: 36, from: [3.4, 0.45, 6.6], to: [3.1, 0.5, 6.4], aim: "gone", shake: 2.2, lamp: { colour: COLD, power: 1 } },
      { start: 13.2, end: 15.2, fov: 36, fovTo: 33, from: [1.7, 1.42, 2.2], to: [1.6, 1.44, 2.05], aim: "sari", low: 0.15, lamp: { side: -1, colour: WARM, power: 1.62 } },
    ],
    lines: [
      { t: 4.1, end: 7.6, who: "sari", speaker: "Mbak Sari", text: "Don't look round. Green scooter. The key is in his jacket.", mood: "firm" },
      { t: 12.1, end: 15.1, who: "sari", speaker: "Mbak Sari", text: "He's leaving! Catch him before he turns off. Go!", mood: "excited" },
    ],
    noises: [{ t: 10.8, kind: "engine-fails", x: -9, z: 3 }],
    after: [1.05, -0.55, 0.9],
  },

  "night-1-key": {
    id: "night-1-key",
    title: "The Night Job: He Already Called",
    duration: 11.6,
    ...AT_STATION,
    night: true,
    dim: 1.1,
    quiet: 60,
    cars: [{ id: "bike", shape: "matic", colour: "#2f6b4f", keys: [{ t: 0, x: 2.6, z: 1.8, heading: EAST + 0.5 }] }],
    things: [{ kind: "phone", holder: "courier", hand: "r", from: 5.3 }],
    roles: [
      role("courier", [0.95, 0.25, WEST], {
        faces: [{ t: 0, to: "player" }],
        looks: [{ t: 0, at: "player" }, { t: 2.2, at: "sari" }, { t: 5.2, at: [0.7, 1.1, 0.4] }, { t: 6.2, at: "player" }],
        does: [{ t: 0, end: 1.7, what: "palms" }, { t: 1.7, end: 3.4, what: "offer" }, { t: 5.2, end: 11.6, what: "hold" }],
      }),
      player([-0.55, 0.2, EAST], { faces: [{ t: 0, to: "courier" }, { t: 9.5, to: "sari" }], looks: [{ t: 0, at: "courier" }, { t: 9.4, at: "sari" }], does: [{ t: 0.2, end: 3, what: "hips" }] }),
      role("sari", [0.2, -1.05, PI], {
        faces: [{ t: 0, to: "courier" }, { t: 9.7, to: "player" }],
        looks: [{ t: 0, at: "courier" }, { t: 9.5, at: "player" }],
        does: [{ t: 0, end: 3.2, what: "crossed" }, { t: 3.2, end: 8.8, what: "chin" }],
      }),
    ],
    shots: [
      { start: 0, end: 3.1, fov: 36, fovTo: 32, from: [-1.35, 1.62, 1.25], to: [-1.2, 1.6, 1.15], aim: "courier", low: 0.14, lamp: { side: 1, colour: WARM, power: 1.62 } },
      { start: 3.1, end: 5.2, fov: 31, fovTo: 28, from: [0.75, 1.5, 0.95], to: [0.7, 1.5, 0.85], aim: "sari", low: 0.12, lamp: { side: 1, colour: WARM, power: 1.49 } },
      { start: 5.2, end: 9.2, fov: 30, fovTo: 21, from: [-0.45, 1.48, 1.15], to: [-0.3, 1.5, 1.0], aim: "courier", low: 0.1, lamp: { side: -1, colour: COLD, power: 1.62 } },
      { start: 9.2, end: 11.6, fov: 38, fovTo: 42, from: [2.6, 1.0, 4.7], to: [3.0, 1.2, 5.6], aim: "player", with: "sari", share: 0.5, low: 0.25, lamp: { colour: COLD, power: 1.76 } },
    ],
    lines: [
      { t: 0.5, end: 3, who: "courier", speaker: "Courier", text: "Okay, okay! Take it! It's only a key!", mood: "excited" },
      { t: 3.4, end: 5.1, who: "sari", speaker: "Mbak Sari", text: "Then why are you smiling?", mood: "firm" },
      { t: 6.1, end: 9.1, who: "courier", speaker: "Courier", text: "Because I called Bos Rudi. He knows you're coming.", mood: "teasing" },
    ],
    after: [-0.55, 0.2, EAST],
  },

  // ---- Two: the guards ----

  "night-2-decoy": {
    id: "night-2-decoy",
    title: "The Night Job: The Blue Doors",
    duration: 18.4,
    ...AT_WAREHOUSE,
    night: true,
    place: ["Jl. Merdeka Utara", "Bos Rudi's warehouse"],
    dim: 1.0,
    quiet: 90,
    wide: 26,
    cars: [{ id: "boss", shape: "suv", colour: "#08090b", keys: [{ t: 0, x: 5.6, z: 6.9, heading: PI * 0.72 }, { t: 9.4, x: 5.6, z: 6.9, heading: PI * 0.72 }, { t: 12.2, x: -5.5, z: 17.6, heading: WEST + 0.25, how: "go" }, { t: 14, x: -27, z: 19, heading: WEST, how: "roll" }] }],
    roles: [
      role("rudi", [0.5, 2.5, 0], {
        faces: [{ t: 0, to: 0.2 }, { t: 8.75, to: PI }],
        looks: [{ t: 0, at: "guard" }, { t: 4.9, at: "watch" }, { t: 6.5, at: [0.12, 1.5, 0.6] }, { t: 8.8, at: [-12, 1.5, 12] }],
        walks: [{ t: 9.1, to: [2, 40], snap: PI }],
        does: [{ t: 3.4, end: 5.4, what: "one" }, { t: 5.6, end: 7, what: "no" }],
      }),
      role("guard", [-1.15, 1.0, PI], { faces: [{ t: 0, to: "rudi" }, { t: 9.1, to: PI }], looks: [{ t: 0, at: "rudi" }, { t: 9.5, at: "boss" }], does: [{ t: 0, end: 20, what: "crossed" }, { t: 4.2, end: 5.2, what: "nod" }] }),
      role("watch", [2.15, 1.05, PI], { faces: [{ t: 0, to: "rudi" }, { t: 9.1, to: PI }], looks: [{ t: 0, at: "rudi" }, { t: 9.5, at: "boss" }], does: [{ t: 5.6, end: 6.8, what: "nod" }] }),
      role("budi", [-14.3, 10.3, EAST + 0.3], {
        faces: [{ t: 0, to: EAST + 0.3 }, { t: 13.6, to: "player" }],
        looks: [{ t: 0, at: [0, 1.4, 2] }, { t: 9.6, at: "boss" }, { t: 13.4, at: "player" }],
        does: [{ t: 9, end: 12.8, what: "crossed" }, { t: 14.4, end: 16, what: "offer" }, { t: 16.6, end: 18.4, what: "beckon" }],
      }),
      player([-15.4, 9.5, EAST + 0.2], { faces: [{ t: 0, to: EAST + 0.2 }, { t: 14, to: "budi" }], looks: [{ t: 0, at: [0, 1.4, 2] }, { t: 9.6, at: "boss" }, { t: 13.9, at: "budi" }], does: [{ t: 17.2, end: 18.4, what: "nod" }] }),
    ],
    shots: [
      { start: 0, end: 3.1, fov: 44, fovTo: 38, from: [-5.8, 0.45, 12.4], to: [-4.2, 0.8, 10.2], aim: [1.6, 1.75, 1.5], linear: true, lamp: { colour: COLD, power: 1.3 } },
      { start: 3.1, end: 9.1, fov: 38, fovTo: 27, from: [0.1, 1.46, 0.62], to: [0.18, 1.48, 0.72], aim: "rudi", low: 0.1, lamp: { side: 1, colour: COLD, power: 1.55 } },
      { start: 9.1, end: 13.2, fov: 36, fovTo: 33, from: [-16.9, 1.72, 10.6], to: [-16.6, 1.7, 10.7], aim: [2, 1.1, 5.5], aimTo: "boss", lamp: { colour: COLD, power: 1 } },
      { start: 13.2, end: 18.4, fov: 36, fovTo: 30, from: [-16.45, 1.6, 9.2], to: [-16.3, 1.6, 9.3], aim: "budi", with: "player", share: 0.16, low: 0.13, lamp: { side: 1, colour: WARM, power: 1.49 } },
    ],
    lines: [
      { t: 3.4, end: 8.9, who: "rudi", speaker: "Bos Rudi", text: "Nobody gets in. Nobody touches that engine. Tomorrow, this whole city races for me.", mood: "firm" },
      { t: 14, end: 17.9, who: "budi", speaker: "Budi", text: "He's gone. One minute of long slides. Make them come and get you!", mood: "excited" },
    ],
    after: [-15.4, 9.5, EAST + 0.2],
  },

  "night-2-galang": {
    id: "night-2-galang",
    title: "The Night Job: Somebody Faster",
    duration: 17.2,
    ...AT_WAREHOUSE,
    night: true,
    dim: 1.0,
    quiet: 90,
    wide: 30,
    cars: [{ id: "rival", ...rival, keys: [{ t: 5.1, x: 25, z: 18.8, heading: WEST }, { t: 6.9, x: 9.5, z: 14.4, heading: WEST - 0.4, how: "roll" }, { t: 8.3, x: 1.9, z: 9.6, heading: WEST - 0.25, how: "stop" }], from: 5 }],
    roles: [
      role("guard", [0.4, 1.3, PI], { walks: [{ t: 0.15, to: [-9.5, 13.4], pace: 4.4 }, { t: 3, to: [-9, 40], snap: 0 }], looks: [{ t: 0, at: [-14, 1.2, 18] }], does: [{ t: 0.2, end: 1.6, what: "point", at: [-14, 1.5, 18] }] }),
      role("watch", [2.2, 1.2, PI], { walks: [{ t: 0.45, to: [-6.8, 14.6], pace: 4.1 }, { t: 3, to: [-8, 41], snap: 0 }], looks: [{ t: 0, at: [-14, 1.2, 18] }] }),
      role("budi", [-5.2, 5.2, -2.4], {
        faces: [{ t: 0, to: -2.4 }, { t: 3.2, to: "player" }, { t: 6.2, to: "rival" }, { t: 8.6, to: "galang" }],
        looks: [{ t: 0, at: [-9, 1, 13] }, { t: 3.3, at: "player" }, { t: 4.8, at: [0, 1.3, 0] }, { t: 6, at: "rival" }, { t: 8.5, at: "galang" }, { t: 15.7, at: "player" }],
        does: [{ t: 3, end: 5, what: "laugh" }, { t: 9.5, end: 17.2, what: "crossed" }],
      }),
      player([-6.3, 6.3, -1.9], { faces: [{ t: 0, to: -2 }, { t: 6.2, to: "rival" }, { t: 8.6, to: "galang" }], looks: [{ t: 0, at: [-9, 1, 13] }, { t: 3.3, at: "budi" }, { t: 6, at: "rival" }, { t: 8.5, at: "galang" }, { t: 15.9, at: [0, 1.4, 0] }] }),
      role("galang", [2, 40, 0], {
        walks: [{ t: 8.5, to: [0.4, 8.2], snap: 1.2 }, { t: 8.55, to: [-3.2, 6.6], pace: 1.25 }],
        faces: [{ t: 8.6, to: "player" }],
        looks: [{ t: 8.5, at: "player" }, { t: 11.6, at: [0, 1.2, 0.3] }, { t: 13, at: "player" }],
        does: [{ t: 11.4, end: 12.7, what: "point", at: [0, 1.2, 0.2], left: true }, { t: 13, end: 17.2, what: "crossed" }],
      }),
    ],
    shots: [
      { start: 0, end: 3, fov: 40, fovTo: 44, from: [-7.6, 0.5, 11], to: [-7.9, 0.55, 11.4], aim: "guard", low: 0.35, shake: 2.4, lamp: { colour: COLD, power: 1.4 } },
      { start: 3, end: 5.5, fov: 34, fovTo: 31, from: [-6.9, 1.5, 7.9], to: [-6.75, 1.5, 7.7], aim: "budi", with: "player", share: 0.25, low: 0.13, lamp: { side: 1, colour: WARM, power: 1.49 } },
      { start: 5.5, end: 8.4, fov: 38, fovTo: 32, from: [-4.4, 0.5, 8.1], to: [-4.1, 0.55, 8.3], aim: "rival", shake: 2, lamp: { colour: COLD, power: 1 } },
      { start: 8.4, end: 11.2, fov: 34, fovTo: 30, from: [-5.4, 1.5, 7.9], to: [-5.3, 1.5, 7.7], aim: "galang", low: 0.17, lamp: { side: -1, colour: COLD, power: 1.62 } },
      { start: 11.2, end: 15.5, fov: 29, fovTo: 24, from: [-5.0, 1.4, 6.7], to: [-4.85, 1.38, 6.7], aim: "galang", low: 0.12, lamp: { side: 1, colour: COLD, power: 1.7 } },
      { start: 15.5, end: 17.2, fov: 36, fovTo: 33, from: [-3.4, 1.5, 8.0], to: [-3.6, 1.5, 7.8], aim: "player", with: "budi", share: 0.5, low: 0.14, lamp: { side: -1, colour: COLD, power: 1.62 } },
    ],
    lines: [
      { t: 3.05, end: 5.4, who: "budi", speaker: "Budi", text: "Look at them run! The door is all ours.", mood: "excited" },
      { t: 9.4, end: 11.15, who: "galang", speaker: "Galang", text: "The guards are slow. I'm not.", mood: "teasing" },
      { t: 11.4, end: 15.3, who: "galang", speaker: "Galang", text: "Whoever leaves with that engine tonight, I'll be right behind them.", mood: "firm" },
    ],
    noises: [{ t: 0.3, kind: "whistle", x: 1, z: 1 }, { t: 1.2, kind: "whistle", x: -4, z: 8 }, { t: 6, kind: "horn", x: 14, z: 16 }],
    after: [-6.3, 6.3, -1.9],
  },

  // ---- Three: the engine ----

  "night-3-dark": {
    id: "night-3-dark",
    title: "The Night Job: Lights Out",
    duration: 23,
    ...AT_WAREHOUSE,
    night: true,
    dim: 1.0,
    quiet: 110,
    wide: 40,
    power: [{ t: 6.9, to: 0, over: 2.2 }],
    cars: [
      { id: "mine", shape: "coupe", colour: own, keys: [{ t: 0, x: 5.2, z: 6.9, heading: PI }] },
      { id: "rival", ...rival, from: 18.6, keys: [{ t: 18.6, x: 24, z: 19, heading: WEST }, { t: 20.4, x: 22.5, z: 18.8, heading: WEST, how: "go" }, { t: 23, x: 13, z: 17.4, heading: WEST, how: "roll" }] },
    ],
    props: [
      { kind: "panel", keys: [{ t: 0, at: [BOX[0], BOX[1], 0.2] }] },
      { kind: "lever", keys: [{ t: 5.7, at: [BOX[0], BOX[1] - 0.02, 0.25], tip: 0.1 }, { t: 6.15, at: [BOX[0], BOX[1] - 0.02, 0.25], tip: 2.35 }] },
      { kind: "shutter", keys: [{ t: 10.2, at: [0, 2.66, 0.12], size: 1 }, { t: 12.1, at: [0, 2.66, 0.12], size: 0.07 }] },
      { kind: "engine", from: 11.3, keys: [{ t: 15.3, at: [0.1, 0, 0.72], turn: 0 }, { t: 18.6, at: [4.1, 0, 3.3], turn: -0.62 }] },
    ],
    things: [{ kind: "torch", holder: "lilis", hand: "r", aim: [0.2, 0.7, 0.6], from: 11.3, until: 15.2 }, { kind: "torch", holder: "lilis", hand: "r", aim: "raka", from: 15.2, until: 18.4 }],
    roles: [
      role("lilis", [4.5, 0.98, 0], {
        faces: [{ t: 0, to: 0 }, { t: 9.6, to: [0, 1, 0.6] }, { t: 15.2, to: "raka" }, { t: 18.4, to: "rival" }],
        looks: [{ t: 0, at: [4.7, 1.5, 0.3] }, { t: 1.9, at: "player" }, { t: 4.7, at: [4.7, 1.5, 0.3] }, { t: 9.6, at: [0.1, 1, 0.6] }, { t: 15.2, at: "raka" }, { t: 18.5, at: "rival" }, { t: 20.6, at: "player" }],
        walks: [{ t: 9.6, to: [2.75, 2.0], snap: 1.3 }, { t: 15.2, to: [0.3, 3.5], snap: -0.6 }],
        does: [{ t: -1, end: 5.75, what: "touch", at: [4.84, 1.57, 0.3] }, { t: 5.75, end: 7, what: "touch", at: [4.84, 1.2, 0.44] }, { t: 9.6, end: 18.2, what: "hold" }, { t: 20.2, end: 23, what: "point", at: [6, 1, 8], left: true }],
      }),
      player([6.7, 2.6, 0.9], {
        faces: [{ t: 0, to: "lilis" }, { t: 9.6, to: [0, 1, 0.6] }, { t: 18.4, to: "rival" }],
        looks: [{ t: 0, at: "lilis" }, { t: 7, at: [0, 4, 14] }, { t: 9.6, at: [0.1, 1, 0.6] }, { t: 18.6, at: "rival" }],
        walks: [{ t: 9.6, to: [-2.6, 3.2], snap: -0.6 }, { t: 15.2, to: [1.3, 4.9], snap: -1 }, { t: 15.3, to: [3.3, 4.7], pace: 1.2 }, { t: 20.7, to: [6.9, 6.3], pace: 3.4 }],
        does: [{ t: 3.6, end: 5, what: "nod" }],
      }),
      role("raka", [-1.5, 1.4, PI], {
        faces: [{ t: 0, to: "lilis" }, { t: 9.6, to: 0 }],
        looks: [{ t: 0, at: "lilis" }, { t: 9.6, at: [0, 2, 0.1] }, { t: 11.8, at: [0.1, 0.8, 0.7] }, { t: 18.7, at: "rival" }],
        walks: [{ t: 9.6, to: [-1.2, 0.86], snap: -0.7 }, { t: 14.9, to: [-0.98, 0.72], snap: EAST }, { t: 15.35, to: [3.18, 2.64], pace: 1.55 }],
        does: [{ t: 9.6, end: 12.1, what: "raise" }, { t: 12.4, end: 14.6, what: "offer" }, { t: 14.9, end: 18.6, what: "carry" }],
      }),
    ],
    shots: [
      { start: 0, end: 5.45, fov: 38, fovTo: 30, from: [6.55, 1.5, 1.25], to: [6.35, 1.5, 1.2], aim: "lilis", low: 0.12, lamp: { side: 1, colour: WARM, power: 1.49 } },
      { start: 5.45, end: 6.5, fov: 30, fovTo: 27, from: [5.5, 1.55, 1.35], to: [5.4, 1.5, 1.25], aim: [4.74, 1.42, 0.3], shake: 1.6, lamp: { side: 1, colour: COLD, power: 1.4 } },
      { start: 6.5, end: 9.6, fov: 50, fovTo: 46, from: [-22, 3.0, 21.5], to: [-20, 5.6, 21], aim: [12, 3.4, 13.5], linear: true },
      { start: 9.6, end: 11.3, fov: 40, fovTo: 37, from: [1.9, 1.0, 5.0], to: [1.45, 0.97, 4.4], aim: [0, 1.15, 0.5], linear: true, lamp: { side: -1, colour: COLD, power: 0.55 } },
      // The torch comes on, and there she is.
      { start: 11.3, end: 12.3, fov: 37, fovTo: 35, from: [1.45, 0.97, 4.4], to: [1.2, 0.95, 4.05], aim: [0, 1.15, 0.5], linear: true, lamp: { side: 1, colour: TORCH, power: 1.0 } },
      { start: 12.3, end: 15.2, fov: 33, fovTo: 27, from: [0.98, 1.2, 2.05], to: [-0.5, 1.02, 1.75], aim: [0.12, 0.62, 0.75], linear: true, shake: 0.7, lamp: { side: 1, colour: TORCH, power: 0.75 } },
      { start: 15.2, end: 18.4, fov: 38, fovTo: 34, from: [6.4, 0.62, 2.6], to: [6.5, 0.7, 2.2], aim: "raka", with: [2.4, 0.6, 2.1], share: 0.4, low: 0.4, lamp: { side: 1, colour: TORCH, power: 1.49 } },
      { start: 18.4, end: 20.7, fov: 26, fovTo: 21, from: [5.6, 1.3, 15.2], to: [5.8, 1.3, 15.4], aim: "rival", shake: 2.4 },
      { start: 20.7, end: 23, fov: 40, fovTo: 36, from: [9.2, 0.75, 10.8], to: [8.7, 0.85, 10.2], aim: "player", with: "mine", share: 0.45, low: 0.3, lamp: { side: -1, colour: COLD, power: 2.2 } },
    ],
    lines: [
      { t: 0.8, end: 5.2, who: "lilis", speaker: "Tante Lilis", text: "When I pull this, there are no lights and no second chances. Ready?", mood: "firm" },
      { t: 12.4, end: 15.1, who: "raka", speaker: "Raka", text: "There she is! Easy, every knock hurts her.", mood: "tender" },
      { t: 19.2, end: 21.9, who: "lilis", speaker: "Tante Lilis", text: "Headlights! He was waiting for us. Drive!", mood: "excited" },
    ],
    noises: [{ t: 6.15, kind: "shutter", x: 4.7, z: 0.3 }, { t: 6.4, kind: "shovel", x: 4.7, z: 0.3 }, { t: 11.3, kind: "shutter", x: 2.7, z: 2 }, { t: 10.2, kind: "shovel", x: 0, z: 0.3 }],
    after: [6.9, 6.3, PI],
  },

  // The player is long gone. Only the audience sees this.
  "night-3-mercy": {
    id: "night-3-mercy",
    title: "The Night Job: Too Fast",
    duration: 14.2,
    ...AT_WORKSHOP,
    night: true,
    place: ["Jl. Kawi", "Two minutes later"],
    dim: 1.0,
    quiet: 90,
    wide: 30,
    power: [{ t: 0, to: 0, over: 0 }, { t: 10.7, to: 1, over: 2.2 }],
    cars: [{ id: "rival", ...rival, keys: [{ t: 0, x: -11.5, z: 12.6 + STREET, heading: EAST }] }],
    things: [{ kind: "phone", holder: "galang", hand: "r", from: 3.2, until: 10.5 }],
    roles: [
      role("galang", [-7.9, 10.9 + STREET, EAST], {
        faces: [{ t: 0, to: EAST }, { t: 11.2, to: EAST + 0.5 }],
        looks: [{ t: 0, at: [30, 1.2, 12 + STREET] }, { t: 3.6, at: [-4, 0.6, 14 + STREET] }, { t: 6, at: [30, 1.2, 12 + STREET] }, { t: 10.3, at: [-7.6, 1, 11 + STREET] }, { t: 11, at: [10, 5, 6 + STREET] }],
        does: [{ t: 3.2, end: 10.2, what: "call" }, { t: 11.8, end: 14.2, what: "hips" }],
      }),
      role("rudi", [0, 60, 0]),
    ],
    shots: [
      { start: 0, end: 3.4, fov: 30, fovTo: 27, from: [2.6, 0.55, 12.4 + STREET], to: [1.4, 0.6, 12.3 + STREET], aim: [-8.6, 1.05, 11.7 + STREET], linear: true, lamp: { colour: COLD, power: 0.7 } },
      { start: 3.4, end: 6, fov: 32, fovTo: 29, from: [-6.4, 1.36, 10.0 + STREET], to: [-6.45, 1.36, 10.1 + STREET], aim: "galang", low: 0.1, lamp: { side: -1, colour: COLD, power: 1.76 } },
      { start: 6, end: 10.2, fov: 28, fovTo: 21, from: [-5.7, 1.36, 10.55 + STREET], to: [-5.85, 1.37, 10.6 + STREET], aim: "galang", low: 0.08, lamp: { side: 1, colour: COLD, power: 1.62 } },
      { start: 10.2, end: 14.2, fov: 42, fovTo: 46, from: [-12.8, 1.7, 15.2 + STREET], to: [-13.6, 2.5, 16 + STREET], aim: "galang", aimTo: [-3, 2.4, 9 + STREET], low: 0.1, lamp: { side: 1, colour: WARM, power: 1.49 } },
    ],
    lines: [
      { t: 3.9, end: 5.9, who: "rudi", speaker: "Bos Rudi, on the phone", text: "Well? Did you get them?", mood: "firm" },
      { t: 7.4, end: 9.3, who: "galang", speaker: "Galang", text: "No, boss. They were too fast.", mood: "sorry" },
    ],
    noises: [{ t: 2.2, kind: "bell", x: -8, z: 11 + STREET }, { t: 2.8, kind: "bell", x: -8, z: 11 + STREET }],
  },
});
