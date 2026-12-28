// State shared between the 3D scene and the interface on top of it.
import { useAccount } from "../account/account.ts";
import { keepLeft, type Left, type Spot, takeLeft } from "./left.ts";
import { arrival as streets } from "./tiles.ts";
import { paysFor } from "./paying.ts";
import { useShop } from "../shop/store.ts";
import { Matrix4, Quaternion, Vector3 } from "three";
import { create } from "zustand";
import { readMoment, setClock, startClock } from "./clock.ts";
import { arrival, carBay, freeBay, fromCafe, inYard, MOST_ARRIVALS, orderSpot } from "./cafe.ts";
import type { Offer } from "./distro.ts";
import { createBody } from "./body.ts";
import { type Board, boardFrom, boardSeat, boardTo, boardUp, type Placed, standAt } from "./boarding.ts";
import { bodyOf, CAR, createCar } from "./car.ts";
import type { Around, Crowd } from "./crowd.ts";
import type { Car as Driver } from "./drive.ts";
import { fromHome, garageBay, garageSpot, onDrive, startSpot, toHome } from "./home.ts";
import { forward, KEDAI } from "./layout.ts";
import { strikeGong } from "./gamelan.ts";
import type { Film } from "./film.ts";
import { isHere, nestAt, settle } from "./fleet.ts";
import type { Moments } from "./moments.ts";
import { createMotion } from "./motion.ts";
import { type Exhibit, MUSEUM_OPEN, museumGate } from "./museum.ts";
import { clearWay, createWalker, curbside, place, planWalls, type Post, type Steps, upstairs } from "./walk.ts";
import type { Seat } from "./seats.ts";
import type { Into, Stage } from "./stage.ts";
import { HARD, SKIES, type Sky } from "./weather.ts";
import { createRide, type Controls, type Obstacle } from "./ride.ts";

export type Mode = "title" | "riding" | "driving" | "walking" | "counter" | "fitting";
export interface Noise {
  kind: "horn" | "strum" | "bell" | "whistle" | "ball" | "miaow" | "wings" | "shutter" | "engine-fails" | "shovel";
  x: number;
  z: number;
  /** Which of several, such as the note of a tune. */
  tone?: number;
}
/** How many people there are around the player. */
export const DENSITIES = ["low", "medium", "high"] as const;
export type Density = (typeof DENSITIES)[number];
/** What the panel in the clothes shop shows. The camera goes along: to the mirror, or to the till. */
export type Page = "racks" | "bag" | "parcels";

export type Shop = "kedai" | "toko";
/** A place the player picked on the map. */
export interface Pin {
  x: number;
  z: number;
  name: string;
  /** The player's own vehicle, which may be fetched meanwhile. */
  follow?: "ride" | "car";
}

/** What the player sits in or on, or is getting into: where it is, and how the body is in it. */
export interface Carried {
  into: Into;
  stage: Stage;
  place: Placed;
  /** On the way with it, not just climbing in. */
  done: boolean;
}
/** What moves on the player's own vehicles besides themselves. Worked out in carried.ts. */
const createCab = () => ({
  /** The steering wheel, clockwise, the hand brake, the hand at the gear lever, and the key: 0 to 1. */
  wheel: 0, brake: 0, shift: 0, sinceShift: 9, gear: 0, key: 0,
  /** Right door, left door. */
  door: [0, 0] as [number, number],
  carFloor: 0, carAt: new Vector3(), carTurn: new Quaternion(),
  /** Of the motorbike: how far it leans, and whether the feet are on the ground. */
  lean: 0, heading: 0, ground: 1,
  rideFloor: 0, rideAt: new Vector3(), rideTurn: new Quaternion(),
  /** The helmet: 0 on the saddle, 1 on the head, and where it is in between. */
  helmet: 0, hat: new Vector3(), hatYaw: 0,
});

