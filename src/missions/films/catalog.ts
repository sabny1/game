// Every scene as data: who stands where, what they do and say, and what the camera looks at.
// Metres and seconds. At the workshop x runs along its front, -z goes into the hall, and the
// street begins at z = 6.7. Heading 0 looks into the hall, PI at the street.
// Hour and weather are whatever they are in town right now.
import type { SceneSound } from "./sounds.ts";
import { CURB_HEIGHT } from "../../game/layout.ts";
import type { Noise } from "../../game/world.ts";
import { DELIVERY_ORIGIN, PHOTO_GUIDE_SPOT, WORKSHOP_NAME, WORKSHOP_SITE, type WorkshopStyle } from "../quests.ts";
import { STREET } from "../bengkel.ts";
import { nightFilms } from "./night.ts";
import type { Role, Spot3, Target } from "./acting.ts";
import type { Mood } from "./voice.ts";

export type FilmId =
  | "door"
  | "scene-1-shutter"
  | "night-0-plan"
  | "night-1-spy"
  | "night-1-key"
  | "night-2-decoy"
  | "night-2-galang"
  | "night-3-dark"
  | "night-3-mercy"
  | "scene-2-fitted"
  | "scene-3-startline"
  | "scene-3-finish"
  | "scene-4-choose"
  | "scene-5-night"
  | "scene-6a-delivery"
  | "scene-6b-photo";

export interface Shot {
  start: number;
  end: number;
  fov: number;
  fovTo?: number;
  from: Spot3;
  to?: Spot3;
  /** Looks here, and at the end of the shot there; `with` keeps a second one in the picture. */
  aim: Target;
  aimTo?: Target;
  with?: Target;
  share?: number;
  /** Goes along with somebody or a car: `from` and `to` are counted from there. */
  follow?: string;
  /** How far under the eyes it looks. */
  low?: number;
  linear?: true;
  shake?: number;
  /** The lamp of the crew: which side of the camera it stands (1 right), its colour and its strength. */
  lamp?: { side?: number; colour?: string; power?: number };
}
export interface Line {
  t: number;
  /** Until then the scene waits for the voice. */
  end: number;
  /** Whose body talks, if they are in the scene. */
  who: string;
  speaker: string;
  text: string;
  mood: Mood;
}
export interface CarDef {
  id: string;
  shape: string;
  colour: string;
  /** Takes shape and colour from the direction that was picked for the workshop. */
  style?: true;
  /** Who sits on it: a shape in vehicles.glb. */
  rider?: string;
  /** Seen from here on, and until then. */
  from?: number;
  until?: number;
  keys: readonly { t: number; x: number; z: number; heading: number; how?: "stop" | "go" | "roll" }[];
}
export interface ThingDef {
  kind: "camera" | "bag" | "wrench" | "thermos" | "phone" | "torch" | "papers";
  holder: string;
  /** What a torch is held at. */
  aim?: Target;
  hand: "r" | "l" | "both";
  from?: number;
  until?: number;
}
/** Something that stands in the scene, and where it goes: props.tsx draws it. */
export interface PropDef {
  kind: "engine" | "panel" | "lever" | "shutter" | "map";
  from?: number;
  until?: number;
  /** `turn` is its heading, `tip` how far it leans over its own cross axis, and `size` how much of its height there is. */
  keys: readonly { t: number; at: Spot3; turn?: number; tip?: number; size?: number }[];
}
export interface FilmDef {
  id: FilmId;
  title: string;
  duration: number;
  origin: { x: number; z: number; facing: number };
  floor: number;
  shots: readonly Shot[];
  /** Whoever is called "player" is the player, in their own clothes. */
  roles: readonly Role[];
  lines: readonly Line[];
  cars?: readonly CarDef[];
  things?: readonly ThingDef[];
  props?: readonly PropDef[];
  /** Words in the corner of the first picture: where this is. */
  place?: readonly [string, string];
  /** The mains fail, or come back: 1 is as always. It takes `over` seconds. */
  power?: readonly { t: number; to: number; over: number }[];
  /** A scene of the night, whatever hour it is. */
  night?: true;
  /** How far to either side cars are still seen. */
  wide?: number;
  /** The covered car in the hall: when Raka takes the hem, and when the cover is gone. */
  tarp?: { from: number; until: number };
  noises?: readonly { t: number; kind: Noise["kind"]; x: number; z: number }[];
  /** Recorded for this scene alone. */
  sound?: SceneSound;
  doors?: readonly [number, number];
  events?: readonly { t: number; open?: readonly [number, number]; look?: "before" | "after"; style?: true }[];
  /** How much stronger the lamp of the crew has to be here. */
  dim?: number;
  /** Not a scene to watch: it goes on until the game in it is over. See play.ts. */
  game?: true;
  /** Traffic in this circle waits elsewhere meanwhile. */
  quiet?: number;
  /** One picks a direction in this scene. The times at which the camera is with each of them. */
  choices?: Readonly<Record<WorkshopStyle, number>>;
  /** Where the player stands afterwards. */
  after?: readonly [number, number, number];
}

const { PI } = Math;
/** The cast, always in the same clothes. */
export const CAST = {
  darmo: { who: "slamet", colour: "#50606b" },
  raka: { who: "raka", colour: "#2a3340" },
  galang: { who: "eko", colour: "#5b2b28" },
  ratna: { who: "yati", colour: "#8a6f5c" },
  sari: { who: "sari", colour: "#4a5138" },
  budi: { who: "bima", colour: "#6d4a33" },
  lilis: { who: "wati", colour: "#8fa3a0" },
  bagus: { who: "dito", colour: "#2a3340" },
  sekar: { who: "kiki", colour: "#4a5138" },
  rudi: { who: "tono", colour: "#ffffff" },
  courier: { who: "yusuf", colour: "#ffffff" },
  guard: { who: "joko", colour: "#ffffff" },
  watch: { who: "dito", colour: "#1c1d20" },
} as const;
const role = (id: keyof typeof CAST, start: Role["start"], more: Partial<Role> = {}): Role => ({ id, ...CAST[id], start, ...more });
const player = (start: Role["start"], more: Partial<Role> = {}): Role => ({ id: "player", who: "", colour: "", start, ...more });

