// What the player's hands are busy with: a nozzle on its hose, or something from the shelves of
// the shop at the petrol station. An act is a short list of moves, each with places for the
// hands to be; body.ts bends arms and back to get there. Plain numbers, no drawing.
import type { Grip } from "./body.ts";
import { flat, PALM, PINCH, round, type Thing } from "./hand.ts";
import { GOODS, type GoodId, planSlots, type Slot } from "./goods.ts";
import type { Point } from "./layout.ts";
import { fromStation, HOLDERS, type Station, STATIONS } from "./stations.ts";
import { type Owned, tankOf } from "./fuel.ts";
import { isBike } from "./vehicles.ts";
import type { Walker } from "./walk.ts";

export type V3 = readonly [x: number, y: number, z: number];
/** A place for what a hand holds, in the world or seen from the feet of the body (right, up, back), and the way its thumb points. */
export interface Aim { at: V3; thumb: V3; world?: boolean; thing: Thing }
interface Move {
  seconds: number;
  right?: Aim;
  left?: Aim;
  /** Bend towards it. */
  reach?: boolean;
  /** Happens as the move ends. */
  done?(): void;
}
interface Act { name: string; stand: Point | null; facing: number | null; moves: Move[]; k: number; time: number; walked: number }

export interface Nozzle { what: "nozzle"; station: number; holder: number; vehicle: Owned; plugged: boolean }
export interface Taken {
  what: "good"; id: GoodId; station: number; slot: number; paid: boolean; opened: boolean;
  /** What is left of it, 1 to 0. */
  left: number;
  /** One mouthful is on its way in the right hand, and the pack is in the left. */
  bite: boolean;
}
export const SLOTS: readonly Slot[] = planSlots();

export const hands = {
  act: null as Act | null,
  held: null as Nozzle | Taken | null,
  /** What each hand, the right one first, closes round in this picture. */
  things: [null, null] as [Thing | null, Thing | null],
  /** Seconds since what is held last changed places. */
  since: 9,
  /** Which of SLOTS the player looks at, and what is gone from each shop until it is filled up again. */
  look: -1,
  /** The cold cabinet that is open while something is taken out of it. */
  door: -1,
  gone: STATIONS.map(() => new Set<number>()),
};

/** The handle of a nozzle or a plug. */
export const HANDLE = round(0.0165);
const HIP: Aim = { at: [0.27, 0.99, -0.33], thumb: [-0.1, -0.2, -1], thing: HANDLE };
const MOUTH: V3 = [0.012, 1.535, -0.155];
/** How things are carried: bags by their upper end, the rest around the middle. */
export const byEnd = (id: GoodId) => ["bag", "bar"].includes(GOODS[id].shape);
/** The lid of a bottle, and a crisp. */
const LID: Thing = { ...PINCH, r: 0.014 };
const CRISP: Thing = { ...PINCH, r: 0.006 };
/** The rounded edge of a pack, between thumb and fingers with the palm beside it. */
const edge = (id: GoodId): Thing => {
  const r = Math.min(0.022, Math.max(0.008, GOODS[id].size[2]! * 0.34));
  return { r, out: PALM + Math.max(0.03, r), down: 0.078 };
};
/** How a closed hand has it, and how far from there to the middle of the thing itself, away from the palm. */
export function inHand(id: GoodId): { thing: Thing; aside: number } {
  const { shape, size: [wide, , deep] } = GOODS[id] as unknown as { shape: string; size: [number, number, number] };
  if (byEnd(id)) return { thing: flat(0.002), aside: 0 };
  if (shape === "box") return { thing: edge(id), aside: PALM + 0.004 + wide / 2 - edge(id).out };
  return { thing: round(shape === "carton" ? Math.hypot(wide, deep) * 0.42 : (wide / 2) * (shape === "cup" ? 0.86 : 1)), aside: 0 };
}
/** The open pack in the left hand, held by its side. */
export function packOf(id: GoodId): { thing: Thing; aside: number } {
  const thing = edge(id);
  return { thing, aside: PALM + 0.006 + GOODS[id].size[0]! * 0.46 - thing.out };
}
/** What one bites off by itself, between the pads: a bar of chocolate, a loaf. */
export const biteOf = (id: GoodId): Thing => (id === "chocolate" ? flat(0.006) : id === "bread" ? flat(0.026) : CRISP);
const carry = (id: GoodId): Aim => ({ at: [0.2, 1.02, -0.33], thumb: [-0.08, 1, -0.12], thing: inHand(id).thing });
const hang = (id: GoodId): Aim => ({ at: [0.27, 0.76, -0.13], thumb: [-0.2, 0.1, -1], thing: inHand(id).thing });
/** Upright before the chest, a little to the left. */
const packAim = (id: GoodId): Aim => ({ at: [-0.04 - packOf(id).aside, 1.15, -0.34], thumb: [0.05, 1, -0.05], thing: packOf(id).thing });
/** The fist around a bottle whose mouth is at the lips, tipped by `tip`. */
function sip(id: GoodId, tip: number): Aim {
  const tall = GOODS[id].size[1]!;
  const a = 0.35 + tip * 1.35;
  const up: V3 = [0, Math.cos(a), Math.sin(a)];
  const back = tall * 0.56;
  return { at: [MOUTH[0] + 0.012, MOUTH[1] - up[1] * back, MOUTH[2] - up[2] * back], thumb: up, thing: inHand(id).thing };
}