interface WorldState {
  mode: Mode;
  /** True when close enough to order, and slow enough if riding. */
  canPark: boolean;
  /** On foot and next to the scooter. */
  canMount: boolean;
  /** On foot and next to the car. */
  canDrive: boolean;
  /** On foot and next to a free seat, and on one. */
  canSit: boolean;
  sitting: boolean;
  /** In the clothes shop: what stands in reach, the open page, and the product being looked at. */
  offer: Offer | null;
  page: Page;
  product: number;
  /** Which shop the signs lead to, unless the player picked a place of their own. */
  goal: Shop;
  pin: Pin | null;
  /** The camera follows behind, unless the player prefers to look through their own eyes. */
  throughEyes: boolean;
  /** The city map is open, and the game waits. */
  mapOpen: boolean;
  /** The panel with volumes and the like is open; the game goes on. */
  settingsOpen: boolean;
  /** The mouse looks around instead of pointing. */
  mouseHeld: boolean;
  /** At the museum, which lies outside the town. The town is not drawn meanwhile. */
  away: boolean;
  /** Behind the front door of this house, which also counts as away: interiors.ts. */
  inside: number | null;
  /** Behind the curtain, on the way there or back. */
  travelling: boolean;
  /** A short scene runs: see film.ts. */
  filming: boolean;
  /** What stands in reach at the museum, and the card that is open. */
  exhibit: Exhibit | null;
  card: Exhibit | null;
  /** What E does here besides the shops: errands.ts. */
  errand: { id: string; text: string; does: boolean } | null;
  /** A line that says what just happened. */
  tip: string | null;
  /** Behind the curtain until morning. */
  sleeping: boolean;
  density: Density;
  /** True once the city has been drawn for the first time. */
  ready: boolean;
  setCanPark(canPark: boolean): void;
  setReady(): void;
}

const DENSITY = "mampir.density";
function rememberedDensity(): Density {
  try {
    return DENSITIES.find((d) => d === localStorage.getItem(DENSITY)) ?? "medium";
  } catch {
    return "medium";
  }
}
export function setDensity(density: Density) {
  useWorld.setState({ density });
  try {
    localStorage.setItem(DENSITY, density);
  } catch {
    // Private windows may refuse; it still holds for this visit.
  }
}

export const useWorld = create<WorldState>((set) => ({
  mode: "title",
  canPark: false,
  canMount: false,
  canDrive: false,
  canSit: false,
  sitting: false,
  offer: null,
  page: "racks",
  product: 0,
  goal: "kedai",
  pin: null,
  throughEyes: false,
  mapOpen: false,
  settingsOpen: false,
  mouseHeld: false,
  away: false,
  inside: null,
  travelling: false,
  filming: false,
  exhibit: null,
  card: null,
  errand: null,
  tip: null,
  sleeping: false,
  density: rememberedDensity(),
  ready: false,
  setCanPark: (canPark) => set({ canPark }),
  setReady: () => set({ ready: true }),
}));

const STILL = { steer: 0, side: 0, gas: false, brake: false, run: false, sprint: false, jump: false };

/** Per-frame values. Read these inside a frame loop, never while rendering. */
export const live = {
  ride: createRide(),
  car: createCar(garageBay()),
  walker: createWalker(),
  controls: { ...STILL } as Controls & Steps,
  /** What the player's body is doing, and its skeleton. */
  motion: createMotion(),
  body: createBody(),
  /** On the way into or out of a vehicle. */
  board: null as Board | null,
  /** On a chair or a bench: how the player got there. */
  sat: null as Board | null,
  /** The seat in reach, and all there are. */
  chair: null as Seat | null,
  seats: [] as Seat[],
  cab: createCab(),
  /** Whatever carries the player in this picture, and where their model is. */
  carried: null as Carried | null,
  figure: new Matrix4(),
  /** The scene that holds the camera. Begin and end one with film.ts. */
  film: null as Film | null,
  /** The same things as the picture shows them: between two steps of the physics. */
  seen: { walker: { x: 0, z: 0, lift: 0 }, ride: { x: 0, z: 0, heading: 0 }, car: { x: 0, z: 0, heading: 0, pitch: 0, roll: 0, rolled: 0 } },
  /** On wheels: how far the rider looks aside and up. Swings back by itself. */
  glance: { yaw: 0, pitch: 0, since: 9 },
  /** In front of the mirror: how far the player has turned round. */
  fitting: { turn: 0 },
  vehicles: [] as Obstacle[],
  /** The same vehicles with all that is known about them. */
  traffic: [] as Driver[],
  /** Whoever is talking closest by: where, how far from the ears, and how many with them. */
  crowd: { talk: { x: 0, z: 0, far: 99, voices: 0 } },
  /** Everyone on the streets, once their models are there. */
  people: null as Crowd | null,
  /** What the crowd was told about the player this frame. */
  around: null as Around | null,
  /** People on the road, zebras in use, and what blocks part of a lane. Drivers mind them. */
  onRoad: [] as Obstacle[],
  strips: [] as Obstacle[],
  blocks: [] as Obstacle[],
  detours: [] as Obstacle[],
  /** Streets stay free of road works and other small events, for a race. */
  clear: false,
  /** A mission is a world of its own: the other players are not drawn and not heard, here only. They notice nothing. */
  alone: false,
  /** What stands in the street for a while and stops the player: carts, road works, market stalls. */
  solids: [] as Obstacle[],
  /** What the missions have put down for good: nobody walks or drives through it. */
  placed: [] as Obstacle[],
  /** What only vehicles cannot pass: a street that is closed. */
  barriers: [] as Obstacle[],
  /** The small thing that happens right now, for tests by hand. */
  moments: null as Moments | null,
  /** Noises for Sound.tsx to make, each at its place. */
  noises: [] as Noise[],
  /** 0 dry, 1 pouring. */
  rain: 0,
  /** Water on the street: follows the rain, and dries slowly. */
  wet: 0,
  /** The Sunday market on Jalan Ijen is on. */
  market: false,
  /** Weather asked for by hand or by a test: null leaves it to the sky. */
  wish: { rain: null as number | null, sky: null as Sky | null },
  /** Seconds until the thunder of the last bolt is heard, or null. */
  thunder: null as number | null,
  /** At a pump or a plug, and it is running. */
  filling: false,
  /** During a mission the tank never runs dry. The missions set it. */
  duty: false,
  /** For the last step of the picture: where the road leads on screen, and how fast things rush by. */
  rush: { value: new Vector3() },
  /** Tree trunks and lamp posts, which only matter on foot. */
  posts: [] as Post[],
};

