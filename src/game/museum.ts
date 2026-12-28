// The museum at Karanglo as plain data: where it stands, its floors and stairs, and
// what can be read or played there. museum-plan.json is written by
// scripts/blender/museum.py together with the model.
//
// The real place lies about 6 km north of the Tugu, off this map. So the museum has its
// own ground far away from the town, and an angkot takes you there and back.
import plan from "./museum-plan.json" with { type: "json" };
import { createBarriers, CURB_HEIGHT } from "./layout.ts";
import type { Point } from "./roads.ts";

/** Closed until every statue, mask and text in it is checked against its source.
 *  To open: set this to true and run `node scripts/build-city-assets.mjs museum`,
 *  which puts the models back into public/. */
export const MUSEUM_OPEN: boolean = false;

export const MUSEUM: Point = { x: 2600, z: 500 };
export const MUSEUM_NAME = "Museum Ganapati";
/** The floors lie side by side, this far apart. */
const APART = 80;
/** Height from one floor to the next. */
const LEVEL = 4;
const FLOOR = 0.12;

const toWorld = (x: number, z: number): Point => ({ x: MUSEUM.x + x, z: MUSEUM.z + z });
export const inMuseum = (p: Point) => p.x > 2000 && p.x < 3300;
/** 0 is the ground floor. The yard counts as ground floor too. */
export const floorOf = (p: Point) => Math.max(0, Math.min(2, Math.round((p.x - MUSEUM.x) / APART)));
export const inGallery = (p: Point) => inMuseum(p) && p.z < MUSEUM.z;

type Rect = readonly [number, number, number, number];
let walls: ReturnType<typeof createBarriers> | undefined;
export function museumWalls() {
  if (walls) return walls;
  walls = createBarriers(4);
  for (const [x0, z0, x1, z1] of plan.walls as unknown as Rect[]) {
    const [a, b] = [toWorld(x0, z0), toWorld(x1, z1)];
    walls.add({ ax: a.x, az: a.z, bx: b.x, bz: b.z });
  }
  // The road ends at the gate.
  const [a, b] = [toWorld(-4, 40), toWorld(4, 40)];
  walls.add({ ax: a.x, az: a.z, bx: b.x, bz: b.z });
  return walls;
}
/** The angkot waiting in the yard. */
export const ANGKOT = { ...toWorld(19, 34), heading: Math.PI / 2 - 0.12 };
export const MUSEUM_BOXES = [
  ...(plan.boxes as unknown as Rect[]).map(([x0, z0, x1, z1]) => ({ ...toWorld((x0 + x1) / 2, (z0 + z1) / 2), heading: 0, halfWidth: (x1 - x0) / 2, halfLength: (z1 - z0) / 2 })),
  { ...ANGKOT, halfWidth: 0.95, halfLength: 2.15 },
];
export const PANES = plan.panes as unknown as [x: number, y: number, z: number, width: number, height: number, facing: number][];

/** Which stairwell this is, and whether it is the first flight or the second. */
function onStairs(p: Point) {
  const floor = floorOf(p);
  const [x, z] = [p.x - MUSEUM.x - floor * APART, p.z - MUSEUM.z];
  if (z > -3.4 || z < -10.1) return null;
  const right = x > 7.02 && x < 10.1 && floor < 2;
  const left = x < -11.02 && x > -14.1 && floor > 0;
  if (!right && !left) return null;
  return { z, second: right ? x > 8.5 : x < -12.5, /** Whether this copy leads down from here. */ down: right ? floor === 1 : floor === 2 };
}

/** Height of the ground, yard and stairs included. */
export function museumGround(p: Point): number {
  if (p.z >= MUSEUM.z) return CURB_HEIGHT;
  const at = onStairs(p);
  if (!at || at.z > -5) return CURB_HEIGHT + FLOOR;
  const climbed = (Math.min(1, (-5 - at.z) / 3.4) * LEVEL) / 2;
  return CURB_HEIGHT + FLOOR + (at.second ? LEVEL - climbed : climbed) - (at.down ? LEVEL : 0);
}

/**
 * Half way up, the visitor moves to the same spot in the next floor's copy of the
 * stairs. Both look alike, so nobody notices. Returns how far the camera must follow.
 */
export function changeFloor(p: Point): { x: number; y: number } | null {
  const at = onStairs(p);
  // Going up, the first flight is walked here and the second one in the next copy.
  if (!at || at.z > -8.4 || at.second === at.down) return null;
  const way = at.down ? -1 : 1;
  p.x += way * APART;
  return { x: way * APART, y: -way * LEVEL };
}

