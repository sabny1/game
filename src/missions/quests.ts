// Modular mission data for Ngalamverse (Malang).
// All in-game text is in English. Every character, workshop and vehicle name is fictional;
// street and public landmark names use real Malang names.
import { fromSite, SITE } from "../workshop/place.ts";
import { KEDAI, LANDMARKS } from "../game/layout.ts";
import { COUNCIL } from "../game/ring.ts";

/** Kept as a single constant so the project owner can rename the workshop anytime. */
export const WORKSHOP_NAME = "Bengkel Roda Teduh";

export interface Spot {
  x: number;
  z: number;
  road: string;
}

/** Where the building stands is decided in src/workshop/place.ts. Everything here goes along with it. */
export const WORKSHOP_SITE = { ...SITE, road: "Jl. Kawi" } as const;

/** Safe standing / talk spot in front of Bay A. */
export const WORKSHOP_MEET_SPOT: Spot = { ...fromSite(-2.3, 3.64), road: "Jl. Kawi" };

/** Neighbor Bu Ratna's warung corner beside the workshop. */
export const NEIGHBOR_WARUNG_SPOT: Spot = {
  ...fromSite(7.5, 1.76),
  road: "Jl. Kawi",
};

/** Bu Ratna's relative pickup on Jl. Buring (10.4m+ clear of trees and lamps). */
export const NEIGHBOR_PICKUP_SPOT: Spot = {
  x: -569.9,
  z: 681.6,
  road: "Jl. Buring",
};

/** A row of shops with steel doors on the north side of the square. The first blue one is Bos Rudi's, who is made up like everybody here. */
export const WAREHOUSE = { x: 476.5, z: 343.25, facing: 1.2413, road: "Jl. Merdeka Utara" } as const;
/** From the front of that door: right, and out towards the street. */
export const atWarehouse = (right: number, out: number): Spot => {
  const [c, s] = [Math.cos(WAREHOUSE.facing), Math.sin(WAREHOUSE.facing)];
  return { x: +(WAREHOUSE.x + c * right + s * out).toFixed(1), z: +(WAREHOUSE.z - s * right + c * out).toFixed(1), road: WAREHOUSE.road };
};
/** Under a lamp beside the old station. */
export const STATION = { x: 88.6, z: -312.6, facing: 0, road: "Jl. Trunojoyo" } as const;

export type PartId = "manifold" | "coilovers" | "harness";
export interface SparePartDef {
  id: PartId;
  name: string;
  npcName: string;
  npcModel: string;
  npcColour: string;
  spot: Spot;
  heading: number;
  /** What there is to do for it, in one sentence. */
  summary: string;
  /** Said on arrival, and the button that begins it. */
  lines: readonly string[];
  go: string;
  /** What they lend to whoever comes without, and how that is said. */
  loan: { id: "matic" | "coupe"; go: string };
  /** Said once it is done, and what more there is when it was done well. */
  done: string;
  well: string;
}