/** Phones get a cheaper picture: no shadows and fewer pixels. */
export const isLowPower =
  typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;

export const prefersStill =
  typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export const stopKeys = () => void Object.assign(live.controls, STILL);
export const letGo = () => {
  live.board = null;
  stopKeys();
  Object.assign(live.glance, { yaw: 0, pitch: 0, since: 9 });
};

/** On their own feet at once, as before a jump to somewhere else. */
export function standUp() {
  live.sat = null;
  useWorld.setState({ sitting: false, canSit: false });
}

/** Leaves the scooter at the nearest curb. Works anywhere, at any speed. */
function leaveScooter() {
  const { ride } = live;
  if (onDrive(ride)) {
    // At home it stays where it is, with the rider beside it.
    const { x, z } = toHome(ride);
    ride.speed = ride.steer = 0;
    return { ...fromHome(x > 7.6 ? x - 0.8 : x + 0.8, z), heading: ride.heading };
  }
  if (inYard(ride)) {
    // Step off on the side with more room, which is the one towards the middle of the yard.
    ride.speed = ride.steer = 0;
    const right = forward(ride.heading - Math.PI / 2);
    const middle = fromCafe(12.5, ride.z - KEDAI.z - 1);
    const side = Math.sign((middle.x - ride.x) * right.x + (middle.z - ride.z) * right.z) || 1;
    return { x: ride.x + right.x * side * 0.8, z: ride.z + right.z * side * 0.8, heading: ride.heading };
  }
  const { scooter, person } = curbside(ride);
  Object.assign(ride, scooter, { speed: 0, steer: 0 });
  return person;
}

/** After loading the page again: everything where it was. Black until the streets there have come. */
function comeBack({ walker, car, ride }: Left) {
  place(live.walker, walker);
  Object.assign(live.ride, ride);
  Object.assign(live.car, createCar({ ...car, spec: live.car.spec }));
  if (inYard(walker)) return;
  useWorld.setState({ travelling: true });
  const since = performance.now();
  const wait = setInterval(() => {
    const waited = performance.now() - since;
    if (waited < 700 || (!streets.here && waited < 9000)) return;
    clearInterval(wait);
    arrive();
  }, 150);
}

/** Writes down where everything stands, for `comeBack`. Not in the middle of a scene, a race or a jump. */
export function rememberSpot() {
  const { mode, away, travelling } = useWorld.getState();
  const { walker, car, ride } = live;
  const { address } = useAccount.getState();
  if (!address || mode === "title" || away || travelling || live.film || live.duty || walker.storey) return;
  const parked = mode === "riding" ? curbside(ride) : null;
  // Whoever drives stands beside the car afterwards.
  const beside = standAt("car", car, !free(car, standAt("car", car, false)) && free(car, standAt("car", car, true)));
  keepLeft(address, { walker: mode === "driving" ? { ...beside, heading: car.heading } : (parked?.person ?? walker), car, ride: parked?.scooter ?? ride });
}
globalThis.addEventListener?.("pagehide", rememberSpot);
// A phone may end a page in the background without another word.
globalThis.document?.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && rememberSpot());