/** Where the angkot stops: the spot from which the photo was taken. */
export const museumGate = () => ({ ...toWorld(12.8, 27.6), heading: 0.42 });

// ---- What can be read and played ----

export interface Exhibit extends Point {
  id: string;
  title: string;
  /** What E does. */
  verb: string;
  text: string;
  source?: { name: string; url: string };
  /** Metres from which it can be used. */
  reach: number;
  /** Card beside it: height, and the way it faces. Left out where a card would be odd. */
  card?: { x: number; y: number; z: number; facing: number };
}
const OURS = "Made for this game.";
const UNESCO = "https://ich.unesco.org/en";
const REAL = { name: "Good News From Indonesia, 14 Nov 2019", url: "https://ceritakawan.goodnewsfromindonesia.id/nasional/ganesya-museum-budaya-terbesar-di-malang-raya" };

function exhibit(floor: number, x: number, z: number, reach: number, id: string, title: string, text: string, more: { source?: Exhibit["source"]; verb?: string; card?: [number, number, number, number] } = {}): Exhibit {
  const { source, verb = "Read about this", card } = more;
  return { id, title, text, reach, verb, ...(source && { source }), ...toWorld(floor * APART + x, z), ...(card && { card: { ...toWorld(floor * APART + card[0], card[2]), y: card[1], facing: card[3] } }) };
}

