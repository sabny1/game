// A visit to the clothes shop, step by step: take something off its hanger, put it on in front of
// the mirror, carry it to the till, pay, and get it in a bag. This says where everybody is and
// what lies where; Shopping.tsx draws it and Fitting.tsx has the buttons. Plain numbers, no drawing.
import { create } from "zustand";
import { bestSize } from "../shop/fit.ts";
import { useToko } from "../shop/toko.ts";
import { sameLook, type Garment, useWardrobe } from "../shop/wardrobe.ts";
import { stockOf } from "../chain/toko.ts";
import type { Grip } from "./body.ts";
import { DISTRO, FLOOR, fromDistro, hangerAt, HOOK, type Offer, PLACES, reachFor, RUG, rugSpot, toDistro } from "./distro.ts";
import { PALM, round } from "./hand.ts";
import { type Aim, drop, hands, start, stepHands } from "./hands.ts";
import { CURB_HEIGHT } from "./layout.ts";
import { paysFor } from "./paying.ts";
import { enterShop, live, useWorld } from "./world.ts";

export type Step = "browse" | "rail" | "mirror" | "till" | "thanks" | "done";
export interface Chosen { product: number; colour: number; size: number }
interface Shopping {
  step: Step;
  /** People are moving; the buttons wait, or skip it. */
  acting: boolean;
  chosen: Chosen | null;
  /** What the shopkeeper says at this moment. */
  says: string | null;
}
export const useShopping = create<Shopping>(() => ({ step: "browse", acting: false, chosen: null, says: null }));

// ---- What lies where ----

type Spot = readonly [x: number, y: number, z: number];
/** All in the room's own metres, see distro.ts. */
export const TILL = { x: 2.42, top: 1.15, z: -10.33, keeper: { x: 2.5, z: -11.02 }, front: { x: 2.42, z: -9.68 } } as const;
/** Bags wait under the counter, on her side. */
const BAG_FROM = { x: 2.86, y: 0.62, z: -10.84 } as const;
/** For Shopping.tsx, in every picture. */
export const props = {
  /** The garment on its way: on its hanger in a hand, or on the counter. Nothing at all while it is worn. */
  cloth: "none" as "none" | "hand" | "counter",
  /** Which hanger it came from, and where that is. Nobody else sees that one meanwhile. */
  hanger: null as { product: number; k: number } | null,
  from: [0, HOOK, 0] as Spot,
  fromTurn: 0,
  /** Folding, each from 0 to 1: the sides over the back, the hem up to the collar, and then over onto its back. */
  sides: 0, hem: 0, over: 0,
  /** Up and into the bag, 0 to 1. */
  packed: 0,
  bag: { where: "none" as "none" | "counter" | "hand", ...BAG_FROM },
  /** The shopkeeper's hands, right and left, in the room, and whether they wave. */
  keeper: [null, null] as [Spot | null, Spot | null],
  greets: false,
};
const clear = () => Object.assign(props, { cloth: "none", hanger: null, sides: 0, hem: 0, over: 0, packed: 0, bag: { where: "none", ...BAG_FROM }, keeper: [null, null], greets: false });

/** Which colour hangs where: as many of each as the stock allows, side by side; on the stand they take turns. */
export function piecesOf(product: number): number[] {
  const { colours, sizes, stock } = useToko.getState().products[product] ?? { colours: [], sizes: [], stock: [] };
  const counts = colours.map((_, c) => stock.slice(c * sizes.length, (c + 1) * sizes.length).reduce((sum, n) => sum + n, 0));
  if (product >= PLACES - 3) return Array.from({ length: 6 }, (_, k) => k % colours.length).filter((c) => counts[c]! > 0);
  const share = Math.max(1, counts.reduce((sum, n) => sum + n, 0) / MOST);
  return counts.flatMap((count, c) => Array<number>(Math.min(count, Math.round(count / share))).fill(c)).slice(0, MOST);
}
/** Pieces on one rail. */
export const MOST = 24;

// ---- Scenes ----