/** Each part is a game of its own: see run.ts. */
export const SPARE_PARTS: readonly SparePartDef[] = [
  {
    id: "manifold",
    name: "The Warehouse Key",
    npcName: "Mbak Sari",
    npcModel: "sari",
    npcColour: "#4a5138",
    spot: { x: STATION.x, z: STATION.z, road: STATION.road },
    heading: 2.6,
    summary: "Bos Rudi's courier carries the key past the old station. Catch him.",
    lines: ["He does the same round every night. Stay close behind him. He gets nervous and sprints, so don't let go!"],
    go: "Go after the courier",
    loan: { id: "matic", go: "Borrow her scooter and go after him" },
    done: "We have the key! But Rudi is warned now, and there are two guards at his doors. Budi is waiting by the square.",
    well: "You were so quick, I had time to listen in: that gives you a 2 second head start on race night.",
  },
  {
    id: "coilovers",
    name: "The Two Guards",
    npcName: "Budi",
    npcModel: "bima",
    npcColour: "#6d4a33",
    spot: atWarehouse(-14.3, 10.3),
    heading: -0.03,
    summary: "Two guards stand at the blue doors. Slide until they chase you. No car? Budi has one.",
    lines: ["Any street round here will do. One minute. Long slides count double, a crash loses what you were building."],
    go: "Give them some smoke",
    loan: { id: "coupe", go: "Borrow Budi's coupe and give them some smoke" },
    done: "Forget Galang for now. Tante Lilis is at the doors already. Go, before the guards come back!",
    well: "And what a show! I'll open the barrier at Jl. Arjuno for you on race night: a shortcut.",
  },
  {
    id: "harness",
    name: "Pak Darmo's Engine",
    npcName: "Tante Lilis",
    npcModel: "wati",
    npcColour: "#8fa3a0",
    spot: atWarehouse(4.4, 2.6),
    heading: WAREHOUSE.facing + 2.9,
    summary: "Lights out, doors open, and home with the engine before anybody can stop you.",
    lines: [
      "This is the box, and your key fits the door. Raka lifts, you drive.",
      "She isn't bolted down in the boot, so no hard knocks. And keep ahead of whoever comes after you!",
    ],
    go: "Pull the switch",
    loan: { id: "coupe", go: "Pull the switch. We take her coupe" },
    done: "Is that... my engine? Forty years, and she still smells the same. Come in, quick, and shut the door!",
    well: "And not a scratch on her. Tante Lilis puts marker lights in the bends for you on race night.",
  },
];
/** One night, one thing after the other: the first of them that is still to be done. */
export const nextPart = (parts: Readonly<Record<PartId, boolean>>) => SPARE_PARTS.find((part) => !parts[part.id]) ?? null;

export type WorkshopStyle = "race" | "restore" | "daily";

export interface WorkshopStyleDef {
  id: WorkshopStyle;
  title: string;
  champion: string;
  neonColour: string;
  neonLabel: string;
  carModel: "coupe" | "sedan" | "hatch";
  carColour: string;
  pitch: string;
  rewardNote: string;
}

export const WORKSHOP_STYLES: readonly WorkshopStyleDef[] = [
  {
    id: "race",
    title: "Track & Night Tuning",
    champion: "Raka",
    neonColour: "#ff2a22",
    neonLabel: "Crimson Red Neon",
    carModel: "coupe",
    carColour: "#5c0b10",
    pitch: "Red neon, slick racks, and a wide-stance project coupe. Give Malang's night drivers a real home base.",
    rewardNote: "Crimson neon signage, slick tyre stacks, and deep metallic red project coupe.",
  },
  {
    id: "restore",
    title: "Classic Restoration",
    champion: "Pak Darmo",
    neonColour: "#ffae2b",
    neonLabel: "Warm Amber Neon",
    carModel: "coupe",
    carColour: "#254032",
    pitch: "Warm amber glow, tidy timber crates, and classic heritage builds. Respect forty years of craft on this street.",
    rewardNote: "Warm amber neon signage, vintage shop crates, and emerald classic project coupe.",
  },
  {
    id: "daily",
    title: "Community Street Garage",
    champion: "Mbak Sari",
    neonColour: "#26d4b8",
    neonLabel: "Teal-Cyan Neon",
    carModel: "sedan",
    carColour: "#2b4d66",
    pitch: "Clean teal worklights, honest daily tuning, and open bays for everyone riding through Malang.",
    rewardNote: "Teal-cyan neon signage, rolling shop trolley, and midnight-blue street project car.",
  },
];

// ---- Side Activity 1: Kayutangan Express (Motorbike Delivery) ----

export const DELIVERY_ORIGIN: Spot = {
  x: +(KEDAI.x + 12.5).toFixed(1),
  z: +(KEDAI.z + 5.0).toFixed(1),
  road: "Jl. Jend. Basuki Rahmat",
};

export interface DeliveryStopDef {
  id: string;
  label: string;
  recipient: string;
  npcModel: string;
  npcColour: string;
  item: string;
  spot: Spot;
  thanks: string;
}

