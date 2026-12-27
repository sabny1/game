// Modular mission data for Mampir (Malang).
// All in-game text is in English. Every character, workshop and vehicle name is fictional;
// street and public landmark names use real Malang names.
import { KEDAI, LANDMARKS } from "../game/layout.ts";
import { COUNCIL } from "../game/ring.ts";

/** Kept as a single constant so the project owner can rename the workshop anytime. */
export const WORKSHOP_NAME = "Bengkel Roda Teduh";

export interface Spot {
  x: number;
  z: number;
  road: string;
}

/** Approved by PM on 26 Dec 2026: Jl. Kawi (2-way, 10.4m wide, clear lot). */
export const WORKSHOP_SITE = {
  x: 218.6,
  z: 908.5,
  facing: 0.868,
  road: "Jl. Kawi",
} as const;

/** Safe standing / talk spot in front of Bay A (clear of the street tree at local -1.8, 7.1). */
export const WORKSHOP_MEET_SPOT: Spot = {
  x: 219.9,
  z: 912.6,
  road: "Jl. Kawi",
};

/** Neighbor Bu Ratna's warung corner beside the workshop. */
export const NEIGHBOR_WARUNG_SPOT: Spot = {
  x: 224.8,
  z: 903.9,
  road: "Jl. Kawi",
};

/** Bu Ratna's relative pickup on Jl. Buring (10.4m+ clear of trees and lamps). */
export const NEIGHBOR_PICKUP_SPOT: Spot = {
  x: -569.9,
  z: 681.6,
  road: "Jl. Buring",
};

export type PartId = "manifold" | "coilovers" | "harness";
export type PartTwist = "dialogue-choice" | "vehicle-nego" | "two-step-inspect";

export interface SparePartDef {
  id: PartId;
  name: string;
  npcName: string;
  npcModel: string;
  npcColour: string;
  spot: Spot;
  heading: number;
  twist: PartTwist;
  summary: string;
  /** Short dialogue shown on arrival. */
  introLines: { speaker: string; text: string }[];
  /** Optional choice or second interaction prompt to keep each pickup distinct. */
  choicePrompt?: {
    question: string;
    options: { id: string; label: string; reply: string }[];
  };
  /** Optional secondary crate/panel offset for two-step-inspect. */
  inspectOffset?: { dx: number; dz: number; prompt: string; reply: string };
  doneLine: { speaker: string; text: string };
}

