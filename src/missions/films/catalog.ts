// Cutscene catalog for M7 (Scenes 1–6): timings, camera lens FOVs, actor placements,
// natural English conversations, sound cues, and live workshop events.
// Lighting and weather are NEVER overridden: scenes play under the player's actual time & weather.
import type { Noise } from "../../game/world.ts";
import { DELIVERY_ORIGIN, PHOTO_GUIDE_SPOT, WORKSHOP_NAME, WORKSHOP_SITE, type WorkshopStyle } from "../quests.ts";

export type FilmId =
  | "scene-1-arrival"
  | "scene-2-parts"
  | "scene-3-testdrive"
  | "scene-4-choose"
  | "scene-5-reopen"
  | "scene-6a-delivery"
  | "scene-6b-photo";

export interface CutSpec {
  start: number;
  end: number;
  /** Vertical FOV in degrees (24-28mm wide: 44-50 deg; 35-65mm medium/OTS: 24-38 deg). */
  fov: number;
}

export interface FilmActorSpec {
  /** Matches the armature object/action name in the GLB (e.g. "owner", "mechanic", "neighbor"). */
  role: string;
  /** Model name from LOOKS in src/game/crowd.ts. */
  who: string;
  colour: string;
  /** Scene-local coordinates (m) & local yaw (rad; 0 faces -z into garage, PI faces +z to street). */
  x: number;
  z: number;
  yaw: number;
}

export interface FilmPlayerSpec {
  /** Local starting spot for the player's armature root. */
  x: number;
  z: number;
  yaw: number;
  /** Local spot where the player stands when endFilm() returns control (zero jump, off road). */
  endX: number;
  endZ: number;
  endYaw: number;
}

export interface SubtitleCue {
  start: number;
  end: number;
  speaker: string;
  text: string;
}

export interface FilmNoiseCue {
  at: number;
  kind: Noise["kind"];
  lx: number;
  lz: number;
}

export interface WorkshopEventCue {
  at: number;
  open?: readonly [number, number];
  look?: "before" | "after";
  useChosenStyle?: boolean;
}

export interface FilmDef {
  id: FilmId;
  title: string;
  glb: string;
  duration: number;
  origin: { x: number; z: number; facing: number };
  cuts: readonly CutSpec[];
  actors: readonly FilmActorSpec[];
  /** Present when the player's live character (Rangga/Nadia + current store outfit) appears in the scene. */
  player?: FilmPlayerSpec;
  subtitles: readonly SubtitleCue[];
  noises?: readonly FilmNoiseCue[];
  workshopEvents?: readonly WorkshopEventCue[];
  /** Interactive direction-picker camera mode (Scene 4). */
  interactive?: "choose-style";
  /** For Scene 4: timestamp (seconds) in shot/aim track corresponding to each mechanic angle. */
  styleTimes?: Readonly<Record<WorkshopStyle, number>>;
}