/** Before the gate of a house of the player's own. The motorbike waits next to them, the car is where it was left. */
const beforeGate = (gate: Spot, { car, ride }: Pick<Left, "car" | "ride">): Left => ({
  walker: gate,
  car,
  ride: isHere(ride) && clearWay(gate, besideGate(gate), planWalls(), 0.4) === 1 ? besideGate(gate) : ride,
});
const besideGate = ({ x, z, heading }: Spot): Spot => ({ x: x + Math.cos(heading) * 2.2, z: z - Math.sin(heading) * 2.2, heading: heading + Math.PI / 2 });

/** The game begins in the middle of town, on the yard of the coffee shop, where everybody comes together. Whatever they own waits there. Whoever was here before starts where they left, or at the `gate` of their own house. Or it begins in the villa, for whoever has its deed, with what they own in the garage. */
export function startOut(from: "town" | "villa" = "town", gate?: Spot) {
  // "?time=sun-07" opens the game at another moment.
  const moment = readMoment(new URLSearchParams(globalThis.location?.search ?? "").get("time"));
  if (moment) setClock(moment.hour, undefined, moment.day);
  // "?weather=rain" makes it pour, for a look at the wet street without waiting a week. Any name in weather.ts will do.
  const sky = SKIES.find((name) => name === new URLSearchParams(globalThis.location?.search ?? "").get("weather"));
  if (sky) Object.assign(live, { wish: { rain: null, sky }, wet: HARD[sky] });
  startClock();
  const town = from === "town";
  Object.assign(live.ride, town ? freeBay() : garageSpot(), { speed: 0, steer: 0 });
  Object.assign(live.car, createCar({ ...(town ? carBay() : garageBay()), spec: live.car.spec }));
  place(live.walker, town ? arrival(Math.floor(Math.random() * MOST_ARRIVALS)) : startSpot(), -0.08);
  const { address } = useAccount.getState();
  const left = town && address ? takeLeft(address) : null;
  nestAt(town ? freeBay : garageSpot, town ? carBay : garageBay);
  if (!town) comeBack({ walker: startSpot(), car: garageBay(), ride: garageSpot() });
  else if (gate) comeBack(beforeGate(gate, left ?? live));
  else if (left) comeBack(left);
  // Nobody starts with a vehicle: only what they own is there.
  settle();
  letGo();
  standUp();
  useWorld.setState({ mode: "walking", canPark: false, canMount: false });
}

/** Is the way between two places free of walls? */
const free = (a: { x: number; z: number }, b: { x: number; z: number }) => clearWay(a, b, live.walker.storey ? upstairs().walls : planWalls(), 0.12) === 1;

/** The car stops where it is. The driver gets out on the right, or on the left if there is a wall. */
function leaveCar() {
  const { car } = live;
  Object.assign(car, createCar(car));
  return !free(car, standAt("car", car, false)) && free(car, standAt("car", car, true));
}

/** Close enough to open its door. */
export const canEnter = (at: { x: number; z: number; storey?: number }) => {
  if (at.storey) return false;
  const { x, z, heading } = live.car;
  const ahead = forward(heading);
  const [dx, dz] = [at.x - x, at.z - z];
  const along = Math.max(0, Math.abs(dx * ahead.x + dz * ahead.z) - CAR.halfLength);
  const across = Math.max(0, Math.abs(dx * -ahead.z + dz * ahead.x) - CAR.halfWidth);
  return Math.hypot(along, across) < 1.1;
};

/** What the player's own scooter and car are to everybody else. */
export const ownThings = (): Obstacle[] => {
  const { x, z, heading } = live.ride;
  // What nobody has stands far outside the town.
  return [{ x, z, heading, halfWidth: 0.4, halfLength: 1.1 }, bodyOf(live.car)];
};

export function getOff() {
  const driving = useWorld.getState().mode === "driving";
  const { ride, car } = live;
  let flip = false;
  if (driving) flip = leaveCar();
  else {
    // On the side of the pavement.
    const to = leaveScooter();
    flip = (to.x - ride.x) * Math.cos(ride.heading) - (to.z - ride.z) * Math.sin(ride.heading) > 0;
  }
  const from = driving ? car : ride;
  place(live.walker, { ...standAt(driving ? "car" : "ride", from, flip), heading: from.heading });
  letGo();
  live.board = boardTo(driving ? "car" : "ride", from, flip);
  useWorld.setState({ mode: "walking", canPark: false, canMount: false, canDrive: false });
}