interface Scene {
  /** Walks here first, in the room. */
  path: { x: number; z: number }[];
  /** Seconds from the end of the walk. */
  time: number;
  long: number;
  beats: { at: number; run(): void; ran?: boolean }[];
  each?(t: number): void;
  end(): void;
}
let scene: Scene | null = null;
const PACE = 1.45;
const ramp = (a: number, b: number, t: number) => {
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const still = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
function play(next: Omit<Scene, "time">) {
  scene = { ...next, time: 0 };
  useShopping.setState({ acting: true });
  if (still()) skip();
}
/** To the end of what is going on. */
export function skip() {
  const now = scene;
  if (!now) return;
  const last = now.path.at(-1);
  if (last) Object.assign(live.walker, fromDistro(last.x, last.z), { vx: 0, vz: 0 });
  scene = null;
  for (const beat of now.beats) if (!beat.ran) beat.run();
  now.each?.(now.long);
  useShopping.setState({ acting: false });
  now.end();
}

/** One picture's worth of time, called by Rider.tsx before it moves the body. */
export function stepShopping(dt: number) {
  const { walker } = live;
  const next = scene?.path[0];
  if (scene && next) {
    const to = fromDistro(next.x, next.z);
    const [dx, dz] = [to.x - walker.x, to.z - walker.z];
    const far = Math.hypot(dx, dz);
    if (far < 0.05 + PACE * dt) {
      scene.path.shift();
      if (!scene.path.length) Object.assign(walker, to, { vx: 0, vz: 0 });
    } else {
      Object.assign(walker, { vx: (dx / far) * PACE, vz: (dz / far) * PACE, facing: Math.atan2(-dx, -dz) });
      walker.x += walker.vx * dt;
      walker.z += walker.vz * dt;
    }
  } else if (scene) {
    const now = scene;
    now.time += dt;
    for (const beat of now.beats)
      if (!beat.ran && now.time >= beat.at) {
        beat.ran = true;
        beat.run();
      }
    now.each?.(now.time);
    if (now.time >= now.long && scene === now) {
      scene = null;
      useShopping.setState({ acting: false });
      now.end();
    }
  }
  if (!scene?.path.length) {
    stepHands(walker, dt);
    // Nothing else moves the feet here.
    if (hands.act) {
      walker.x += walker.vx * dt;
      walker.z += walker.vz * dt;
    }
  }
}
/** The body stands still in front of the glass and turns with the mouse; everywhere else it moves by itself. */
export const atMirror = () => useShopping.getState().step === "mirror" && !scene?.path.length;

// ---- The player's hands ----

/** The hook of a hanger in a closed hand. */
const HOOKED = round(0.007);
const HANDLES = round(0.009);
/** Held up beside the body, to be looked at. */
const SHOW: Aim = { at: [0.26, 1.47, -0.4], thumb: [-1, 0.05, 0.1], thing: HOOKED };
const CARRY: Aim = { at: [0.25, 0.86, -0.1], thumb: [-0.1, 0, -1], thing: HANDLES };
const FOREVER = 1e9;
const toWorld = ([x, y, z]: Spot): Spot => {
  const p = fromDistro(x, z);
  return [p.x, y + CURB_HEIGHT, p.z];
};
/** In the room: the way to the left of somebody who looks along `turn`, which is where the thumb of a right hand points. */
const leftOf = (turn: number): Spot => {
  const heading = DISTRO.facing + turn;
  return [-Math.cos(heading), 0, Math.sin(heading)];
};
const face = (turn: number) => DISTRO.facing + turn;
const hold = (aim: Aim) => ({ seconds: FOREVER, right: aim });
/** Lets go of everything. */
const letGo = () => void (hands.act = null);

function putAt(spot: { x: number; z: number }, turn: number) {
  Object.assign(live.walker, fromDistro(spot.x, spot.z), { vx: 0, vz: 0, lift: 0, rise: 0, facing: face(turn), heading: face(turn) });
}

// ---- What was on before ----

let before: { top: Garment | null; bottom: Garment | null } | null = null;
/** Only what is paid for leaves the mirror. */
function ownClothesOn() {
  if (!before) return;
  useWardrobe.setState(before);
  before = null;
}
const garmentOf = ({ product, colour, size }: Chosen): Garment | null => {
  const { kind, colours, sizes } = useToko.getState().products[product] ?? {};
  return kind !== undefined && colours?.[colour] && sizes?.[size] ? { kind, rgb: colours[colour].rgb, size: sizes[size] } : null;
};
export const chosenGarment = () => {
  const { chosen } = useShopping.getState();
  return chosen && garmentOf(chosen);
};
/** Another colour or size of what they hold or wear. */
export function choose(change: Partial<Chosen>) {
  const { chosen, step } = useShopping.getState();
  if (!chosen) return;
  const next = { ...chosen, ...change };
  useShopping.setState({ chosen: next });
  const garment = garmentOf(next);
  if (step === "mirror" && !scene && garment) useWardrobe.getState().putOn(garment);
}

// ---- The steps ----

/** From the street prompt: a rail, the mirror or the till. */
export function goFitting(offer: Offer) {
  if ((offer.at === "till" && !paysFor("buy clothes")) || !enterShop()) return;
  if (hands.held) drop();
  clear();
  letGo();
  before = null;
  scene = null;
  live.fitting.turn = 0;
  if (offer.at === "rack" && useToko.getState().products[offer.rack]) return takeFrom(offer.rack);
  if (offer.at === "till") return showBag();
  browse();
}
/** In front of the mirror with nothing to try on. */
export function browse() {
  scene = null;
  ownClothesOn();
  clear();
  letGo();
  const { x, z, heading } = rugSpot();
  Object.assign(live.walker, { x, z, vx: 0, vz: 0, facing: heading, heading });
  live.fitting.turn = 0;
  useShopping.setState({ step: "browse", acting: false, chosen: null, says: null });
  useWorld.setState({ page: "racks" });
}
/** The till, with whatever is in the bag from before. */
export function showBag() {
  if (!paysFor("buy clothes")) return;
  scene = null;
  ownClothesOn();
  clear();
  letGo();
  putAt(TILL.front, 0);
  useShopping.setState({ step: "till", acting: false, chosen: null, says: null });
  useWorld.setState({ page: "bag" });
}
export function showParcels() {
  scene = null;
  ownClothesOn();
  if (props.bag.where !== "hand") {
    clear();
    letGo();
  }
  putAt(TILL.front, 0);
  useShopping.setState({ step: "done", acting: false, says: null });
  useWorld.setState({ page: "parcels" });
}

/** Up to the rail, a hand to the hook, and round with it to have a look. */
export function takeFrom(product: number) {
  const { products } = useToko.getState();
  const item = products[product];
  if (!item) return browse();
  scene = null;
  ownClothesOn();
  clear();
  letGo();
  const size = Math.max(0, bestSize(item, useWardrobe.getState().body));
  const pieces = piecesOf(product);
  const { walker } = live;
  const here = toDistro(walker);
  // The nearest hanger, or on the stand the first one.
  const spots = pieces.map((colour, k) => ({ k, colour, at: hangerAt(product, k, pieces.length) })).filter(({ at }) => at !== null);
  const walls = product < PLACES - 3;
  const middle = hangerAt(product, (pieces.length - 1) / 2, pieces.length);
  const goal = middle && walls ? Math.max(middle.z - 0.7, Math.min(middle.z + 0.7, here.z)) : 0;
  const [first] = spots.sort((a, b) => (walls ? Math.abs(a.at!.z - goal) - Math.abs(b.at!.z - goal) : a.k - b.k));
  const colour = first?.colour ?? Math.max(0, item.colours.findIndex((_, c) => stockOf(item, { colour: c, size }) > 0));
  useShopping.setState({ step: "rail", chosen: { product, colour, size }, says: null });
  useWorld.setState({ page: "racks", product });
  // More products than hangers: those come straight from the storeroom.
  if (!first?.at) return tryOn();
  const { at, k } = first;
  const spot = reachFor(product, at);
  // Whoever is somewhere else in the shop walks the last steps only.
  if (Math.hypot(here.x - spot.x, here.z - spot.z) > 2.6) putAt(walls ? { x: spot.x * 0.6, z: spot.z + 0.8 } : { x: spot.x + (spot.x > 0.5 ? 0.5 : -0.5), z: spot.z + 0.2 }, spot.turn);
  Object.assign(props, { from: [at.x, HOOK, at.z], fromTurn: at.turn });
  const hook = toWorld([at.x, HOOK - 0.006, at.z]);
  play({
    path: [{ x: spot.x, z: spot.z }],
    long: 2.3,
    beats: [
      { at: 0, run: () => start("rail", [{ seconds: 0.15 }, { seconds: 0.62, right: { at: hook, thumb: leftOf(spot.turn), world: true, thing: HOOKED }, reach: true, done: () => Object.assign(props, { cloth: "hand", hanger: { product, k } }) }, hold({ ...SHOW, at: [0.12, 1.5, -0.46] })], null, face(spot.turn)) },
      { at: 1.35, run: () => { Object.assign(props, { cloth: "hand", hanger: { product, k } }); start("show", [hold(SHOW)], null, face(lookBack(product))); } },
    ],
    end: () => {},
  });
}
/** The turn towards the camera of `viewOf`. */
function lookBack(product: number): number {
  const [eye, aim] = railView(product);
  return Math.atan2(-(eye[0] - aim[0]), -(eye[2] - aim[2]));
}

/** Back where it came from, and then on with the walk. */
export function putBack() {
  const { hanger, from } = props;
  if (!hanger) return leave();
  const spot = reachFor(hanger.product, { x: from[0], z: from[2] });
  scene = null;
  ownClothesOn();
  props.cloth = "hand";
  if (useShopping.getState().step !== "rail") {
    putAt(spot, spot.turn);
    live.body.own.fresh = true;
  }
  useShopping.setState({ step: "rail" });
  const hook = toWorld([from[0], from[1] - 0.006, from[2]]);
  play({
    path: [],
    long: 1.5,
    beats: [
      { at: 0, run: () => start("rail", [{ seconds: 0.3, right: SHOW }, { seconds: 0.6, right: { at: hook, thumb: leftOf(spot.turn), world: true, thing: HOOKED }, reach: true, done: () => Object.assign(props, { cloth: "none", hanger: null }) }, { seconds: 0.4 }], null, face(spot.turn)) },
    ],
    end: leave,
  });
}

/** To the mirror, once round, and it is on. */
export function tryOn() {
  const garment = chosenGarment();
  if (!garment) return browse();
  scene = null;
  const { top, bottom } = useWardrobe.getState();
  before ??= { top, bottom };
  putAt({ x: -1.5, z: -9.1 }, -Math.PI / 2);
  live.body.own.fresh = true;
  start("carry", [hold(SHOW)]);
  if (props.hanger) props.cloth = "hand";
  useShopping.setState({ step: "mirror", says: null });
  live.fitting.turn = 0;
  const wear = () => {
    props.cloth = "none";
    letGo();
    const now = chosenGarment();
    if (now) useWardrobe.getState().putOn(now);
  };
  play({
    path: [{ x: RUG.x, z: RUG.z }],
    long: 1.15,
    beats: [{ at: 0.5, run: wear }],
    each: (t) => void (live.fitting.turn = Math.PI * 2 * ramp(0, 1.1, t)),
    end: () => void (live.fitting.turn = 0),
  });
}

/** Own clothes on again, and the new ones on the counter, where they are folded. Only then there is something to pay. */
export function toTill() {
  if (!chosenGarment() || !paysFor("buy clothes")) return;
  scene = null;
  ownClothesOn();
  Object.assign(props, { cloth: "hand", sides: 0, hem: 0, over: 0 });
  putAt({ x: 0.95, z: -9.05 }, -1.2);
  live.body.own.fresh = true;
  start("carry", [hold(SHOW)]);
  useShopping.setState({ step: "till", says: null });
  useWorld.setState({ page: "bag" });
  const { x, top, z } = TILL;
  const down: Aim = { at: toWorld([x + 0.05, top + 0.12, z + 0.16]), thumb: leftOf(0), world: true, thing: HOOKED };
  play({
    path: [{ ...TILL.front }],
    long: 4,
    beats: [
      { at: 0, run: () => start("lay", [{ seconds: 0.55, right: down, reach: true, done: () => void (props.cloth = "counter") }, { seconds: 0.25 }], null, face(0)) },
      { at: 0.6, run: () => void (props.cloth = "counter") },
    ],
    each: (t) => {
      Object.assign(props, { sides: ramp(1.35, 2.05, t), hem: ramp(2.3, 2.95, t), over: ramp(3.2, 3.75, t) });
      const y = top + 0.03;
      const reach = 0.32 - 0.24 * props.sides;
      const lift = 0.13 * Math.sin(Math.PI * props.sides) + 0.13 * Math.sin(Math.PI * props.hem);
      // Her right hand is on the left as we see it.
      props.keeper =
        t < 0.75 || t > 3.85 ? [null, null]
        : t < 2.15 ? [[x - reach, y + lift, z], [x + reach, y + lift, z]]
        : t < 3.1 ? [[x - 0.09, y + lift, z - 0.2 + 0.26 * props.hem], [x + 0.09, y + lift, z - 0.2 + 0.26 * props.hem]]
        : [[x - 0.15, y + 0.12 * Math.sin(Math.PI * props.over), z - 0.04], [x + 0.15, y + 0.12 * Math.sin(Math.PI * props.over), z - 0.04]];
    },
    end: () => {},
  });
}

const THANKS = ["Thank you for shopping at", "Thanks for coming by"];
/** Paid: into a bag, over the counter, and a thank you. `then` is what the panel shows after it. */
export function sayThanks(then: "done" | "parcels") {
  scene = null;
  before = null;
  const { shop } = useToko.getState();
  // Whoever paid for what was in the bag already never put anything on the counter.
  const cloth = props.cloth === "counter";
  Object.assign(props, { sides: 1, hem: 1, over: 1, bag: { where: "counter", ...BAG_FROM } });
  useShopping.setState({ step: "thanks" });
  const { x, top, z } = TILL;
  const [stop, near] = [cloth ? x + 0.36 : x, z + 0.17];
  const grip = toWorld([x + 0.02, top + 0.43, near]);
  play({
    path: [],
    long: 6.2,
    beats: [
      { at: 1.9, run: () => void (props.cloth = "none") },
      { at: 2.9, run: () => useShopping.setState({ says: `${THANKS[0]} ${shop?.name ?? "our shop"}!` }) },
      { at: 2.6, run: () => start("bag", [{ seconds: 0.7, right: { at: grip, thumb: leftOf(0), world: true, thing: HANDLES }, reach: true, done: () => void (props.bag.where = "hand") }, hold(CARRY)], null, face(0)) },
      { at: 3.4, run: () => void (props.bag.where = "hand") },
      { at: 3.5, run: () => void (props.greets = true) },
    ],
    each: (t) => {
      const [rises, comes, goes] = [ramp(0.1, 0.55, t), ramp(0.4, 0.85, t), ramp(1.95, 2.55, t)];
      props.packed = cloth ? ramp(0.9, 1.8, t) : 0;
      const { bag } = props;
      if (bag.where === "counter") Object.assign(bag, { x: BAG_FROM.x + (stop - BAG_FROM.x) * comes + (x - stop) * goes, y: BAG_FROM.y + (top + 0.1 - BAG_FROM.y) * rises - 0.1 * comes, z: BAG_FROM.z + (z - BAG_FROM.z) * comes + 0.17 * goes });
      const y = bag.y + 0.3;
      props.keeper =
        t < 0.85 ? [null, [bag.x + 0.05, y, bag.z]]
        : t < 1.9 && cloth ? [[x - 0.12 + (stop - x) * props.packed, top + 0.05 + 0.42 * Math.sin(Math.min(1, props.packed * 1.25) * Math.PI * 0.6), z - 0.03], [stop + 0.14, y, bag.z]]
        : t < 2.7 ? [[bag.x - 0.15, y - 0.08, bag.z], [bag.x + 0.15, y - 0.08, bag.z]]
        : [null, null];
    },
    end: () => {
      Object.assign(props, { greets: false, packed: 0, hanger: null, keeper: [null, null] });
      useShopping.setState({ step: "done", says: null });
      if (then === "parcels") useWorld.setState({ page: "parcels" });
    },
  });
}

/** Out of the panel and on with the walk, in one's own clothes. */
export function leave() {
  scene = null;
  ownClothesOn();
  clear();
  letGo();
  const { walker } = live;
  walker.heading = walker.facing;
  Object.assign(walker, { vx: 0, vz: 0 });
  useShopping.setState({ step: "browse", acting: false, chosen: null, says: null });
  useWorld.setState({ mode: "walking" });
}
/** Whether they have paid for this look already. */
export const isPaid = (garment: Garment) => useWardrobe.getState().owned.some((own) => sameLook(own, garment));

// ---- The shopkeeper's hands ----

/** Something at `spot` in the room under a flat hand, as body.ts wants it: seen from her feet. She looks at the door. */
export function keeperGrip([x, y, z]: Spot, side: 0 | 1, root: { x: number; z: number; yaw: number }): Grip {
  const [cos, sin] = [Math.cos(root.yaw), Math.sin(root.yaw)];
  const [dx, dz] = [x - root.x, z - root.z];
  return { x: dx * cos - dz * sin, y: y - FLOOR + PALM, z: dx * sin + dz * cos, tx: side ? 1 : -1, ty: 0.1, tz: -0.15, hold: 1, close: 0.12 };
}

// ---- The camera ----

type View = [eye: Spot, aim: Spot];
function railView(product: number): View {
  const { from } = props;
  if (product >= PLACES - 3) return [[from[0] + 0.95, 1.62, -4.15], [from[0] + 0.1, 1.24, -6.4]];
  const side = Math.sign(from[0]) || 1;
  return [[side * 0.25, 1.62, from[2] + 1.55], [side * 3.0, 1.22, from[2]]];
}
const TILL_VIEW: View = [[0.62, 1.78, -8.3], [2.5, 1.2, -10.5]];
const MIRROR_VIEW = { wide: [[0.4, 1.28, -10.55], [-2.05, 0.98, -10.62]], tall: [[2.0, 1.4, -9.75], [-2.05, -0.62, -9.95]] } as const satisfies Record<string, View>;
/** The panel covers the right side of wide screens and the lower part of tall ones, so what matters goes beside it. */
export function viewOf(aspect: number): View {
  const { step, chosen } = useShopping.getState();
  const wide = aspect > 1;
  if (step === "mirror" || step === "browse") return MIRROR_VIEW[wide ? "wide" : "tall"] as unknown as View;
  const [eye, aim] = step === "rail" && chosen ? railView(chosen.product) : TILL_VIEW;
  const [dx, dz] = [aim[0] - eye[0], aim[2] - eye[2]];
  const far = Math.hypot(dx, dz);
  // On a phone on its side the panel takes half of the picture.
  const aside = aspect > 2 ? 0.42 : 0.24;
  if (wide) return [eye, [aim[0] - dz * aside, aim[1], aim[2] + dx * aside]];
  const till = step !== "rail";
  const back = till ? 0.7 : 0.5;
  return [[eye[0] - (dx / far) * back, eye[1] + 0.12, eye[2] - (dz / far) * back], [aim[0], aim[1] - far * (till ? 0.44 : 0.32), aim[2]]];
}