export const FILMS: Readonly<Record<FilmId, FilmDef>> = {
  "scene-1-arrival": {
    id: "scene-1-arrival",
    title: "1. Shuttered Garage (Arrival)",
    glb: "/missions/anim/scene-1-arrival.glb",
    duration: 14.0,
    origin: WORKSHOP_SITE,
    cuts: [
      { start: 0.0, end: 3.6, fov: 48 },   // 26mm wide establishing on Pak Darmo & shuttered bay
      { start: 3.6, end: 7.2, fov: 36 },   // 38mm medium on Pak Darmo rising forward & speaking
      { start: 7.2, end: 10.6, fov: 38 },  // 36mm framing Raka cleanly in center-frame
      { start: 10.6, end: 14.0, fov: 40 }, // 35mm two-shot (Pak Darmo left, player right)
    ],
    actors: [
      { role: "owner", who: "slamet", colour: "#50606b", x: -2.9, z: 2.0, yaw: Math.PI * 1.22 },
      { role: "mechanic", who: "raka", colour: "#2a3340", x: 0.8, z: 1.8, yaw: Math.PI * 0.80 },
    ],
    player: { x: -1.1, z: 3.55, yaw: 0.28, endX: -1.1, endZ: 3.55, endYaw: 0.28 },
    subtitles: [
      { start: 0.4, end: 3.4, speaker: "Pak Darmo", text: "Half a year, and the left shutter still jams at waist height." },
      { start: 3.8, end: 7.0, speaker: "Pak Darmo", text: "Wait — a visitor? Sorry, friend, bay two's dark and the lift's half-stripped." },
      { start: 7.3, end: 10.4, speaker: "Raka", text: "Don't turn them away, Pak! One finished build and Jl. Kawi knows we're back." },
      { start: 10.7, end: 13.8, speaker: "Pak Darmo", text: "Alright, kid. Three parts waiting with old friends in Malang — care to help?" },
    ],
    noises: [
      { at: 0.6, kind: "engine-fails", lx: -2.5, lz: -1.5 },
      { at: 7.6, kind: "shovel", lx: -2.9, lz: 0.1 },
    ],
  },

  "scene-2-parts": {
    id: "scene-2-parts",
    title: "2. The Spare Parts List",
    glb: "/missions/anim/scene-2-parts.glb",
    duration: 10.5,
    origin: WORKSHOP_SITE,
    cuts: [
      { start: 0.0, end: 3.5, fov: 36 },
      { start: 3.5, end: 7.0, fov: 38 },
      { start: 7.0, end: 10.5, fov: 40 },
    ],
    actors: [
      { role: "owner", who: "slamet", colour: "#50606b", x: -2.9, z: 2.0, yaw: Math.PI * 1.20 },
      { role: "mechanic", who: "raka", colour: "#2a3340", x: 0.8, z: 1.8, yaw: Math.PI * 0.80 },
    ],
    player: { x: -1.0, z: 3.5, yaw: 0.25, endX: -1.0, endZ: 3.5, endYaw: 0.25 },
    subtitles: [
      { start: 0.3, end: 3.3, speaker: "Pak Darmo", text: "Manifold, coilovers, and a fresh loom — three corners of town, any order." },
      { start: 3.6, end: 6.8, speaker: "Raka", text: "Mbak Sari, Budi, and Tante Lilis all go way back with us. Just name the shop." },
      { start: 7.1, end: 10.2, speaker: "Pak Darmo", text: "No rush — open your Mission Journal anytime to pin the next stop." },
    ],
  },

  "scene-3-testdrive": {
    id: "scene-3-testdrive",
    title: "3. Ready for Shakedown",
    glb: "/missions/anim/scene-3-testdrive.glb",
    duration: 10.0,
    origin: WORKSHOP_SITE,
    cuts: [
      { start: 0.0, end: 3.4, fov: 36 },
      { start: 3.4, end: 6.8, fov: 36 },
      { start: 6.8, end: 10.0, fov: 45 },
    ],
    actors: [
      { role: "mechanic", who: "raka", colour: "#2a3340", x: 0.8, z: 1.8, yaw: Math.PI * 0.86 },
      { role: "owner", who: "slamet", colour: "#50606b", x: -2.9, z: 2.0, yaw: Math.PI * 1.18 },
    ],
    player: { x: -0.9, z: 3.6, yaw: -0.15, endX: -0.9, endZ: 3.6, endYaw: -0.15 },
    subtitles: [
      { start: 0.3, end: 3.2, speaker: "Raka", text: "Bolts torqued, hoses tight — take your ride around the five-gate Malang loop." },
      { start: 3.5, end: 6.6, speaker: "Pak Darmo", text: "Smooth braking and clean corners beat reckless speeding every single time." },
      { start: 6.9, end: 9.8, speaker: "Raka", text: "Through Jl. Buring, Suprapto, and Kayutangan — lane's all yours!" },
    ],
    noises: [{ at: 1.4, kind: "bell", lx: 0.8, lz: 1.8 }],
  },

  "scene-4-choose": {
    id: "scene-4-choose",
    title: "4. Three Visions for the Garage",
    glb: "/missions/anim/scene-4-choose.glb",
    duration: 12.0,
    origin: WORKSHOP_SITE,
    cuts: [
      { start: 0.0, end: 4.0, fov: 36 },
      { start: 4.0, end: 8.0, fov: 36 },
      { start: 8.0, end: 12.0, fov: 36 },
    ],
    actors: [
      { role: "mechanic", who: "raka", colour: "#2a3340", x: -3.0, z: 2.0, yaw: Math.PI },
      { role: "owner", who: "slamet", colour: "#50606b", x: 0.4, z: 1.9, yaw: Math.PI },
      { role: "partner", who: "sari", colour: "#4a5138", x: 3.4, z: 2.0, yaw: Math.PI },
    ],
    player: { x: 0.2, z: 5.2, yaw: 0.0, endX: 0.2, endZ: 5.2, endYaw: 0.0 },
    subtitles: [
      { start: 0.0, end: 4.0, speaker: "Raka — Track & Motorsport", text: "Red neon, slick racks, and a wide-stance build for Malang's night drivers!" },
      { start: 4.0, end: 8.0, speaker: "Pak Darmo — Classic Restoration", text: "Warm amber glow and honest craftsmanship — forty years of heritage kept alive." },
      { start: 8.0, end: 12.0, speaker: "Mbak Sari — Community Street Garage", text: "Bright teal worklights and open bays for every rider cruising through town." },
    ],
    interactive: "choose-style",
    // Exact timestamps matching scene-4-choose.glb keyframes (f60=2.0s Raka, f180=6.0s Pak Darmo, f300=10.0s Mbak Sari)
    styleTimes: { race: 2.0, restore: 6.0, daily: 10.0 },
  },

  "scene-5-reopen": {
    id: "scene-5-reopen",
    title: `5. ${WORKSHOP_NAME} Reopens`,
    glb: "/missions/anim/scene-5-reopen.glb",
    duration: 15.0,
    origin: WORKSHOP_SITE,
    cuts: [
      { start: 0.0, end: 3.8, fov: 48 },   // 26mm wide establishing on Pak Darmo outside front pier as lights & doors open
      { start: 3.8, end: 7.6, fov: 36 },   // 38mm medium into newly opened Bay A on Raka
      { start: 7.6, end: 11.2, fov: 38 },  // 36mm medium on Bu Ratna celebrating in front-right yard
      { start: 11.2, end: 15.0, fov: 48 }, // 26mm hero slow pull-back with Pak Darmo & open garage
    ],
    actors: [
      { role: "owner", who: "slamet", colour: "#50606b", x: -0.6, z: 1.4, yaw: Math.PI },
      { role: "mechanic", who: "raka", colour: "#2a3340", x: -3.1, z: -1.6, yaw: Math.PI * 0.98 },
      { role: "neighbor", who: "yati", colour: "#8a6f5c", x: 4.2, z: 2.1, yaw: Math.PI * 0.82 },
    ],
    player: { x: -0.9, z: 3.6, yaw: 0.12, endX: -0.9, endZ: 3.6, endYaw: 0.12 },
    subtitles: [
      { start: 0.4, end: 3.5, speaker: "Pak Darmo", text: "Main breaker's up... let's see if the old shop still remembers how to shine." },
      { start: 4.0, end: 7.3, speaker: "Raka", text: "Both shutters clear! Haven't seen this floor lit up like this in years!" },
      { start: 7.8, end: 10.9, speaker: "Bu Ratna", text: "Even Jl. Kawi feels alive again! Fresh coffee's on me tonight, Pak!" },
      { start: 11.4, end: 14.7, speaker: "Pak Darmo", text: `${WORKSHOP_NAME} is officially back open. This bay's always yours.` },
    ],
    noises: [
      { at: 1.6, kind: "bell", lx: 0.3, lz: -1.8 },
      { at: 3.2, kind: "shovel", lx: -1.5, lz: -0.1 },
      { at: 11.5, kind: "bell", lx: -0.6, lz: 1.8 },
    ],
    workshopEvents: [
      { at: 0.0, open: [0.42, 0], look: "before" },
      { at: 1.6, look: "after", useChosenStyle: true },
      { at: 3.2, open: [1, 1], look: "after", useChosenStyle: true },
    ],
  },

  "scene-6a-delivery": {
    id: "scene-6a-delivery",
    title: "6a. Kayutangan Express Intro",
    glb: "/missions/anim/scene-6a-delivery.glb",
    duration: 4.2,
    origin: { x: DELIVERY_ORIGIN.x, z: DELIVERY_ORIGIN.z, facing: 0 },
    cuts: [
      { start: 0.0, end: 2.2, fov: 38 },
      { start: 2.2, end: 4.2, fov: 44 },
    ],
    actors: [{ role: "courier", who: "dito", colour: "#2a3340", x: 0, z: 0, yaw: Math.PI * 0.85 }],
    player: { x: -1.8, z: -0.2, yaw: -Math.PI * 0.45, endX: -1.8, endZ: -0.2, endYaw: -Math.PI * 0.45 },
    subtitles: [
      { start: 0.2, end: 2.1, speaker: "Mas Bagus", text: "Fresh brews for the motorbike run — slip past traffic and keep 'em steady." },
      { start: 2.2, end: 4.1, speaker: "Mas Bagus", text: "Zero bumps earns a Clean Ride Bonus and builds your streak!" },
    ],
  },

  "scene-6b-photo": {
    id: "scene-6b-photo",
    title: "6b. Malang Lens Intro",
    glb: "/missions/anim/scene-6b-photo.glb",
    duration: 4.2,
    origin: { x: PHOTO_GUIDE_SPOT.x, z: PHOTO_GUIDE_SPOT.z, facing: 0 },
    cuts: [
      { start: 0.0, end: 2.2, fov: 38 },
      { start: 2.2, end: 4.2, fov: 44 },
    ],
    actors: [{ role: "guide", who: "kiki", colour: "#4a5138", x: 0, z: 0, yaw: Math.PI * 1.15 }],
    player: { x: 1.8, z: -0.2, yaw: Math.PI * 0.45, endX: 1.8, endZ: -0.2, endYaw: Math.PI * 0.45 },
    subtitles: [
      { start: 0.2, end: 2.1, speaker: "Mbak Sekar", text: "Nine heritage corners across Malang — written clues only, no map pins!" },
      { start: 2.2, end: 4.1, speaker: "Mbak Sekar", text: "Frame the building cleanly in view and snap it straight into your Album." },
    ],
    noises: [{ at: 2.8, kind: "shutter", lx: 0, lz: 0 }],
  },
};