/** Galang's car, and the player's. */
export const RIVAL_CAR = { shape: "coupe", colour: "#c2560c" };
const OWN_COLOUR = "#4a0509";
/** The covered car in the second bay. */
export const OLD_CAR = { x: 0.55, z: -3.9, heading: PI, colour: "#5d6166" };
const AT_WORKSHOP = { origin: WORKSHOP_SITE, floor: CURB_HEIGHT };
const EAST = -PI / 2;

export const FILMS: Readonly<Record<FilmId, FilmDef>> = {
  // The player pulls along here, until it gives way. The first scene goes on from there.
  door: {
    id: "door",
    title: "",
    duration: 3600,
    game: true,
    ...AT_WORKSHOP,
    dim: 2.2,
    doors: [0.42, 0.15],
    events: [{ t: 0, look: "before" }],
    quiet: 60,
    roles: [
      role("darmo", [1.25, 0.34, 0], { looks: [{ t: 0, at: "shutter" }], does: [{ t: 0, end: 3600, what: "heave", at: "shutter" }] }),
      player([-0.1, 0.34, 0], { looks: [{ t: 0, at: "shutter" }], does: [{ t: 0, end: 3600, what: "heave", at: "shutter" }] }),
      role("raka", [-2.5, 2.3, -0.9], { looks: [{ t: 0, at: "shutter" }] }),
    ],
    shots: [{ start: 0, end: 3600, fov: 46, from: [3.9, 0.75, 2.7], aim: "darmo", with: "player", share: 0.45, low: 0.35 }],
    lines: [],
  },

  "scene-1-shutter": {
    id: "scene-1-shutter",
    title: "1. The Stuck Shutter",
    duration: 22.5,
    ...AT_WORKSHOP,
    dim: 2.2,
    doors: [0.42, 0.2],
    // Two goes that each gain a bit, and a third after which it runs up by itself.
    events: [{ t: 0, look: "before" }, { t: 0.55, open: [0.42, 0.29] }, { t: 2.0, open: [0.42, 0.56] }, { t: 3.05, open: [0.42, 1] }],
    quiet: 60,
    tarp: { from: 6.1, until: 10.9 },
    cars: [{ id: "rival", ...RIVAL_CAR, keys: [{ t: 12.3, x: -19, z: STREET ? 10.9 + STREET : 9.4, heading: EAST }, { t: 14.9, x: 0.7, z: 9.4, heading: EAST, how: "stop" }] }],
    roles: [
      role("darmo", [1.25, 0.34, 0], {
        walks: [{ t: 3.75, to: [1.55, 0.85], pace: 0.7, facing: 0 }, { t: 6.1, to: [2.0, 0.9], snap: 0.35 }, { t: 19, to: [2.4, 2.4], snap: 2.4 }, { t: 19.3, to: [1.75, 3.0], pace: 1.1 }],
        faces: [{ t: 0, to: 0 }, { t: 4.55, to: 0.5 }, { t: 6.1, to: 0.35 }, { t: 12.7, to: "rival" }, { t: 15.9, to: "galang" }, { t: 19, to: 2.3 }],
        looks: [{ t: 0, at: "shutter" }, { t: 4.3, at: "player" }, { t: 6.1, at: [0.55, 0.9, -3.9] }, { t: 12.8, at: "rival" }, { t: 15.5, at: "galang" }, { t: 19.3, at: "raka" }],
        does: [{ t: 0, end: 3.6, what: "heave", at: "shutter" }, { t: 10.3, end: 12.3, what: "heart" }, { t: 15.5, end: 18.9, what: "crossed" }, { t: 20.5, end: 22.5, what: "nod" }],
      }),
      player([-0.1, 0.34, 0], {
        walks: [{ t: 3.85, to: [-0.3, 0.9], pace: 0.7, facing: 0 }, { t: 6.1, to: [-0.9, 0.8], snap: -0.3 }],
        faces: [{ t: 0, to: 0 }, { t: 4.6, to: -0.9 }, { t: 6.1, to: -0.3 }, { t: 12.4, to: "rival" }, { t: 15.9, to: "galang" }, { t: 19.5, to: "raka" }],
        looks: [{ t: 0, at: "shutter" }, { t: 5.2, at: "darmo" }, { t: 6.1, at: [0.55, 0.9, -3.9] }, { t: 12.85, at: "rival" }, { t: 15.5, at: "galang" }, { t: 19.1, at: "raka" }],
        does: [{ t: 0, end: 3.6, what: "heave", at: "shutter" }, { t: 5.3, end: 6.1, what: "hips" }, { t: 16.4, end: 18.9, what: "hips" }],
      }),
      role("raka", [-2.5, 2.3, -0.9], {
        walks: [{ t: 6.1, to: [-0.49, -6.39], snap: -2.65 }, { t: 6.15, to: [-0.49, -2.39], pace: 0.86, facing: -2.65 }, { t: 12.4, to: [3.1, 3.0], snap: 2.6 }, { t: 19, to: [0.15, 3.3], snap: -2.4 }],
        faces: [{ t: 6.1, to: -2.65 }, { t: 12.4, to: "rival" }, { t: 15.9, to: "galang" }, { t: 19.7, to: -2.0 }],
        looks: [{ t: 0, at: "shutter" }, { t: 6.1, at: "hem" }, { t: 12.7, at: "rival" }, { t: 15.5, at: "galang" }, { t: 19.1, at: "galang" }, { t: 20.3, at: "darmo" }],
        does: [{ t: 3.3, end: 5.6, what: "clap" }, { t: 6.1, end: 10.9, what: "roll", at: "hem" }, { t: 19.2, end: 20.2, what: "point", at: "galang" }, { t: 20.4, end: 22.3, what: "offer" }],
      }),
      role("galang", [2.4, 30, PI], {
        walks: [{ t: 15.1, to: [2.3, 7.9], snap: PI }, { t: 15.15, to: [1.0, 4.7], pace: 1.35 }, { t: 19, to: [2.9, 5.7], snap: 0.6 }],
        faces: [{ t: 15.1, to: "darmo" }],
        looks: [{ t: 15.1, at: [0.55, 1, -3.9] }, { t: 16.7, at: "darmo" }, { t: 19, at: "raka" }],
        does: [{ t: 16.8, end: 18, what: "offer" }, { t: 18, end: 19.2, what: "laugh" }, { t: 19.3, end: 22.5, what: "hips" }],
      }),
    ],
    shots: [
      { start: 0, end: 4.12, fov: 46, fovTo: 43, from: [3.9, 0.75, 2.7], to: [3.4, 0.92, 2.35], aim: "darmo", with: "player", share: 0.45, low: 0.35 },
      { start: 4.12, end: 6.1, fov: 34, fovTo: 31, from: [0.0, 1.5, -0.55], to: [0.12, 1.52, -0.42], aim: "darmo", low: 0.13, lamp: { side: -1, colour: "#ffcf98", power: 1.3 } },
      { start: 6.1, end: 10.9, fov: 27, fovTo: 33, from: [1.55, 1.9, -1.9], to: [1.6, 1.75, 0.2], aim: "raka", with: "hem", share: 0.4, low: 0.2, lamp: { side: -1, power: 2.6 } },
      { start: 10.9, end: 12.4, fov: 36, fovTo: 32, from: [1.15, 1.5, -1.25], to: [1.25, 1.52, -1.05], aim: "darmo", low: 0.17, lamp: { side: -1, colour: "#ffcf98", power: 1.15 } },
      { start: 12.4, end: 15.1, fov: 44, from: [0.2, 1.45, -1.9], to: [0.35, 1.5, -1.5], aim: "player", aimTo: "rival", low: 0.1 },
      { start: 15.1, end: 17.1, fov: 30, fovTo: 27, from: [1.5, 1.68, -0.6], to: [1.55, 1.64, -0.3], aim: "galang", low: 0.14 },
      { start: 17.1, end: 19, fov: 31, fovTo: 28, from: [1.42, 1.56, 2.45], to: [1.38, 1.56, 2.6], aim: "galang", low: 0.13, lamp: { side: -1, power: 2.6 } },
      { start: 19, end: 20.7, fov: 40, fovTo: 38, from: [0.75, 1.42, 7.0], to: [0.78, 1.46, 6.7], aim: "raka", with: "darmo", share: 0.5, low: 0.2 },
      { start: 20.7, end: 22.5, fov: 34, fovTo: 31, from: [1.4, 1.5, 5.15], to: [1.36, 1.52, 5.0], aim: "raka", low: 0.13 },
    ],
    lines: [
      { t: 3.2, end: 6, who: "darmo", speaker: "Pak Darmo", text: "There she goes! Six months stuck, and all it needed was you.", mood: "proud" },
      { t: 6.9, end: 12.3, who: "darmo", speaker: "Pak Darmo", text: "My last build. Bos Rudi took her engine for a debt I had already paid.", mood: "tender" },
      { t: 15.6, end: 18.9, who: "galang", speaker: "Galang", text: "That engine? It goes in my car tomorrow night. Boss's orders, old man.", mood: "teasing" },
      { t: 19.2, end: 22.4, who: "raka", speaker: "Raka", text: "Tomorrow night? Then we take it back tonight!", mood: "excited" },
    ],
    // The shutter: scripts/missions-shutter-sound.py knows the three pulls above.
    sound: { file: "shutter.wav", loud: 0.5 },
    noises: [{ t: 14.2, kind: "horn", x: 0, z: 9 }],
    after: [-0.9, 2.6, -0.3],
  },

  ...nightFilms(role, player, RIVAL_CAR, OWN_COLOUR),

  "scene-2-fitted": {
    id: "scene-2-fitted",
    title: "2. She Is Home",
    duration: 14.4,
    ...AT_WORKSHOP,
    dim: 2.2,
    quiet: 60,
    doors: [0.42, 1],
    events: [{ t: 0, open: [0.42, 1], look: "before" }],
    tarp: { from: -9, until: -8 },
    cars: [{ id: "mine", shape: "coupe", colour: OWN_COLOUR, keys: [{ t: 0, x: 0.55, z: 3.9, heading: 0 }] }],
    things: [{ kind: "wrench", holder: "darmo", hand: "r", until: 7.9 }],
    // Both lean over the bonnet from either side of it.
    roles: [
      role("raka", [1.81, 2.62, -EAST], {
        looks: [{ t: 0, at: [1.0, 0.75, 2.5] }, { t: 1.2, at: "darmo" }, { t: 3.4, at: [1.0, 0.75, 2.5] }, { t: 5.9, at: "darmo" }],
        does: [{ t: 0, end: 20, what: "palm", at: [1.32, 0, 2.42] }, { t: 0, end: 20, what: "palm", at: [1.32, 0, 2.86], left: true, pats: [1.55, 1.95, 13.9] }, { t: 6.8, end: 7.8, what: "nod" }],
      }),
      role("darmo", [-0.74, 2.62, EAST], {
        walks: [{ t: 7.9, to: [-1.05, 2.0], snap: 2.75 }],
        faces: [{ t: 7.9, to: "player" }],
        looks: [{ t: 0, at: [0.1, 0.75, 2.5] }, { t: 3.9, at: "raka" }, { t: 4.7, at: [0.1, 0.75, 2.5] }, { t: 5.7, at: "raka" }, { t: 7.9, at: [-1.12, 1.1, 2.35] }, { t: 8.8, at: "player" }, { t: 9.5, at: [-1.12, 1.12, 2.35] }, { t: 10.7, at: "player" }, { t: 12.1, at: [0.3, 0.7, 2.4] }, { t: 12.9, at: "player" }],
        does: [{ t: 0, end: 5.45, what: "palm", at: [-0.29, 0, 2.42], left: true, pats: [3.35] }, { t: 7.9, end: 9.1, what: "rub" }, { t: 9.2, end: 10.8, what: "palms" }],
      }),
      player([-1.75, 3.95, -0.55], {
        looks: [{ t: 0, at: "raka" }, { t: 2.9, at: "darmo" }],
        does: [{ t: -1, end: 5, what: "hips" }, { t: 13.2, end: 14.4, what: "nod" }],
      }),
    ],
    shots: [
      { start: 0, end: 1.35, fov: 38, fovTo: 36, from: [0.35, 1.5, -1.0], to: [0.4, 1.46, -0.7], aim: "raka", with: "darmo", share: 0.5, low: 0.3 },
      { start: 1.35, end: 2.95, fov: 32, fovTo: 29, from: [0.3, 1.4, 1.35], to: [0.36, 1.4, 1.45], aim: "raka", low: 0.15 },
      { start: 2.95, end: 5.65, fov: 36, fovTo: 33, from: [1.0, 1.35, 1.15], to: [0.9, 1.35, 1.25], aim: "darmo", low: 0.2, lamp: { power: 1.7 } },
      { start: 5.65, end: 7.9, fov: 32, fovTo: 29, from: [0.62, 1.5, 1.75], to: [0.58, 1.5, 1.8], aim: "darmo", low: 0.13, lamp: { power: 1.7 } },
      { start: 7.9, end: 10.9, fov: 38, fovTo: 35, from: [-2.5, 1.6, 4.35], to: [-2.45, 1.58, 4.2], aim: "darmo", low: 0.22 },
      { start: 10.9, end: 14.4, fov: 33, fovTo: 29, from: [-1.85, 1.5, 3.55], to: [-1.8, 1.5, 3.4], aim: "darmo", low: 0.14 },
    ],
    // As long as the voices take.
    lines: [
      { t: 0.25, end: 2.8, who: "raka", speaker: "Raka", text: "Forty years old, and she fits like she was born here!", mood: "excited" },
      { t: 2.9, end: 7.95, who: "darmo", speaker: "Pak Darmo", text: "Zero four one seven. I stamped that number myself. Welcome home.", mood: "warm" },
      { t: 9.3, end: 13.9, who: "darmo", speaker: "Pak Darmo", text: "Now these hands need coffee, or that last bolt stays loose.", mood: "tired" },
    ],
    after: [-1.75, 3.95, -0.55],
  },

  "scene-3-startline": {
    id: "scene-3-startline",
    title: "3. Malam Roda Teduh",
    duration: 17,
    ...AT_WORKSHOP,
    dim: 0.8,
    quiet: 120,
    cars: [
      { id: "rival", ...RIVAL_CAR, keys: [{ t: 0, x: -3.4, z: 10.9 + STREET, heading: EAST }, { t: 2.3, x: 2.1, z: 10.9 + STREET, heading: EAST, how: "stop" }] },
      { id: "mine", shape: "coupe", colour: OWN_COLOUR, keys: [{ t: 0, x: 2.1, z: 14.7 + STREET, heading: EAST }] },
    ],
    roles: [
      // Out of his car for a word, and back in it after the cut.
      role("galang", [2.4, 30 + STREET, PI], {
        walks: [{ t: 6.7, to: [2.75, 12.35 + STREET], snap: PI + 0.25 }, { t: 9.7, to: [2.4, 30 + STREET], snap: PI }],
        looks: [{ t: 6.7, at: [6, 1.5, 6 + STREET] }, { t: 7.5, at: [3.6, 1.35, 15.2 + STREET] }],
        does: [{ t: 6.7, end: 8.3, what: "crossed" }, { t: 8.3, end: 9.7, what: "no" }],
      }),
      role("raka", [9.2, 12.8 + STREET, PI / 2], {
        looks: [{ t: 0, at: "rival" }, { t: 10.3, at: [2.1, 1, 14.7 + STREET] }, { t: 11, at: [24, 2, 10 + STREET] }, { t: 12.1, at: [2.1, 1, 14.7 + STREET] }, { t: 13.3, at: "rival" }, { t: 15, at: [2.1, 1, 13 + STREET] }],
        does: [{ t: 0, end: 2.4, what: "guide" }, { t: 9.8, end: 10.7, what: "one" }, { t: 10.8, end: 12.1, what: "point", at: [40, 3, 11 + STREET], left: true }, { t: 14.6, end: 17.4, what: "raise" }],
      }),
      role("darmo", [6.6, 5.6 + STREET, 2.4], { faces: [{ t: 0, to: "rudi" }, { t: 9.7, to: [3, 1, 13 + STREET] }], looks: [{ t: 0, at: "rudi" }, { t: 9.8, at: [2.1, 0.9, 14.7 + STREET] }, { t: 11.4, at: "raka" }], does: [{ t: 0, end: 17.4, what: "crossed" }] }),
      role("rudi", [5.3, 6.7 + STREET, -0.8], { faces: [{ t: 0, to: "darmo" }, { t: 9.7, to: [3, 1, 13 + STREET] }], looks: [{ t: 0, at: "rival" }, { t: 2.7, at: "darmo" }, { t: 9.8, at: "rival" }], does: [{ t: 4.4, end: 6.5, what: "offer" }] }),
      role("ratna", [7.9, 5.8 + STREET, PI], { faces: [{ t: 0, to: [4, 1, 13 + STREET] }], looks: [{ t: 0, at: "rival" }, { t: 2.8, at: "rudi" }, { t: 10.9, at: "raka" }], does: [{ t: 0.6, end: 2.6, what: "clap" }, { t: 14.6, end: 17.4, what: "cheer" }] }),
      role("sekar", [4.4, 20.9 + STREET, 0], { faces: [{ t: 0, to: [3, 1, 13 + STREET] }], looks: [{ t: 0, at: "rival" }], does: [{ t: 0, end: 17.4, what: "camera" }] }),
      role("budi", [6, 21 + STREET, 0], { faces: [{ t: 0, to: [4, 1, 13 + STREET] }], looks: [{ t: 0, at: "rival" }, { t: 11.4, at: "raka" }], does: [{ t: 2, end: 10, what: "crossed" }, { t: 14.8, end: 17.4, what: "cheer" }] }),
    ],
    things: [{ kind: "camera", holder: "sekar", hand: "both" }],
    shots: [
      { start: 0, end: 2.6, fov: 40, from: [8.4, 0.5, 13.4 + STREET], to: [7.5, 0.6, 13.2 + STREET], aim: [1.6, 0.75, 11.4 + STREET], aimTo: [2.4, 0.75, 11.8 + STREET] },
      { start: 2.6, end: 6.7, fov: 33, fovTo: 27, from: [7.3, 1.55, 5.78 + STREET], to: [7.12, 1.55, 5.88 + STREET], aim: "rudi", low: 0.12, lamp: { side: -1, colour: "#ffcf98", power: 1.5 } },
      { start: 6.7, end: 9.7, fov: 34, fovTo: 28, from: [4.2, 1.42, 14.9 + STREET], to: [4.05, 1.42, 14.75 + STREET], aim: "galang", low: 0.13, lamp: { power: 1.3 } },
      { start: 9.7, end: 12.15, fov: 36, fovTo: 33, from: [6.7, 1.42, 13.5 + STREET], to: [6.85, 1.45, 13.4 + STREET], aim: "raka", low: 0.2, lamp: { power: 1.3 } },
      { start: 12.15, end: 14.5, fov: 30, fovTo: 27, from: [7.0, 1.5, 12.3 + STREET], to: [7.1, 1.5, 12.35 + STREET], aim: "raka", low: 0.13, lamp: { side: -1, power: 1.3 } },
      { start: 14.5, end: 17, fov: 46, fovTo: 40, from: [-5.6, 1.5, 12.8 + STREET], to: [-4.2, 1.15, 12.8 + STREET], aim: "raka", low: 0.3 },
    ],
    lines: [
      { t: 2.8, end: 6.6, who: "rudi", speaker: "Bos Rudi", text: "If he wins, this workshop is mine. A deal is a deal, old man.", mood: "firm" },
      { t: 6.9, end: 9.6, who: "galang", speaker: "Galang", text: "I owe him too. So don't you dare slow down for me.", mood: "firm" },
      { t: 9.9, end: 14.35, who: "raka", speaker: "Raka", text: "One lap! Kayutangan, Semeru, Bromo, and home. Keep it clean, both of you!", mood: "firm" },
    ],
    noises: [{ t: 1.9, kind: "horn", x: 2, z: 11 + STREET }, { t: 14.7, kind: "whistle", x: 9, z: 12.7 + STREET }],
  },

  "scene-3-finish": {
    id: "scene-3-finish",
    title: "4. The Number on the Engine",
    duration: 22.6,
    ...AT_WORKSHOP,
    dim: 2.0,
    quiet: 60,
    cars: [{ id: "rival", ...RIVAL_CAR, keys: [{ t: 0, x: -19, z: 10.9 + STREET, heading: EAST }, { t: 3.6, x: 3.4, z: 9.2, heading: EAST, how: "stop" }] }],
    things: [{ kind: "papers", holder: "darmo", hand: "r", from: 7.6, until: 16.8 }],
    roles: [
      player([-0.45, 4.4, -2.35], {
        faces: [{ t: 0, to: -2.35 }, { t: 3.95, to: "rudi" }, { t: 16.8, to: [-0.7, 1, 6.4] }],
        looks: [{ t: 0, at: "raka" }, { t: 1.9, at: [0.6, 1.5, 8] }, { t: 2.7, at: "raka" }, { t: 3.9, at: "rudi" }, { t: 8, at: "darmo" }, { t: 12.6, at: "galang" }, { t: 14.8, at: "rudi" }, { t: 17, at: "darmo" }],
        does: [{ t: 0.4, end: 2.9, what: "cheer", much: 0.85 }, { t: 4.4, end: 12, what: "hips" }],
      }),
      role("raka", [2.6, 2.6, 2.4], {
        walks: [{ t: 0, to: [0.75, 4.15], pace: 2.6 }],
        faces: [{ t: 0, to: 2.35 }, { t: 3.95, to: "rudi" }],
        looks: [{ t: 0, at: "player" }, { t: 2.3, at: [0.4, 1.5, 8] }, { t: 3.2, at: "player" }, { t: 4, at: "rudi" }, { t: 8, at: "darmo" }, { t: 12.6, at: "galang" }, { t: 14.8, at: "rudi" }, { t: 17, at: "darmo" }],
        does: [{ t: 2.5, end: 3.9, what: "cheer" }, { t: 5.4, end: 14.6, what: "crossed" }, { t: 14.9, end: 16.7, what: "wave" }],
      }),
      role("darmo", [-1.65, 4.9, -2.6], {
        faces: [{ t: 0, to: "player" }, { t: 3.95, to: "rudi" }, { t: 16.7, to: "galang" }],
        looks: [{ t: 0, at: "player" }, { t: 4.2, at: "rudi" }, { t: 9.2, at: [-1.2, 1.1, 5.3] }, { t: 10.3, at: "rudi" }, { t: 12.7, at: "galang" }, { t: 14.8, at: "rudi" }, { t: 16.8, at: "galang" }],
        does: [{ t: 0.2, end: 3.4, what: "clap" }, { t: 4, end: 7.4, what: "crossed" }, { t: 7.5, end: 16.8, what: "hold" }, { t: 20.7, end: 22, what: "nod" }],
      }),
      role("ratna", [2.7, 3.4, 2.2], { faces: [{ t: 0, to: "player" }, { t: 4.6, to: "rudi" }], does: [{ t: 0, end: 3.6, what: "clap" }, { t: 15, end: 16.7, what: "clap" }] }),
      role("rudi", [2.4, 31, PI], {
        walks: [{ t: 3.95, to: [0.9, 8.1], snap: 0.4 }, { t: 4, to: [0.5, 6.7], pace: 0.95 }, { t: 14.75, to: [-6.5, 10.6], pace: 1.5 }],
        faces: [{ t: 4, to: "darmo" }],
        looks: [{ t: 3.95, at: "darmo" }, { t: 12.9, at: "galang" }, { t: 14.6, at: [-8, 1.4, 12] }],
        does: [{ t: 5.2, end: 6.9, what: "point", at: [0.5, 0.8, 0] }],
      }),
      role("galang", [2.4, 30, PI], {
        walks: [{ t: 3.95, to: [3.4, 7.4], snap: 0.9 }, { t: 12.4, to: [1.95, 6.15], pace: 1.2 }, { t: 16.7, to: [1.15, 6.0], snap: 0.9 }],
        faces: [{ t: 4, to: "darmo" }, { t: 12.5, to: "rudi" }, { t: 14.9, to: "darmo" }],
        looks: [{ t: 3.95, at: "rudi" }, { t: 8, at: "darmo" }, { t: 12.5, at: "rudi" }, { t: 16.7, at: "darmo" }],
        does: [{ t: 4, end: 12, what: "crossed" }, { t: 17.2, end: 19.2, what: "heart" }, { t: 20.9, end: 22.4, what: "nod" }],
      }),
    ],
    shots: [
      { start: 0, end: 3.95, fov: 42, fovTo: 37, from: [2.6, 1.3, 8.6], to: [2.2, 1.4, 7.9], aim: "player", with: "raka", share: 0.5, low: 0.25, lamp: { power: 2.6 } },
      { start: 3.95, end: 7.6, fov: 37, fovTo: 30, from: [0.1, 1.48, 4.1], to: [0.13, 1.48, 4.4], aim: "rudi", low: 0.14, lamp: { colour: "#c9d8f5", power: 1.2 } },
      { start: 7.6, end: 12.5, fov: 34, fovTo: 27, from: [0.2, 1.5, 6.0], to: [0.05, 1.5, 5.95], aim: "darmo", low: 0.13, lamp: { power: 1.2 } },
      { start: 12.5, end: 14.7, fov: 34, fovTo: 29, from: [-0.45, 1.45, 5.2], to: [-0.35, 1.45, 5.25], aim: "galang", with: "rudi", share: 0.2, low: 0.12, lamp: { power: 1.2 } },
      { start: 14.7, end: 16.7, fov: 40, fovTo: 37, from: [1.7, 1.55, 3.0], to: [1.65, 1.55, 3.1], aim: "rudi", low: 0.2, lamp: { power: 1.5 } },
      { start: 16.7, end: 20.8, fov: 33, fovTo: 29, from: [0.95, 1.5, 5.45], to: [0.75, 1.5, 5.4], aim: "darmo", low: 0.15, lamp: { power: 1.2 } },
      { start: 20.8, end: 22.6, fov: 32, from: [0.08, 1.38, 3.35], to: [0.09, 1.38, 3.45], aim: "galang", low: 0.14, lamp: { power: 1.2 } },
    ],
    lines: [
      { t: 0.7, end: 2.6, who: "raka", speaker: "Raka", text: "Home first! Did you hear the whole street?", mood: "excited" },
      { t: 4.2, end: 7.5, who: "rudi", speaker: "Bos Rudi", text: "That engine is still mine. I can take it whenever I want.", mood: "firm" },
      { t: 7.8, end: 12.4, who: "darmo", speaker: "Pak Darmo", text: "Read the number, Rudi. It is on my papers. You own nothing here.", mood: "proud" },
      { t: 12.8, end: 14.6, who: "galang", speaker: "Galang", text: "And I am done driving for you.", mood: "firm" },
      { t: 17, end: 20.7, who: "darmo", speaker: "Pak Darmo", text: "Bring yours on Monday, kid. The left rear is singing.", mood: "warm" },
    ],
    noises: [{ t: 0.3, kind: "whistle", x: 2, z: 4 }, { t: 1.2, kind: "horn", x: -6, z: 10 }],
    after: [-0.45, 4.4, -0.2],
  },

  "scene-4-choose": {
    id: "scene-4-choose",
    title: "5. Three Visions for the Garage",
    duration: 12,
    ...AT_WORKSHOP,
    dim: 2.6,
    choices: { race: 2, restore: 6, daily: 10 },
    // Everybody makes their case to the player, who stands where the camera is.
    roles: [
      role("raka", [-3.0, 2.3, PI], { faces: [{ t: 0, to: "player" }], looks: [{ t: 0, at: "player" }, { t: 4, at: "darmo" }, { t: 8, at: "sari" }], does: [{ t: 4, end: 12, what: "hips" }] }),
      role("darmo", [0.4, 1.9, PI], { faces: [{ t: 0, to: "player" }], looks: [{ t: 0, at: "raka" }, { t: 4, at: "player" }, { t: 8, at: "sari" }], does: [{ t: 0, end: 4, what: "crossed" }, { t: 8, end: 12, what: "crossed" }] }),
      role("sari", [3.4, 2.2, PI], { faces: [{ t: 0, to: "player" }], looks: [{ t: 0, at: "raka" }, { t: 4, at: "darmo" }, { t: 8, at: "player" }] }),
      player([0.7, 5.3, 0], { looks: [{ t: 0, at: "raka" }, { t: 4, at: "darmo" }, { t: 8, at: "sari" }] }),
    ],
    shots: [
      { start: 0, end: 4, fov: 33, from: [-1.0, 1.45, 4.5], aim: "raka", low: 0.34, lamp: { side: -1, colour: "#ffb9a4", power: 1.7 } },
      { start: 4, end: 8, fov: 33, from: [0.62, 1.45, 4.75], aim: "darmo", low: 0.34, lamp: { colour: "#ffcf98", power: 1.7 } },
      { start: 8, end: 12, fov: 33, from: [1.7, 1.45, 4.5], aim: "sari", low: 0.34, lamp: { colour: "#d9f2ec", power: 0.7 } },
    ],
    lines: [
      { t: 0, end: 4, who: "raka", speaker: "Raka · Track and night tuning", text: "Red neon, slick tyres, a home for every night driver in Malang!", mood: "excited" },
      { t: 4, end: 8, who: "darmo", speaker: "Pak Darmo · Classic restoration", text: "Amber light and honest hands. Old cars deserve a second life.", mood: "tender" },
      { t: 8, end: 12, who: "sari", speaker: "Mbak Sari · Community garage", text: "Teal lights, open doors, fair prices. Everybody rides, so everybody's welcome.", mood: "warm" },
    ],
    after: [0.7, 5.3, 0],
  },

  "scene-5-night": {
    id: "scene-5-night",
    title: `6. ${WORKSHOP_NAME} Reopens`,
    duration: 21.8,
    ...AT_WORKSHOP,
    dim: 1.7,
    doors: [0.42, 1],
    events: [{ t: 0, open: [0.42, 1], look: "before" }, { t: 4.3, open: [1, 1], look: "after", style: true }],
    quiet: 60,
    cars: [
      { id: "project", shape: "coupe", colour: OLD_CAR.colour, style: true, keys: [{ t: 6.6, x: OLD_CAR.x, z: OLD_CAR.z, heading: PI }, { t: 10.7, x: 1.4, z: 3.2, heading: PI * 0.88 }] },
      { id: "rival", ...RIVAL_CAR, keys: [{ t: 11.3, x: -19, z: 10.9 + STREET, heading: EAST }, { t: 13.2, x: -2.6, z: 9.2, heading: EAST, how: "stop" }] },
    ],
    roles: [
      // At the switch by the door, then beside the car, and after a cut face to face with Galang.
      role("darmo", [2.72, 0.62, 0.75], {
        walks: [{ t: 4.6, to: [3.6, 2.4], pace: 1.1 }, { t: 13.4, to: [-0.75, 3.7], snap: PI }],
        faces: [{ t: 4.6, to: PI }, { t: 6.6, to: "project" }, { t: 13.4, to: "galang" }, { t: 19, to: 0 }],
        looks: [{ t: 0, at: [2.4, 1.45, 0] }, { t: 1.2, at: [0.6, 1.9, 2.2] }, { t: 2.7, at: "raka" }, { t: 3.8, at: [2.4, 1.45, 0] }, { t: 4.7, at: [0, 4.6, 0] }, { t: 7, at: "project" }, { t: 13.4, at: "galang" }, { t: 19.2, at: [0, 4.4, 0] }],
        does: [{ t: 7.2, end: 10.4, what: "heart" }, { t: 16.7, end: 17.9, what: "nod" }, { t: 19.2, end: 22, what: "hips" }],
      }),
      role("raka", [0.1, 6.6, 0], {
        walks: [{ t: 13.4, to: [-2.3, 3.0], snap: PI }],
        faces: [{ t: 0, to: 0 }, { t: 13.4, to: "galang" }, { t: 19, to: 0 }],
        looks: [{ t: 0, at: "darmo" }, { t: 4.5, at: [0, 4.6, 0] }, { t: 6.6, at: "project" }, { t: 11.4, at: "rival" }, { t: 13.4, at: "galang" }, { t: 19.2, at: [0, 4.4, 0] }],
        does: [{ t: 6.7, end: 10.5, what: "guide" }, { t: 10.6, end: 11.4, what: "cheer" }, { t: 19.2, end: 22, what: "cheer" }],
      }),
      role("ratna", [4.8, 3.6, 0.6], { faces: [{ t: 0, to: "darmo" }, { t: 6.6, to: "project" }], looks: [{ t: 4.5, at: [0, 4.6, 0] }, { t: 7, at: "project" }, { t: 13.4, at: "galang" }], does: [{ t: 4.7, end: 6.6, what: "clap" }, { t: 10.6, end: 13, what: "clap" }, { t: 19.2, end: 22, what: "clap" }] }),
      player([-2.9, 4.9, -0.4], { faces: [{ t: 0, to: -0.4 }, { t: 13.4, to: "galang" }, { t: 19, to: -0.3 }], looks: [{ t: 0, at: "darmo" }, { t: 4.5, at: [0, 4.6, 0] }, { t: 6.8, at: "project" }, { t: 13.4, at: "galang" }, { t: 16.6, at: "darmo" }, { t: 19.2, at: [0, 4.4, 0] }], does: [{ t: 10.8, end: 12.4, what: "clap" }] }),
      role("galang", [2.4, 30, 0], {
        walks: [{ t: 13.4, to: [-0.5, 7.9], snap: 0 }, { t: 13.45, to: [-0.55, 5.95], pace: 1.2 }],
        faces: [{ t: 13.4, to: "darmo" }],
        looks: [{ t: 13.4, at: [0, 4.6, 0] }, { t: 14.4, at: "darmo" }, { t: 19.2, at: [0, 4.4, 0] }],
        does: [{ t: 18.2, end: 19, what: "nod" }],
      }),
    ],
    shots: [
      { start: 0, end: 4.05, fov: 33, fovTo: 30, from: [1.45, 1.5, 1.5], to: [1.5, 1.5, 1.35], aim: "darmo", low: 0.17, lamp: { side: -1, power: 1.2 } },
      { start: 4.05, end: 6.6, fov: 50, fovTo: 46, from: [3.6, 1.15, 10.6], to: [3.0, 1.45, 9.4], aim: [0.2, 2.5, 0], aimTo: [0, 3.0, 0] },
      { start: 6.6, end: 8.9, fov: 44, from: [-1.7, 0.65, 3.4], to: [-1.5, 0.75, 4.2], aim: "project", low: 0 },
      { start: 8.9, end: 11.4, fov: 38, fovTo: 34, from: [2.9, 1.45, 5.2], to: [2.75, 1.45, 5.35], aim: "raka", low: 0.22 },
      { start: 11.4, end: 13.4, fov: 40, from: [3.3, 1.35, 6.2], to: [3.2, 1.35, 6.2], aim: [-4.5, 0.9, 9.3], aimTo: [-2.2, 0.8, 9.2] },
      { start: 13.4, end: 16.6, fov: 38, fovTo: 33, from: [-0.05, 1.42, 3.2], to: [-0.1, 1.42, 3.35], aim: "galang", low: 0.16, lamp: { power: 1.2 } },
      { start: 16.6, end: 19, fov: 33, fovTo: 30, from: [0.68, 1.5, 6.05], to: [0.62, 1.5, 5.95], aim: "darmo", low: 0.15, lamp: { side: -1, power: 0.8 } },
      { start: 19, end: 21.8, fov: 46, fovTo: 52, from: [3.0, 1.6, 10.6], to: [4.6, 2.6, 12.4], aim: [0, 2.5, 0] },
    ],
    lines: [
      { t: 0.5, end: 4, who: "darmo", speaker: "Pak Darmo", text: "Forty years on this street. Let's wake it up.", mood: "tender" },
      { t: 9.1, end: 11.1, who: "raka", speaker: "Raka", text: "Come on... easy... easy... beautiful!", mood: "excited" },
      { t: 14.4, end: 16.45, who: "galang", speaker: "Galang", text: "Pak? Is there room for one more car?", mood: "sorry" },
      { t: 16.75, end: 18.9, who: "darmo", speaker: "Pak Darmo", text: "Always. Bring her in, kid.", mood: "warm" },
    ],
    noises: [{ t: 4.35, kind: "bell", x: 0, z: 0 }, { t: 12.6, kind: "horn", x: -4, z: 9 }],
    after: [-2.9, 4.9, -0.4],
  },

  "scene-6a-delivery": {
    id: "scene-6a-delivery",
    title: "Kayutangan Express",
    duration: 8,
    origin: { x: DELIVERY_ORIGIN.x, z: DELIVERY_ORIGIN.z, facing: 0 },
    floor: CURB_HEIGHT,
    things: [{ kind: "bag", holder: "bagus", hand: "r" }],
    roles: [
      role("bagus", [0.9, -0.5, 1.4], {
        walks: [{ t: 0, to: [0, -0.1], pace: 1.2 }],
        faces: [{ t: 0, to: "player" }],
        looks: [{ t: 0, at: "player" }, { t: 3.75, at: [6, 1, 5] }, { t: 4.7, at: "player" }, { t: 6.2, at: [-0.4, 0.95, -0.2] }, { t: 6.9, at: "player" }],
        does: [{ t: -1, end: 9, what: "hold" }, { t: 6.4, end: 7.6, what: "no" }],
      }),
      player([-1.5, -0.2, EAST], { looks: [{ t: 0, at: "bagus" }], does: [{ t: 6.6, end: 7.8, what: "nod" }] }),
    ],
    shots: [
      { start: 0, end: 3.85, fov: 38, fovTo: 35, from: [-2.35, 1.56, 0.38], to: [-2.2, 1.55, 0.42], aim: "bagus", low: 0.24 },
      { start: 3.85, end: 8, fov: 32, fovTo: 28, from: [-1.3, 1.45, 0.62], to: [-1.25, 1.47, 0.58], aim: "bagus", low: 0.18 },
    ],
    lines: [
      { t: 0.35, end: 3.8, who: "bagus", speaker: "Mas Bagus", text: "Perfect timing! This order is hot and I'm out of riders.", mood: "excited" },
      { t: 4.1, end: 7.5, who: "bagus", speaker: "Mas Bagus", text: "Slip past traffic, close as you dare. Just don't spill it!", mood: "teasing" },
    ],
    after: [-1.5, -0.2, EAST],
  },

  "scene-6b-photo": {
    id: "scene-6b-photo",
    title: "Malang Lens",
    duration: 8.6,
    origin: { x: PHOTO_GUIDE_SPOT.x, z: PHOTO_GUIDE_SPOT.z, facing: 0 },
    floor: CURB_HEIGHT,
    things: [{ kind: "camera", holder: "sekar", hand: "r" }],
    roles: [
      role("sekar", [0, 0, 0.5], {
        faces: [{ t: 0, to: 0.5 }, { t: 1.5, to: "player" }],
        looks: [{ t: 0, at: [-4, 6, -9] }, { t: 1.3, at: "player" }, { t: 5.0, at: [-14, 5, 9] }, { t: 6.4, at: "player" }],
        does: [{ t: -1, end: 1.4, what: "camera" }, { t: 1.4, end: 9, what: "hold" }, { t: 4.9, end: 6.3, what: "point", at: [-14, 4, 12], left: true }],
      }),
      player([1.7, -0.3, PI / 2], { looks: [{ t: 0, at: "sekar" }, { t: 5.3, at: [-14, 5, 9] }, { t: 6.5, at: "sekar" }], does: [{ t: 7.6, end: 8.6, what: "nod" }] }),
    ],
    shots: [
      { start: 0, end: 1.5, fov: 34, from: [-0.95, 1.4, -1.15], to: [-0.9, 1.42, -1.1], aim: "sekar", low: 0.14 },
      { start: 1.5, end: 4.0, fov: 38, fovTo: 35, from: [2.5, 1.56, 0.25], to: [2.4, 1.55, 0.3], aim: "sekar", low: 0.22 },
      { start: 4.0, end: 8.6, fov: 33, fovTo: 29, from: [1.45, 1.45, 0.45], to: [1.4, 1.47, 0.42], aim: "sekar", low: 0.17 },
    ],
    lines: [
      { t: 0.9, end: 3.55, who: "sekar", speaker: "Mbak Sekar", text: "Got it. Oh, hi! You've got a good eye, I can tell.", mood: "warm" },
      { t: 4.2, end: 8.1, who: "sekar", speaker: "Mbak Sekar", text: "Nine old corners of Malang. Clues only, no map. Want in?", mood: "teasing" },
    ],
    noises: [{ t: 0.6, kind: "shutter", x: 0, z: 0 }],
    after: [1.7, -0.3, PI / 2],
  },
};

export const FILM_LIST: readonly FilmDef[] = Object.values(FILMS).filter((def) => !def.game);

/** From the scene to the town. */
export function fromFilmOrigin(origin: { x: number; z: number; facing: number }, lx: number, lz: number) {
  const [c, s] = [Math.cos(origin.facing), Math.sin(origin.facing)];
  return { x: origin.x + c * lx + s * lz, z: origin.z - s * lx + c * lz };
}