export const EXHIBITS: readonly Exhibit[] = [
  exhibit(0, 19, 34, 3.4, "angkot", "Angkot", "", { verb: "Ride back to the city" }),
  exhibit(0, 9, 20.5, 3, "gong", "The gong", "", { verb: "Strike the gong" }),
  exhibit(0, -4.4, -6.3, 1.9, "tickets", "Welcome", `Entry is free in this game. ${MUSEUM_NAME} is made up. Its front follows a photo of a real museum at Karanglo, north of Malang. The rooms are our own design, and every piece was made for the game. Floor 2 is about history, floor 3 about masks, puppets and music.`, { source: REAL, verb: "Ask at the desk" }),
  exhibit(1, -2, -5.4, 2, "ganesha", "Ganesha", `${OURS} A famous Ganesha of the 13th century stood in the temple of Singosari, north of Malang. It was in Leiden for a long time. In 2023 the Netherlands handed it back to Indonesia, and it is now in the National Museum in Jakarta.`, { source: { name: "ANTARA News", url: "https://en.antaranews.com/news/287841/netherlands-returns-historical-objects-to-indonesia" }, card: [-0.65, 0.4, -6.03, 0] }),
  exhibit(1, -5.6, -11.6, 1.7, "teacher", "Teacher with a beard", `${OURS} The figure stands before a slab, one hand at the chest. The Dinoyo inscription of 760 tells of a holy place built in this area for the sage Agastya.`, { source: { name: "detikJatim", url: "https://www.detik.com/jatim/budaya/d-5996899/mengenal-prasasti-dinoyo-bukti-adanya-kerajaan-kanjuruhan" }, card: [-5.6, 0.36, -12.2, 0] }),
  exhibit(1, 1.6, -11.6, 1.7, "goddess", "Figure with eight arms", `${OURS} Among the statues that came back from Leiden in 2023 is a Durga from the temple of Singosari.`, { source: { name: "ANTARA News", url: "https://en.antaranews.com/news/287841/netherlands-returns-historical-objects-to-indonesia" }, card: [1.6, 0.36, -12.2, 0] }),
  exhibit(1, -2, -11.8, 1.6, "stone", "Stone with an inscription", `${OURS} The marks on it are not real writing. The Dinoyo inscription, found in Malang in three pieces, carries the year 682 Saka, which is 760. It is kept in the National Museum in Jakarta.`, { source: { name: "detikJatim", url: "https://www.detik.com/jatim/budaya/d-5996899/mengenal-prasasti-dinoyo-bukti-adanya-kerajaan-kanjuruhan" }, card: [-2, 0.33, -12.37, 0] }),
  exhibit(1, -7.6, -8, 2.1, "temple", "Model of a temple", `${OURS} A foot, a body with four niches, and a roof in steps. It shows no particular temple.`, { card: [-6.82, 0.45, -8, Math.PI / 2] }),
  exhibit(1, 4.6, -8.2, 1.9, "bronze", "Bronze", `${OURS} Bells, a bowl, a jar and a small head. The real museum shows bronze too.`, { source: REAL, card: [4.6, 0.6, -7.77, 0] }),
  exhibit(1, -9.4, -11.6, 1.9, "clay", "Terracotta", `${OURS} Jars, a dish and three heads of baked clay. The real museum shows terracotta too.`, { source: REAL, card: [-9.47, 0.6, -11.6, Math.PI / 2] }),
  exhibit(1, -2.4, -1.2, 1.9, "keris", "Keris", `${OURS} Seven blades: one straight, the others with three to thirteen waves. A keris is an uneven dagger, seen both as a weapon and as an object with spiritual power. UNESCO put it on its list of living heritage in 2008.`, { source: { name: "UNESCO", url: `${UNESCO}/RL/indonesian-kris-00112` }, card: [-2.4, 0.6, -0.94, Math.PI] }),
  exhibit(1, 3.4, -1.2, 1.5, "beads", "Beads", `${OURS} Twelve strings of beads. The real museum shows beads too.`, { source: REAL, card: [3.4, 0.6, -0.94, Math.PI] }),
  exhibit(1, -7.2, -3, 1.9, "coins", "Coins with a square hole", `${OURS} The real museum has a collection of old coins.`, { source: REAL, card: [-7.2, 0.6, -3.47, Math.PI] }),
  exhibit(1, 4.9, -12.2, 1.6, "standards", "Standards", `${OURS} Five standards with gilded points. The real museum shows standards, called pataka.`, { source: REAL }),
  exhibit(2, -6.2, -12.4, 3.6, "masks", "Masks of Malang", `${OURS} Mask dance is an old art of Malang, still alive in Kedungmonggo, Pakisaji. Colours tell who is who. Green is the hero Panji, calm and kind. Red is Klana, hot-tempered and brave.`, { source: { name: "Good News From Indonesia, 6 Nov 2023", url: "https://www.goodnewsfromindonesia.id/2023/11/06/topeng-malangan-budaya-kota-malang-yang-selalu-punya-makna-di-tiap-bagian" } }),
  exhibit(2, 4.2, -10.9, 3.1, "shadows", "Shadow puppets", `${OURS} Wayang kulit are flat puppets of leather. A lamp throws their shadow on a cloth. UNESCO named wayang a masterpiece in 2003 and put it on its list in 2008.`, { source: { name: "UNESCO", url: `${UNESCO}/state/indonesia-ID` } }),
  exhibit(2, -9.4, -8, 2.2, "golek", "Rod puppets", `${OURS} Wayang golek are round wooden puppets, moved from below with rods.`, { source: { name: "UNESCO", url: `${UNESCO}/state/indonesia-ID` }, card: [-9.32, 0.55, -8, Math.PI / 2] }),
  exhibit(2, 7.6, -6.2, 1.9, "potehi", "Glove puppets", `${OURS} Potehi is a theatre of cloth glove puppets from southern Fujian in China. In East Java it is kept alive in Gudo, Jombang.`, { source: { name: "Journal of Southeast Asian Studies", url: "https://resolve.cambridge.org/core/journals/journal-of-southeast-asian-studies/article/wayang-potehi-glove-puppets-in-the-expression-of-sinoindonesian-identity/E7EAD9A695A23193CC12C6ABB3ED24CD" }, card: [7.96, 0.6, -6.2, -Math.PI / 2] }),
  exhibit(2, -1.4, -3.7, 2.9, "gamelan", "Gamelan", "Saron, kettles, drums and gongs. Gamelan has been on UNESCO's list since 2021. Play the five notes of the saron, and end with the gong. The sound is made by the game, not recorded.", { source: { name: "UNESCO", url: `${UNESCO}/RL/gamelan-01607` }, verb: "Play the gamelan" }),
  exhibit(2, -6.4, -0.9, 1.7, "spears", "Spears", `${OURS} Seven spears in two shapes. The real museum shows weapons on this floor.`, { source: REAL }),
  exhibit(2, -2.5, -0.9, 1.7, "shields", "Shields", `${OURS} Three round shields with gilded studs.`),
];

/** The nearest thing the visitor can use from here. */
export function exhibitNear(p: Point): Exhibit | null {
  let best: Exhibit | null = null;
  let least = 1;
  for (const item of EXHIBITS) {
    const share = Math.hypot(item.x - p.x, item.z - p.z) / item.reach;
    if (share < least) [best, least] = [item, share];
  }
  return best;
}

export const FLOOR_NAMES = ["Tickets", "History", "Masks, puppets and music"] as const;
/** Where the visitor is, in words. */
export const museumPlace = (p: Point) => (inGallery(p) ? `Floor ${floorOf(p) + 1}` : "Yard");