export const FILM_LIST: readonly FilmDef[] = [
  FILMS["scene-1-arrival"],
  FILMS["scene-2-parts"],
  FILMS["scene-3-testdrive"],
  FILMS["scene-4-choose"],
  FILMS["scene-5-reopen"],
  FILMS["scene-6a-delivery"],
  FILMS["scene-6b-photo"],
];

/** Converts scene-local (lx, lz) into Malang world (x, z) for a given film origin. */
export function fromFilmOrigin(origin: { x: number; z: number; facing: number }, lx: number, lz: number) {
  const c = Math.cos(origin.facing);
  const s = Math.sin(origin.facing);
  return {
    x: origin.x + c * lx + s * lz,
    z: origin.z - s * lx + c * lz,
  };
}

/** Finds the active camera cut for elapsed time `t` (clamped safely to first/last cut). */
export function cutAt(def: FilmDef, t: number): CutSpec {
  for (const cut of def.cuts) {
    if (t < cut.end) return cut;
  }
  return def.cuts[def.cuts.length - 1]!;
}

/** Finds the active subtitle cue for elapsed time `t`, or null if silent. */
export function subtitleAt(def: FilmDef, t: number): { speaker: string; text: string } | null {
  for (const cue of def.subtitles) {
    if (t >= cue.start && t <= cue.end) return { speaker: cue.speaker, text: cue.text };
  }
  return null;
}