export const DELIVERY_STOPS: readonly DeliveryStopDef[] = [
  {
    id: "del-station",
    label: "Near Malang Station",
    recipient: "Mas Eko (Ticket Porter)",
    npcModel: "eko",
    npcColour: "#26282d",
    item: "Two iced palm-sugar coffees",
    spot: { x: 61.1, z: -262.3, road: "Jl. Sriwijaya" },
    thanks: "Still cold and not a drop spilled! You ride smoother than the morning train.",
  },
  {
    id: "del-alun",
    label: "Alun-Alun Merdeka",
    recipient: "Mbak Dewi (Bookstall)",
    npcModel: "dewi",
    npcColour: "#8fa3b5",
    item: "Warm cappuccino & pastry box",
    spot: { x: 488.1, z: 437.4, road: "Jl. Merdeka Barat" },
    thanks: "Just in time before the evening crowd hits the square. Thanks!",
  },
  {
    id: "del-kawi",
    label: "Jl. Kawi South",
    recipient: "Pak Slamet (Tailor)",
    npcModel: "slamet",
    npcColour: "#7a6a50",
    item: "Hot black coffee & roast beans",
    spot: { x: 204.8, z: 933.6, road: "Jl. Kawi" },
    thanks: "Smells amazing. Tell the barista I'll walk over tomorrow.",
  },
  {
    id: "del-buring",
    label: "Jl. Buring Corner",
    recipient: "Bu Yati (Florist)",
    npcModel: "yati",
    npcColour: "#5f6b5a",
    item: "Matcha latte & cold brew",
    spot: { x: -569.9, z: 681.6, road: "Jl. Buring" },
    thanks: "Right on cue! Careful around the bend heading back.",
  },
  {
    id: "del-suprapto",
    label: "Jl. Jaksa Agung Suprapto",
    recipient: "Mas Ahmad (Print Shop)",
    npcModel: "ahmad",
    npcColour: "#8d9a8c",
    item: "Three espresso cups",
    spot: { x: -385.1, z: 415.1, road: "Jl. Jaksa Agung Suprapto" },
    thanks: "Lifesaver — we've got posters to finish before midnight.",
  },
  {
    id: "del-trunojoyo",
    label: "Trunojoyo Arcade",
    recipient: "Mbak Lina (Studio)",
    npcModel: "lina",
    npcColour: "#b9b2a3",
    item: "Iced americano & oat milk",
    spot: { x: 111.6, z: -311.4, road: "Jl. Trunojoyo" },
    thanks: "Quick run! Cup lid stayed spotless too.",
  },
];

// ---- Side Activity 2: Malang Lens (9 Landmark Photos, No Museum) ----

/** Street photographer NPC (Mbak Sekar) along the Kayutangan heritage sidewalk near Kedai Mampir. */
export const PHOTO_GUIDE_SPOT: Spot = {
  x: +(KEDAI.x - 10.5).toFixed(1),
  z: +(KEDAI.z + 5.2).toFixed(1),
  road: "Jl. Jend. Basuki Rahmat",
};

export interface LandmarkPhotoDef {
  id: string;
  title: string;
  clue: string;
  fact: string;
  x: number;
  z: number;
  /** Valid distance range (metres) from landmark center to frame a good shot. */
  minDist: number;
  maxDist: number;
}