export function start(name: string, moves: Move[], stand: Point | null = null, facing: number | null = null) {
  hands.act = { name, moves, stand, facing, k: 0, time: 0, walked: 0 };
}
export function drop() {
  const { held } = hands;
  if (held?.what === "good" && !held.paid) hands.gone[held.station]!.delete(held.slot);
  Object.assign(hands, { act: null, held: null, since: 9 });
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Moves the act on. True while it also moves the feet: a step or two to where the hands can reach. */
export function stepHands(walker: Walker, dt: number): boolean {
  hands.since += dt;
  const { act } = hands;
  if (!act) return false;
  if (act.stand || act.facing !== null) {
    const [dx, dz] = act.stand ? [act.stand.x - walker.x, act.stand.z - walker.z] : [0, 0];
    const far = Math.hypot(dx, dz);
    const off = act.facing === null ? 0 : wrap(act.facing - walker.facing);
    act.walked += dt;
    if ((far > 0.05 || Math.abs(off) > 0.15) && act.walked < 1.3) {
      const pace = Math.min(1.5, far / 0.16);
      Object.assign(walker, far > 0.02 ? { vx: (dx / far) * pace, vz: (dz / far) * pace } : { vx: 0, vz: 0 });
      walker.facing += off * (1 - Math.exp(-dt * 9));
      return true;
    }
    if (act.facing !== null) walker.facing = act.facing;
    act.stand = null;
    act.facing = null;
    Object.assign(walker, { vx: 0, vz: 0 });
  }
  const move = act.moves[act.k]!;
  act.time += dt;
  if (act.time >= move.seconds) {
    act.time = 0;
    act.k++;
    move.done?.();
    // What it did may have begun something else.
    if (hands.act === act && act.k >= act.moves.length) hands.act = null;
  }
  return true;
}

/** Of the body in this picture: where both fists should be, how far it bends, and how high that is. */
export function graspOf(root: { x: number; z: number; yaw: number }, floor: number): { holds: [Grip | null, Grip | null]; reach: number; reachLow: number } {
  const { act, held } = hands;
  const move = act && !act.stand && act.facing === null ? act.moves[act.k] : undefined;
  const rest = !held ? undefined : held.what === "nozzle" ? (held.plugged ? undefined : HIP) : held.bite || (held.opened && GOODS[held.id].food) ? undefined : byEnd(held.id) ? hang(held.id) : carry(held.id);
  const [cos, sin] = [Math.cos(root.yaw), Math.sin(root.yaw)];
  const own = ([x, y, z]: V3): V3 => [x * cos - z * sin, y, x * sin + z * cos];
  let low = 0.95;
  const gripOf = (aim: Aim | undefined): Grip | null => {
    if (!aim) return null;
    const [x, y, z] = aim.world ? own([aim.at[0] - root.x, aim.at[1] - floor, aim.at[2] - root.z]) : aim.at;
    const [tx, ty, tz] = aim.world ? own(aim.thumb) : aim.thumb;
    if (aim.world) low = y;
    return { x, y, z, tx, ty, tz, hold: 1, close: 0.7, out: aim.thing.out, down: aim.thing.down };
  };
  const pack = held?.what === "good" && held.opened && GOODS[held.id].food ? packAim(held.id) : undefined;
  const aims = [move?.right ?? rest, move?.left ?? pack] as const;
  hands.things = [aims[0]?.thing ?? null, aims[1]?.thing ?? null];
  const holds: [Grip | null, Grip | null] = [gripOf(aims[0]), gripOf(aims[1])];
  return { holds, reach: move?.reach ? 1 : 0, reachLow: low };
}

// ---- The nozzle ----

/** Where fuel goes in, seen from the vehicle (right, up, back), and the way out of it. */
const side = (x: number, z = 1.5) => ({ at: [x, 0.82, z] as V3, out: [0.88, 0.46, 0.08] as V3 });
const onTop = (y: number, z: number) => ({ at: [0, y, z] as V3, out: [0, 0.96, 0.28] as V3 });
export const FILLERS: Record<Owned, { at: V3; out: V3 }> = {
  hatch: side(0.8), mpv: side(0.857), jeep: side(0.814, 1.3), sedan: side(0.877), suv: side(0.948),
  bebek: onTop(0.755, 0.12), matic: onTop(0.72, 0.05), retro: onTop(0.721, 0.12), maxi: onTop(0.735, 0.05), trail: onTop(1.0, -0.17), cafe: onTop(0.9, -0.13),
  naked: onTop(0.95, -0.12), bobber: onTop(0.865, -0.18), sport: onTop(0.968, -0.13), chopper: onTop(0.98, -0.21),
  coupe: { at: [0.985, 0.82, 1.5], out: [0.88, 0.46, 0.08] },
  volt: { at: [0.985, 0.82, 1.5], out: [0.88, 0.46, 0.08] },
  kutilang: side(0.83, 1.05), brantas: side(0.92), kelud: side(0.985),
  twin: { at: [0, 0.925, -0.225], out: [0, 0.96, 0.28] },
};
/** Metres of hose from its mast. */
export const HOSE = { petrol: 5.2, battery: 6.6 };
/** From the middle of the fist to where the nozzle disappears. */
const DEEP = { petrol: 0.17, battery: 0.19 };
/** Turns something seen from a vehicle or a body that points along `heading` into the world. */
export const turned = ([x, y, z]: V3, heading: number): V3 => {
  const [cos, sin] = [Math.cos(heading), Math.sin(heading)];
  return [x * cos + z * sin, y, -x * sin + z * cos];
};
/** The fist of whoever holds the nozzle in the filler, and the way the nozzle points. */
export function fillerOf(id: Owned, at: { x: number; z: number; heading: number }, floor: number): { fist: V3; along: V3; spot: V3 } {
  const filler = FILLERS[id];
  const [spot, out] = [turned(filler.at, at.heading), turned(filler.out, at.heading)];
  const deep = DEEP[tankOf(id).kind];
  const where: V3 = [at.x + spot[0], floor + spot[1], at.z + spot[2]];
  return { spot: where, fist: [where[0] + out[0] * deep, where[1] + out[1] * deep, where[2] + out[2] * deep], along: [-out[0], -out[1], -out[2]] };
}
export interface Hung { station: number; holder: number; at: V3; out: Point; colour: string }
/** Every nozzle and plug in town, where it hangs. */
export const HUNG: readonly Hung[] = STATIONS.flatMap((s, station) =>
  HOLDERS[s.kind].map(({ at: [x, y, z], side, colour }, holder) => {
    // Between two pumps there is no room: one stands before them, on the lane's side.
    const [p, q] = [fromStation(s, x!, z!), s.kind === "petrol" ? fromStation(s, x!, z! + Math.sign(z! - 1)) : fromStation(s, x! + side, z!)];
    return { station, holder, colour, at: [p.x, y!, p.z] as V3, out: { x: q.x - p.x, z: q.z - p.z } };
  }),
);
/** The nearest one to take, and how far it is. Each vehicle drinks from the green one, or whichever is closer. */
export function nearestHung(p: Point, kind: Station["kind"]): { hung: Hung; far: number } | null {
  let best: { hung: Hung; far: number } | null = null;
  for (const hung of HUNG) {
    if (STATIONS[hung.station]!.kind !== kind) continue;
    const far = Math.hypot(hung.at[0] - p.x, hung.at[2] - p.z);
    if (!best || far < best.far) best = { hung, far };
  }
  return best;
}
/** A place to stand in front of something at `at`, on its side `out`. */
const before = (at: V3, out: Point, far: number) => ({ stand: { x: at[0] + out.x * far, z: at[2] + out.z * far }, facing: Math.atan2(out.x, out.z) });

export function takeNozzle(hung: Hung, vehicle: Owned) {
  const { stand, facing } = before(hung.at, hung.out, 0.5);
  const right: Aim = { at: hung.at, thumb: [-hung.out.x * 0.6, -0.8, -hung.out.z * 0.6], world: true, thing: HANDLE };
  start("nozzle", [{ seconds: 0.6, right, reach: true, done: () => Object.assign(hands, { held: { what: "nozzle", station: hung.station, holder: hung.holder, vehicle, plugged: false }, since: 0 }) }, { seconds: 0.4 }], stand, facing);
}
export function hangNozzle(hung: Hung) {
  const { stand, facing } = before(hung.at, hung.out, 0.5);
  const right: Aim = { at: hung.at, thumb: [-hung.out.x * 0.6, -0.8, -hung.out.z * 0.6], world: true, thing: HANDLE };
  start("nozzle", [{ seconds: 0.6, right, reach: true, done: () => Object.assign(hands, { held: null, since: 0 }) }, { seconds: 0.25 }], stand, facing);
}
/** Into the filler, or out of it again. */
export function plug(nozzle: Nozzle, at: { x: number; z: number; heading: number }, floor: number, from: Point, done: () => void) {
  const { fist, along } = fillerOf(nozzle.vehicle, at, floor);
  const [dx, dz] = [from.x - fist[0], from.z - fist[2]];
  const far = Math.hypot(dx, dz) || 1;
  // Beside the car stand square to it; round the motorbike anywhere will do.
  const flat = Math.hypot(along[0], along[2]);
  const out = isBike(nozzle.vehicle) ? { x: dx / far, z: dz / far } : { x: -along[0] / flat, z: -along[2] / flat };
  const { stand, facing } = before(fist, out, 0.5);
  const right: Aim = { at: fist, thumb: along, world: true, thing: HANDLE };
  const plugged = !nozzle.plugged;
  start("nozzle", [{ seconds: 0.7, right, reach: true, done: () => (Object.assign(hands, { held: { ...nozzle, plugged }, since: 0 }), done()) }, { seconds: plugged ? 0.45 : 0.3, ...(plugged && { right, reach: true }) }], stand, facing);
}

// ---- Things from the shop ----

export function slotSpot(station: number, slot: Slot): V3 {
  const p = fromStation(STATIONS[station]!, slot.x, slot.z);
  return [p.x, slot.y + GOODS[slot.good].size[1]! * (byEnd(slot.good) ? 0.93 : 0.45), p.z];
}
export function outOf(station: number, slot: Slot): Point {
  const s = STATIONS[station]!;
  const [a, b] = [fromStation(s, 0, 0), fromStation(s, slot.outX, slot.outZ)];
  return { x: b.x - a.x, z: b.z - a.z };
}
export function takeGood(station: number, index: number, back = false) {
  const slot = SLOTS[index]!;
  const [at, out] = [slotSpot(station, slot), outOf(station, slot)];
  const { stand, facing } = before(at, out, slot.door >= 0 ? 0.62 : 0.54);
  // Bags are taken by the edge above, fingers behind it and the thumb in front.
  const right: Aim = { at, thumb: byEnd(slot.good) ? [-out.z, 0, out.x] : [0, 1, 0], world: true, thing: byEnd(slot.good) ? PINCH : inHand(slot.good).thing };
  const gone = hands.gone[station]!;
  const done = back
    ? () => (gone.delete(index), Object.assign(hands, { held: null, since: 0 }))
    : () => (gone.add(index), Object.assign(hands, { held: { what: "good", id: slot.good, station, slot: index, paid: false, opened: false, left: 1, bite: false } satisfies Taken, since: 0 }));
  hands.door = slot.door;
  start("shelf", [{ seconds: slot.door >= 0 ? 0.35 : 0.05 }, { seconds: 0.55, right, reach: true, done }, { seconds: 0.35 }], stand, facing);
}
/** Hands it to whoever is behind the till, and gets it back. */
export function showGood(id: GoodId, facing: number, done: () => void) {
  const right: Aim = byEnd(id) ? { at: [0.1, 1.22, -0.55], thumb: [-1, 0, 0.2], thing: PINCH } : { at: [0.06, 1.16, -0.52], thumb: [-0.1, 1, -0.1], thing: inHand(id).thing };
  start("till", [{ seconds: 0.55, right, reach: true }, { seconds: 0.5, right, done }, { seconds: 0.2 }], null, facing);
}
/** Opens it the first time, then a few mouthfuls. Half of it is gone after that. */
export function consume(good: Taken, done: (part: number) => void) {
  const { id } = good;
  const moves: Move[] = [];
  const share = good.left > 0.5 ? 0.5 : good.left;
  const [, tall] = GOODS[id].size as [number, number, number];
  if (GOODS[id].drink || GOODS[id].shape === "cup") {
    const { thing } = inHand(id);
    const hold: Aim = { at: [0.03, 1.08, -0.36], thumb: [0, 1, -0.05], thing };
    // The other hand comes from its own side, round the lid.
    const lid: Aim = { at: [0.03, 1.08 + tall * 0.52, -0.375], thumb: [0.15, 1, -0.2], thing: LID };
    if (!good.opened)
      moves.push(
        { seconds: 0.45, right: hold, left: lid },
        { seconds: 0.3, right: hold, left: { ...lid, thumb: [-0.1, 0.9, 0.5] } },
        { seconds: 0.2, right: hold, left: { ...lid, at: [0.0, lid.at[1] + 0.05, -0.375], thumb: [-0.1, 0.9, 0.5] }, done: () => void (good.opened = true) },
        { seconds: 0.3, right: hold, left: { at: [-0.22, 0.98, -0.22], thumb: [0.2, 0.6, -0.8], thing: LID } },
      );
    moves.push({ seconds: 0.5, right: sip(id, 0) }, ...Array.from({ length: 5 }, () => ({ seconds: 0.34, right: sip(id, 0.6 + 0.35 * (1 - good.left)), done: () => ((good.left -= share / 5), done(share / 5)) })), { seconds: 0.35, right: sip(id, 0) });
  } else {
    const { at: pack } = packAim(id);
    const middle = pack[0] + packOf(id).aside;
    // Both hands at the upper edge, thumbs towards the eyes, and pull.
    const top = pack[1] + tall * 0.47;
    const tear = (side: 1 | -1, wide: number, up = 0): Aim => ({ at: [middle + side * wide, top + up, pack[2]], thumb: [-side * 0.9, 0.1, 0.35], thing: PINCH });
    if (!good.opened)
      moves.push(
        { seconds: 0.45, right: tear(1, 0.03), left: tear(-1, 0.03) },
        { seconds: 0.3, right: tear(1, 0.075, 0.015), left: tear(-1, 0.045), done: () => void (good.opened = true) },
      );
    const whole = id === "bread" || id === "chocolate";
    const bites = whole ? 1 : 3;
    const thing = biteOf(id);
    // Held from below, or a crisp between the tips.
    const lips: Aim = whole
      ? { at: [MOUTH[0] + 0.01, MOUTH[1] - tall * 0.72, MOUTH[2] - 0.035], thumb: [-0.75, 0.1, 0.5], thing }
      : { at: [MOUTH[0] + 0.012, MOUTH[1] - 0.012, MOUTH[2] - 0.028], thumb: [-0.75, 0.35, 0.45], thing };
    for (let k = 0; k < bites; k++)
      moves.push(
        { seconds: 0.4, right: { at: [middle + 0.02, top + (whole ? 0.02 : -0.02), pack[2]], thumb: [-1, 0.1, 0.25], thing }, done: () => void (good.bite = true) },
        { seconds: 0.45, right: lips },
        { seconds: 0.3, right: lips, done: () => ((good.left -= share / bites), (good.bite = whole), done(share / bites)) },
      );
  }
  moves.push({
    seconds: 0.3,
    done: () => {
      good.bite = false;
      if (good.left < 0.02) Object.assign(hands, { held: null, since: 0 });
    },
  });
  start(GOODS[id].drink ? "drink" : "eat", moves);
}