/** Onto the motorbike, into the car, onto a seat, or up from it: whatever is in reach. */
export function getOn() {
  const { canMount, canDrive, canSit } = useWorld.getState();
  if (live.sat) return getUp();
  if ((!canMount && !canDrive && !canSit) || live.board) return;
  const { walker, ride, car, chair } = live;
  letGo();
  if (canMount) live.board = boardFrom(walker, "ride", ride, free);
  else if (canDrive) live.board = boardFrom(walker, "car", car, free);
  else if (chair) live.board = boardSeat(walker, chair, free);
  useWorld.setState({ canPark: false, canMount: false, canDrive: false, canSit: false });
}
/** From a seat, back to where the player came from. */
export function getUp() {
  if (!live.sat || live.board) return;
  live.board = boardUp(live.sat);
  standUp();
}
/** In the seat, or beside it again: from here on the keys do what they always do. */
export function sitDown() {
  const { board } = live;
  if (!board) return;
  const { mode } = useWorld.getState();
  live.board = null;
  if (board.way === "out" || mode !== "walking") return;
  if (board.into !== "seat") return useWorld.setState({ mode: board.into === "car" ? "driving" : "riding" });
  live.sat = board;
  useWorld.setState({ sitting: true });
}

/** Riders park in the yard first. Everyone ends up on foot at the till. */
export function goToCounter() {
  // Whoever already ordered may always come and get it.
  if (!useShop.getState().order && !paysFor("order")) return;
  startClock();
  const { mode } = useWorld.getState();
  if (mode === "driving") Object.assign(live.car, createCar({ ...carBay(), spec: live.car.spec }));
  else if (mode !== "walking") Object.assign(live.ride, freeBay(), { speed: 0, steer: 0 });
  place(live.walker, orderSpot());
  letGo();
  standUp();
  useWorld.setState({ mode: "counter" });
}

/** Off the street and into the clothes shop's panel, see goFitting in shopping.ts. */
export function enterShop(): boolean {
  if (useWorld.getState().mode !== "walking") return false;
  letGo();
  standUp();
  useWorld.setState({ mode: "fitting", offer: null });
  return true;
}

export const leaveCounter = () => useWorld.setState({ mode: "walking" });

export function openMap() {
  const { mode, away, travelling } = useWorld.getState();
  if (mode === "title" || mode === "counter" || mode === "fitting" || away || travelling || live.film || live.board) return;
  letGo();
  useWorld.setState({ mapOpen: true, settingsOpen: false });
}

/** The signs lead there from now on. Without a place they lead to the shop again. */
export const setPin = (pin: Pin | null) => useWorld.setState({ pin });

export const switchView = () => useWorld.setState(({ throughEyes }) => ({ throughEyes: !throughEyes }));

export const switchSettings = () => useWorld.setState(({ settingsOpen }) => ({ settingsOpen: !settingsOpen }));

export const closeMap = () => useWorld.setState({ mapOpen: false });

// ---- To the museum and back ----

/** Long enough for the curtain to close. */
const CURTAIN = 450;
let cameFrom = { x: 0, z: 0, heading: 0 };

/** Rides an angkot to the museum, or back to where it was boarded. */
export function travel(there: boolean) {
  const { travelling, away, mode } = useWorld.getState();
  if (travelling || away === there || (there && !MUSEUM_OPEN)) return;
  letGo();
  standUp();
  useWorld.setState({ travelling: true, mapOpen: false, card: null, exhibit: null, canPark: false, canMount: false });
  setTimeout(() => {
    const { walker } = live;
    if (there) {
      if (mode === "riding") place(walker, leaveScooter());
      if (mode === "driving") place(walker, standAt("car", live.car, leaveCar()));
      cameFrom = { x: walker.x, z: walker.z, heading: walker.heading };
      place(walker, museumGate(), 0.05);
    } else place(walker, cameFrom);
    useWorld.setState({ away: there, mode: "walking" });
    // The museum lifts the curtain itself, once it is loaded.
    if (!there) setTimeout(arrive, CURTAIN);
  }, CURTAIN);
}
export const arrive = () => useWorld.setState({ travelling: false });

export const closeCard = () => useWorld.setState({ card: null });

/** What E does at the museum. */
export function tryExhibit() {
  const { exhibit, card } = useWorld.getState();
  if (card) return closeCard();
  if (!exhibit) return;
  if (exhibit.id === "angkot") return travel(false);
  if (exhibit.id === "gong") return strikeGong();
  letGo();
  useWorld.setState({ card: exhibit });
}

/** Wherever the player is, on four wheels, two wheels or two feet. */
export const whereabouts = () => {
  const { mode } = useWorld.getState();
  return mode === "walking" || mode === "fitting" ? live.walker : mode === "driving" ? live.car : live.ride;
};