export const SPARE_PARTS: readonly SparePartDef[] = [
  {
    id: "manifold",
    name: "Forged Intake Manifold",
    npcName: "Mbak Sari",
    npcModel: "sari",
    npcColour: "#4a5138",
    spot: { x: 111.6, z: -311.4, road: "Jl. Trunojoyo" },
    heading: 0.0,
    twist: "dialogue-choice",
    summary: "Pick up the machined manifold from Mbak Sari near Malang Station.",
    introLines: [
      { speaker: "Mbak Sari", text: "Pak Darmo finally pulled the tarp off? I milled this manifold two years ago." },
      { speaker: "Mbak Sari", text: "Tell me straight — is he actually reopening, or just chasing nostalgia?" },
    ],
    choicePrompt: {
      question: "How do you answer Mbak Sari?",
      options: [
        {
          id: "reopen",
          label: "He's rebuilding it for real — Raka's staying on too.",
          reply: "Good. That kid's got steady hands. Tell Darmo I'll drop by once the lights are back on.",
        },
        {
          id: "one-last",
          label: "One car first. If it runs right, the street will remember.",
          reply: "Fair enough. Take the manifold — wrap it tight, the flange is freshly lapped.",
        },
      ],
    },
    doneLine: { speaker: "Mbak Sari", text: "Forged manifold's yours. Don't drop it on the cobbles." },
  },
  {
    id: "coilovers",
    name: "Custom Coilover Set",
    npcName: "Budi",
    npcModel: "bima",
    npcColour: "#6d4a33",
    spot: { x: 518.9, z: 290.3, road: "Jl. Merdeka Timur" },
    heading: -0.24,
    twist: "vehicle-nego",
    summary: "Convince collector Budi near Alun-Alun to release the coilovers.",
    introLines: [
      { speaker: "Budi", text: "A broker from Surabaya already offered cash for these springs." },
      { speaker: "Budi", text: "Why should I hand them to a half-shut garage on Jl. Kawi?" },
    ],
    choicePrompt: {
      question: "Convince Budi to back a local workshop:",
      options: [
        {
          id: "credit",
          label: "You get first look at the finished car — and first lift slot.",
          reply: "Heh. A guaranteed bay with Pak Darmo's alignment? Better than Surabaya cash.",
        },
        {
          id: "local",
          label: "Keep good parts in Malang. Brokers just flip them out of town.",
          reply: "True enough. Alright, take the box before I change my mind.",
        },
      ],
    },
    doneLine: { speaker: "Budi", text: "Coilovers packed. Tell Darmo those dampers still hold pressure." },
  },
  {
    id: "harness",
    name: "Hand-Wired Loom Harness",
    npcName: "Tante Lilis",
    npcModel: "wati",
    npcColour: "#8fa3a0",
    spot: { x: -432.5, z: 1036.6, road: "Jl. Semeru Barat" },
    heading: -2.32,
    twist: "two-step-inspect",
    summary: "Help Tante Lilis check her parts crate on Jl. Semeru Barat to grab the wiring loom.",
    introLines: [
      { speaker: "Tante Lilis", text: "The loom Pak Darmo asked for is sealed inside my dry crate right beside me." },
      { speaker: "Tante Lilis", text: "Check the fuse tag on the crate first — make sure the damp didn't reach the relays." },
    ],
    inspectOffset: {
      dx: 1.6,
      dz: -0.8,
      prompt: "Check the relay seal on the crate",
      reply: "Dry as a bone! Good eye — grab the wiring harness and bring it back to Jl. Kawi.",
    },
    doneLine: { speaker: "Tante Lilis", text: "Every wire's labelled by hand. Even Raka can't plug it in backwards." },
  },
];

export interface CheckpointDef {
  id: string;
  name: string;
  x: number;
  z: number;
  heading: number;
  road: string;
  radius: number;
}

/**
 * Verified main-road loop starting and finishing at Bengkel Roda Teduh (Jl. Kawi),
 * passing through Jl. Buring, Jl. Jaksa Agung Suprapto, and past Kedai Mampir on Kayutangan.
 */
export const TEST_DRIVE_CHECKPOINTS: readonly CheckpointDef[] = [
  { id: "cp-1", name: "Jl. Kawi West", x: -126.1, z: 1316.0, heading: -0.732, road: "Jl. Kawi", radius: 14 },
  { id: "cp-2", name: "Jl. Buring Bend", x: -550.8, z: 666.0, heading: 2.547, road: "Jl. Buring", radius: 14 },
  { id: "cp-3", name: "Jl. Suprapto", x: -362.9, z: 423.3, heading: -2.173, road: "Jl. Jaksa Agung Suprapto", radius: 14 },
  { id: "cp-4", name: "Kayutangan Strip", x: 77.6, z: 518.5, heading: -1.57, road: "Jl. Jend. Basuki Rahmat", radius: 15 },
  { id: "cp-5", name: `${WORKSHOP_NAME} Return`, x: 230.0, z: 915.4, heading: -0.702, road: "Jl. Kawi", radius: 16 },
];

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
    subtitle: "Help Pak Darmo & Raka revive their 1970s family workshop on Jl. Kawi.",
    kind: "main",
    enabled: true,
  },
  {
    id: "kayutangan-express",
    title: "Kayutangan Express",
    subtitle: "Motorbike deliveries from Kedai Mampir across Malang with a Clean Ride bonus.",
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