export const LANDMARK_PHOTOS: readonly LandmarkPhotoDef[] = [
  {
    id: "tugu",
    title: "Tugu Monument",
    clue: "Seek the white column rising from a round lotus pond, ringed by wide old rain trees at the heart of the circle.",
    fact: "Re-inaugurated in 1953, Tugu Malang anchors the civic circle facing City Hall.",
    x: LANDMARKS.tugu.x,
    z: LANDMARKS.tugu.z,
    minDist: 28,
    maxDist: 92,
  },
  {
    id: "cityHall",
    title: "Malang City Hall",
    clue: "Stand across the lotus ring and look toward the wide symmetrical wings with twin gates and a manicured front lawn.",
    fact: "Built in the late 1920s, its angled wings curve gently toward the Tugu pond.",
    x: LANDMARKS.cityHall.x,
    z: LANDMARKS.cityHall.z,
    minDist: 34,
    maxDist: 105,
  },
  {
    id: "station",
    title: "Malang Station (Old Wing)",
    clue: "Follow the avenue straight east from the Tugu until the long heritage railway facade faces the wide forecourt.",
    fact: "The classic Kotabaru station front has greeted rail travellers into Malang for generations.",
    x: LANDMARKS.station.x,
    z: LANDMARKS.station.z,
    minDist: 22,
    maxDist: 88,
  },
  {
    id: "newStation",
    title: "Malang Station (East Wing)",
    clue: "Cross beyond the tracks on the eastern side to find the broad modern terminal hall near Jl. Pangsar Sudirman.",
    fact: "The newer eastern hall connects long-distance trains across the rail corridor.",
    x: LANDMARKS.newStation.x,
    z: LANDMARKS.newStation.z,
    minDist: 26,
    maxDist: 95,
  },
  {
    id: "church",
    title: "Kayutangan Church",
    clue: "Head south down the Kayutangan heritage promenade until twin Gothic spires rise above the busy corner.",
    fact: "Its twin towers mark the southern gateway of the Kayutangan corridor.",
    x: LANDMARKS.church.x,
    z: LANDMARKS.church.z,
    minDist: 20,
    maxDist: 82,
  },
  {
    id: "immanuel",
    title: "Immanuel Church",
    clue: "Just off the old square along Jl. Arif Rahman Hakim stands a tall white colonial sanctuary set back from the road.",
    fact: "Standing near the central square, its clean white facade is a quiet landmark of central Malang.",
    x: LANDMARKS.immanuel.x,
    z: LANDMARKS.immanuel.z,
    minDist: 18,
    maxDist: 76,
  },
  {
    id: "grandMosque",
    title: "Grand Mosque",
    clue: "On the western edge of Alun-Alun Merdeka, look up for tiered roofs and tall minarets overlooking the square.",
    fact: "Masjid Agung Jami blends Javanese tiered roofs with tall minarets facing Alun-Alun.",
    x: LANDMARKS.grandMosque.x,
    z: LANDMARKS.grandMosque.z,
    minDist: 28,
    maxDist: 98,
  },
  {
    id: "council",
    title: "City Council Hall",
    clue: "On the northern curve of the Tugu circle, look for blue-grey piers and a deep colonnaded porch.",
    fact: "The DPRD hall sits along the shaded Tugu ring beside Jl. Gajah Mada.",
    x: COUNCIL.x,
    z: COUNCIL.z,
    minDist: 22,
    maxDist: 82,
  },
  {
    id: "sma1",
    title: "SMA 1 Heritage Campus",
    clue: "Across the ring on the shaded northwest curve of Tugu sits a classic school complex behind tall trees and gates.",
    fact: "Part of the iconic Tugu school complex facing the roundabout.",
    x: -28,
    z: -92,
    minDist: 20,
    maxDist: 82,
  },
];

// ---- Extensible Questline Registry (future arcs slot in here without changing engine.ts) ----

export interface QuestlineDef {
  id: string;
  title: string;
  subtitle: string;
  kind: "main" | "side" | "planned";
  enabled: boolean;
}

export const QUESTLINES: readonly QuestlineDef[] = [
  {
    id: "bengkel-kolektif",
    title: WORKSHOP_NAME,
    subtitle: "Get Pak Darmo's shut workshop ready for race night, and beat Galang.",
    kind: "main",
    enabled: true,
  },
  {
    id: "kayutangan-express",
    title: "Kayutangan Express",
    subtitle: "Motorbike deliveries from Kedai Mampir, against the clock and without a bump.",
    kind: "side",
    enabled: true,
  },
  {
    id: "malang-lens",
    title: "Malang Lens",
    subtitle: "Track down 9 Malang landmarks from written clues and fill your photo album.",
    kind: "side",
    enabled: true,
  },
  // Planned roadmap arcs (data-only placeholders; engine supports arbitrary quest metadata)
  { id: "story-cars", title: "Cars from People's Stories", subtitle: "Coming soon", kind: "planned", enabled: false },
  { id: "city-rhythm", title: "City Rhythm", subtitle: "Coming soon", kind: "planned", enabled: false },
  { id: "rival-partner", title: "Rival Turned Partner", subtitle: "Coming soon", kind: "planned", enabled: false },
  { id: "show-night", title: "Show Night", subtitle: "Coming soon", kind: "planned", enabled: false },
  { id: "host-event", title: "Host Your Own Event", subtitle: "Coming soon", kind: "planned", enabled: false },
];
