// The rides as they happen: somebody at the kerb who wants to go somewhere, or a driver on the way
// to the player. rules.ts says what counts, here it meets the town. Nothing halfway is saved.
import { create } from "zustand";
import { paysFor } from "../game/paying.ts";
import { endFilm, startFilm } from "../game/film.ts";
import { usePerks } from "../game/perks.ts";
import { fromPlace } from "../game/boarding.ts";
import { forward, nearestRoad, type Point, roadDistance } from "../game/layout.ts";
import type { Obstacle } from "../game/ride.ts";
import { restingOn } from "../game/stage.ts";
import { arrival as streets } from "../game/tiles.ts";
import type { BikeId } from "../game/vehicles.ts";
import { place } from "../game/walk.ts";
import { arrive, live, setPin, useWorld, whereabouts } from "../game/world.ts";
import { placeRunner, type Runner, createRunner, stepRunner } from "../missions/run.ts";
import { usePlay } from "../missions/play.ts";
import { createTrack, type Track, wayThrough } from "../missions/track.ts";
import { callOff, hailPlayers, useHail } from "../online/hail.ts";
import { myName, nameOf } from "../online/names.ts";
import { usePurse } from "../online/purse.ts";
import { coins } from "../online/rewards.ts";
import { fareOf } from "../online/rides.ts";
import { accountSlot } from "../shop/store.ts";
import { collectRide, collectsAlone, earn, pocket, RIDES_A_DAY, spend } from "./link.ts";
import { findTrip, rideLength, standNear, startFor } from "./places.ts";
import { besideOf, type Saddle, TURNED } from "./pose.ts";
import { accept, addRide, type Card, climbOn, createCard, createDrive, type Drive, fareFor, finish, lineAt, NAME, openToday, OUCH, paidOne, PAUSE, plateOf, readCard, type Receipt, type Stand, stepDrive, type Trip } from "./rules.ts";

// ---- Somebody on their feet, or on the back seat ----

export interface Figure extends Point {
  heading: number;
  stage: "waits" | "walks" | "climbs" | "sits" | "down" | "leaves" | "gone";
  /** Metres walked, and how much of a walk it is. */
  far: number;
  much: number;
  /** Seconds in this stage, and how far into the seat. */
  time: number;
  u: number;
  side: 1 | -1;
  wave: number;
}
export const createFigure = ({ x, z, heading }: Point & { heading: number }): Figure => ({ x, z, heading, stage: "waits", far: 0, much: 0, time: 0, u: 0, side: -1, wave: 0 });
const PACE = 1.45;
/** Seconds to get on, and off. */
const [ON, OFF] = [2.1, 1.7];
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const turnTo = (f: Figure, heading: number, dt: number) => void (f.heading += wrap(heading - f.heading) * (1 - Math.exp(-dt * 8)));
const go = (f: Figure, stage: Figure["stage"]) => void Object.assign(f, { stage, time: 0 });
/** One step on foot towards a place. True once there. */
export function walkTo(f: Figure, to: Point, dt: number, near = 0.06): boolean {
  const [dx, dz] = [to.x - f.x, to.z - f.z];
  const far = Math.hypot(dx, dz);
  if (far < near) {
    f.much = Math.max(0, f.much - dt * 6);
    return true;
  }
  // Slower for the last step, or one overshoots.
  f.much = Math.min(1, f.much + dt * 4);
  const step = Math.min(far, PACE * Math.min(f.much + 0.15, far / 0.3 + 0.2, 1) * dt);
  turnTo(f, Math.atan2(-dx, -dz), dt);
  f.x += (dx / far) * step;
  f.z += (dz / far) * step;
  f.far += step;
  return false;
}
export const saddleOf = (bike: BikeId): Saddle => {
  const [, high, back] = restingOn(bike);
  return { high: high - 0.015, back: back - 0.03 };
};
type Bike = Point & { heading: number };
export const sideOf = (bike: Bike, at: Point): 1 | -1 => {
  const ahead = forward(bike.heading);
  return (at.x - bike.x) * -ahead.z + (at.z - bike.z) * ahead.x > 0 ? 1 : -1;
};
export const besideBike = (bike: Bike, saddle: Saddle, side: number) => {
  const { out, back } = besideOf(saddle);
  return fromPlace(bike, out * side, back);
};
/** Walks there, turns, and gets on. True once they sit. */
export function getOnBike(f: Figure, bike: Bike, saddle: Saddle, dt: number): boolean {
  if (f.stage === "waits") {
    f.side = sideOf(bike, f);
    go(f, "walks");
  }
  if (f.stage === "walks") {
    const to = besideBike(bike, saddle, f.side);
    // Never through the motorbike: round its tail.
    const across = sideOf(bike, f) !== f.side;
    if (across) {
      walkTo(f, fromPlace(bike, f.side * 0.3, 1.9), dt, 0.1);
      return false;
    }
    if (!walkTo(f, to, dt)) return false;
    const yaw = bike.heading + TURNED * f.side;
    turnTo(f, yaw, dt);
    f.time += dt;
    if (Math.abs(wrap(yaw - f.heading)) > 0.08 && f.time < 1.2) return false;
    go(f, "climbs");
    f.u = 0;
  }
  if (f.stage === "climbs") {
    f.u = Math.min(1, f.u + dt / ON);
    if (f.u >= 1) go(f, "sits");
  }
  return f.stage === "sits";
}
/** The other way round. True once they stand beside it. */
export function getOffBike(f: Figure, bike: Bike, saddle: Saddle, dt: number): boolean {
  if (f.stage === "sits") go(f, "down");
  if (f.stage !== "down") return true;
  f.u = Math.max(0, f.u - dt / OFF);
  Object.assign(f, besideBike(bike, saddle, f.side), { heading: bike.heading + TURNED * f.side, much: 0 });
  if (f.u > 0) return false;
  go(f, "leaves");
  return true;
}

// ---- What the screen shows ----

export interface Sign {
  title: string;
  big: string;
  small: string;
  bar: number | null;
  tone: "" | "good" | "bad";
}
interface Shown {
  card: Card | null;
  /** On duty: orders come in while riding. */
  online: boolean;
  offer: Trip | null;
  /** Seconds left to take it, in whole. */
  left: number;
  sign: Sign | null;
  /** What a passenger says, or what just happened. */
  line: { who: string; text: string; id: number } | null;
  receipt: (Receipt & { paid: boolean }) | null;
  hire: HirePhase | null;
  /** What G does right now. */
  act: string | null;
  /** Another player waits for a yes or no: an order, or the fare. */
  asks: boolean;
  /** Behind another player, or on the way onto the seat. */
  behind: boolean;
  /** A ride with another player that ended well. */
  bill: { role: "rider" | "driver"; name: string; to: string; fare: number } | null;
}
export const useOjek = create<Shown>(() => ({ card: null, online: false, offer: null, left: 0, sign: null, line: null, receipt: null, hire: null, act: null, asks: false, behind: false, bill: null }));
export const show = (some: Partial<Shown>) => {
  const old = useOjek.getState();
  if ((Object.keys(some) as (keyof Shown)[]).some((key) => old[key] !== some[key])) useOjek.setState(some);
};
let lines = 0;
export const say = (who: string, text: string) => useOjek.setState({ line: { who, text, id: ++lines } });
let signed = 0;
/** Ten times a second, and only what is new. */
export function sign(make: () => Sign) {
  if (performance.now() - signed < 100) return;
  signed = performance.now();
  const [next, old] = [make(), useOjek.getState().sign];
  if (!old || (Object.keys(next) as (keyof Sign)[]).some((key) => (key === "bar" ? Math.abs((next.bar ?? 0) - (old.bar ?? 0)) > 0.004 : next[key] !== old[key]))) useOjek.setState({ sign: next });
}

/** The same rule as for missions: only a flag raised here is lowered here. */
let raised = false;
export function duty(on: boolean) {
  if (on || raised) live.duty = on;
  raised = on;
}
/** A mission or a street race keeps the player busy. */
export const elsewhere = () => (live.duty && !raised) || usePlay.getState().kind !== null || usePlay.getState().card !== null;
export const inTown = () => {
  const { mapOpen, travelling, away, filming, mode } = useWorld.getState();
  return !mapOpen && !travelling && !away && !filming && (mode === "walking" || mode === "riding" || mode === "driving");
};
export const metres = (far: number) => (far < 1000 ? `${Math.round(far / 10) * 10} m` : `${(far / 1000).toFixed(1)} km`);
/** Takes the pin away only if it is one of ours. */
let pinned: string | null = null;
export function pin(at: Stand | null, name = "") {
  if (at) setPin({ x: at.x, z: at.z, name });
  else if (pinned && useWorld.getState().pin?.name === pinned) setPin(null);
  pinned = at && name;
}

/** The game takes a pin away some seconds after it was reached, and by then there may be a new one. */
export const repin = (at: Stand, name: string, far: number) => void (far > 25 && !useWorld.getState().pin && pin(at, name));

// ---- The driver's card ----

const SLOT = "mampir.ojek";
export function openCard() {
  let card: Card | null = null;
  try {
    card = readCard(localStorage.getItem(accountSlot(SLOT)));
  } catch {
    // Private windows may refuse.
  }
  stopDriving();
  useOjek.setState({ card, online: false });
  usePerks.setState({ driver: card !== null });
}
function keep(card: Card) {
  useOjek.setState({ card });
  usePerks.setState({ driver: true });
  try {
    localStorage.setItem(accountSlot(SLOT), JSON.stringify(card));
  } catch {
    // It still holds for this visit.
  }
}
export function register() {
  if (!paysFor("drive for Kera Ride") || useOjek.getState().card) return;
  keep(createCard(nameOf(myName()), Math.random));
}
export function setOnline(online: boolean) {
  if (online && !useOjek.getState().card) return;
  if (!online && !ojek.drive) show({ offer: null });
  next = 3 + Math.random() * 3;
  useOjek.setState({ online });
}

/** When the last payment in OJIR went through, or was refused. */
let asked = -Infinity;
/** Seconds until the contract pays again. */
export const untilPaid = () => Math.max(0, PAUSE - (performance.now() - asked) / 1000);
/** One finished ride, paid by the Griya contract. */
export async function collect(): Promise<boolean> {
  const { card } = useOjek.getState();
  if (!card?.owed || untilPaid() > 0 || openToday(card, RIDES_A_DAY) === 0) return false;
  asked = performance.now();
  const slot = accountSlot(SLOT);
  if (!(await collectRide())) return false;
  asked = performance.now();
  const now = useOjek.getState().card;
  // Another account may have come in meanwhile.
  if (now && accountSlot(SLOT) === slot) keep(paidOne(now));
  return true;
}
let refused = 0;
function stepPay() {
  if (refused > performance.now() || !useOjek.getState().card?.owed || !collectsAlone() || untilPaid() > 0) return;
  // After a refusal there is no hurry.
  refused = performance.now() + 300_000;
  void collect().then((ok) => ok && (refused = 0));
}

// ---- Driving for others ----

export const ojek = {
  drive: null as Drive | null,
  /** The passenger, who is still seen for a while after the ride. */
  figure: null as (Figure & { look: string; colour: string }) | null,
  hire: null as Hire | null,
};
/** Seconds until the next order. */
let next = 4;
let last = "";
/** How far the last picture was, for hits and for what is said. */
const was = { hit: 9, done: 0, off: 0 };
const NEAR = 7.5;

export function stopDriving() {
  const { drive, figure } = ojek;
  if (figure) figure.stage === "sits" || figure.stage === "climbs" ? (figure.stage = "gone") : go(figure, "leaves");
  if (drive) pin(null);
  ojek.drive = null;
  next = 9 + Math.random() * 6;
  duty(false);
  show({ offer: null, sign: null, act: null });
}
export function takeOffer() {
  const { drive } = ojek;
  if (drive?.phase !== "offer") return;
  const { from, who } = drive.trip;
  accept(drive, rideLength(whereabouts(), from));
  goal = undefined;
  ojek.figure = { ...createFigure(from), look: who.look, colour: who.colour };
  duty(true);
  pin(from, who.name);
  live.noises.push({ kind: "bell", ...whereabouts() });
  show({ offer: null, receipt: null });
}
export function dropOffer() {
  if (ojek.drive?.phase === "offer") stopDriving();
}

function stepOffers(dt: number) {
  const { online } = useOjek.getState();
  if (!online || useWorld.getState().mode !== "riding" || live.ride.spec.id === "bobber" || ojek.hire || withPlayer() || elsewhere()) return;
  next -= dt;
  if (next > 0) return;
  const trip = findTrip(whereabouts(), Math.random, last);
  next = 6;
  if (!trip) return;
  last = trip.who.name;
  ojek.drive = createDrive(trip);
  live.noises.push({ kind: "bell", ...whereabouts() });
  show({ offer: trip, left: Math.ceil(ojek.drive.left) });
}

function stepDriving(drive: Drive, dt: number) {
  const { ride } = live;
  const riding = useWorld.getState().mode === "riding";
  const { who, from, to } = drive.trip;
  const hit = ride.sinceHit < was.hit && ride.hit > 0.14 ? ride.hit : 0;
  was.hit = ride.sinceHit;
  if (elsewhere()) return stopDriving();
  if (drive.phase === "offer") {
    if (!riding || stepDrive(drive, { hit: 0, slip: 0, speed: 0 }, dt) === "late") return stopDriving();
    return show({ left: Math.ceil(drive.left) });
  }
  const figure = ojek.figure!;
  const saddle = saddleOf(ride.spec.id);
  const still = Math.abs(ride.speed) < 0.7;
  const far = Math.hypot(ride.x - figure.x, ride.z - figure.z);
  if (drive.phase === "pickup") {
    const climbing = figure.stage === "climbs";
    if (!climbing && !(riding && still && far < NEAR)) {
      if (figure.stage === "walks") go(figure, "waits");
      figure.much = Math.max(0, figure.much - dt * 5);
      figure.wave += ((far < 45 ? 1 : 0) - figure.wave) * Math.min(1, dt * 4);
      const see = far < 30 ? Math.atan2(figure.x - ride.x, figure.z - ride.z) : from.heading + Math.PI;
      turnTo(figure, see, dt * 0.5);
      if (stepDrive(drive, { hit: 0, slip: 0, speed: 0 }, dt) === "gone") {
        say(who.name, "I waited long enough. I'll walk.");
        return stopDriving();
      }
    } else {
      figure.wave = Math.max(0, figure.wave - dt * 3);
      // Nobody drives off while somebody has a foot in the air.
      if (climbing) ride.speed = 0;
      if (getOnBike(figure, ride, saddle, dt)) {
        climbOn(drive);
        Object.assign(was, { done: 0, off: 0 });
        pin(to, to.name);
        say(who.name, `To ${to.name}, please!`);
      }
    }
    repin(from, who.name, far);
    return sign(() => ({
      title: `Pick up ${who.name}`, big: far < 12 ? "Here" : metres(far), tone: drive.left < 15 ? "bad" : "",
      small: figure.stage === "climbs" ? "Hold still" : far < 12 ? (still ? "They are coming" : "Stop beside them") : `Waits ${Math.ceil(drive.left)} s`, bar: null,
    }));
  }
  // On the way.
  const left = Math.hypot(ride.x - to.x, ride.z - to.z);
  if (figure.stage === "down" || (riding && still && left < NEAR + 1.5)) {
    ride.speed = 0;
    sign(() => ({ title: `${who.name} to ${to.name}`, big: "Here we are", small: "Hold still", tone: "good", bar: null }));
    // To the pavement, not into the traffic.
    if (figure.stage === "sits") figure.side = sideOf(ride, to);
    if (getOffBike(figure, ride, saddle, dt)) done(drive);
    return;
  }
  const fuss = stepDrive(drive, { hit, slip: 0, speed: Math.abs(ride.speed) }, dt);
  if (fuss === "knock") say(who.name, OUCH[drive.knocks % OUCH.length]!);
  was.off = riding ? 0 : was.off + dt;
  if (fuss === "off" || was.off > 14) {
    say(who.name, fuss === "off" ? "Stop! I'd rather walk!" : "Hello? I'm getting another ride.");
    keep(addRide(useOjek.getState().card!, { who: who.name, to: to.name, fare: 0, tip: 0, stars: 1, words: "" }));
    pin(null);
    Object.assign(figure, besideBike(ride, saddle, figure.side), { u: 0 });
    go(figure, "leaves");
    return stopDriving();
  }
  repin(to, to.name, left);
  const along = Math.max(was.done, Math.min(0.98, 1 - (left * 1.25) / drive.trip.metres));
  const text = lineAt(who.mood, was.done, along);
  was.done = along;
  if (text) say(who.name, text);
  sign(() => ({
    title: `${who.name} to ${to.name}`, big: left < 14 ? "Stop here" : metres(byRoad(ride, to, left)), tone: drive.comfort < 0.45 || drive.time > drive.due * 1.15 ? "bad" : "",
    small: drive.time > drive.due ? "They look at the clock" : drive.comfort > 0.85 ? "Sits well" : drive.comfort > 0.5 ? "Holds on tight" : "Wants to get off", bar: drive.comfort,
  }));
}
/** Metres along the streets, as the green board counts them. Worked out once a second. */
const road = { at: 0, to: null as Stand | null, far: 0 };
export function byRoad(from: Point, to: Stand, straight: number): number {
  const now = performance.now();
  if (road.to !== to || now - road.at > 1000) Object.assign(road, { at: now, to, far: rideLength(from, to) });
  return Math.max(straight, road.far);
}
function done(drive: Drive) {
  const receipt = finish(drive);
  const { card } = useOjek.getState();
  earn(receipt.fare + receipt.tip);
  if (card) keep(addRide(card, receipt));
  const me = whereabouts();
  live.noises.push({ kind: "bell", x: me.x, z: me.z });
  stopDriving();
  useOjek.setState({ receipt: { ...receipt, paid: true } });
}

/** After the ride they go their way, and are gone when nobody looks. */
function stepLeaving(dt: number) {
  const { figure, drive } = ojek;
  if (!figure || (drive && drive.phase !== "offer")) return;
  if (figure.stage === "gone") return void (ojek.figure = null);
  figure.time += dt;
  figure.wave = Math.max(0, figure.wave - dt * 3);
  // Off the road, and there they stay and look around.
  if (goal === undefined) goal = roadDistance(figure.x, figure.z) < 0.8 ? standNear(figure) : null;
  if (goal && walkTo(figure, goal, dt, 0.2)) turnTo(figure, goal.heading, dt * 0.4);
  if (!goal) figure.much = Math.max(0, figure.much - dt * 5);
  const me = whereabouts();
  if (Math.hypot(me.x - figure.x, me.z - figure.z) > 55 || figure.time > 90) {
    ojek.figure = null;
  }
}
let goal: Stand | null | undefined;

// ---- Being driven ----

export type HirePhase = "searching" | "coming" | "here" | "climbs" | "rides" | "down" | "leaves";
export interface Hire {
  phase: HirePhase;
  time: number;
  driver: { name: string; plate: string };
  from: Stand;
  to: Stand;
  fare: number;
  way: Way;
  /** The way of the ride itself, worked out while the driver is still coming. */
  ride: Way | null;
  runner: Runner;
  /** Where it is in the picture. After a change of ways it turns round smoothly. */
  at: Bike;
  turn: { from: Bike; left: number } | null;
  /** The player. */
  me: Figure;
  box: Obstacle;
  said: number;
  /** On the way out of town. */
  off: boolean;
}
interface Way {
  track: Track;
  /** Beside the middle of the street where it stops. */
  kerb: number;
}
const DRIVERS = ["Cak Rudi", "Cak Udin", "Cak Man", "Cak Budiono", "Ning Sri", "Ning Tutik", "Cak Agus"];
/** A bike with somebody on it takes it easy. */
const RIDER = { grip: 4.6, brakes: 2.6, top: 12.5 };
export const SEAT: Saddle = saddleOf("matic");

export function wayTo(from: Point, to: Stand): Way {
  // From the street, not from the pavement beside it.
  const { road, along } = nearestRoad(from, 1);
  const { x, z } = road.path.at(along);
  const track = createTrack(wayThrough([{ x, z }, to], 1), RIDER, { rounds: 40 });
  // They stop at the end of it.
  const last = track.limits.length - 1;
  for (let i = last; i >= 0 && last - i < 24; i--) track.limits[i] = Math.min(track.limits[i]!, 0.5 + Math.sqrt(2 * 2.2 * Math.max(0, track.length - i * 3 - 1)));
  const end = track.path.at(track.length);
  const left = forward(end.heading + Math.PI / 2);
  const across = (to.x - end.x) * left.x + (to.z - end.z) * left.z;
  return { track, kerb: Math.sign(across) * Math.max(0, Math.abs(across) - 1.75) };
}
const LANE = 1.5;
/** One step along the way. True when it has come to a stop at the end. */
export function drive({ track, kerb }: Way, runner: Runner, others: readonly Obstacle[], dt: number): boolean {
  const left = track.length - runner.distance;
  const pull = Math.max(0, Math.min(1, (30 - left) / 22));
  const at = placeRunner(track, { ...runner, side: LANE });
  const lane = roadDistance(at.x, at.z) > -0.8 ? 0 : LANE;
  if (left < 0.6) {
    runner.speed = 0;
    return true;
  }
  stepRunner(track, runner, 1, others, dt, { wide: 0.45, away: lane + (kerb - lane) * pull * pull * (3 - 2 * pull), pull: 3.2, stop: 5 });
  runner.distance = Math.min(track.length, runner.distance);
  return false;
}
/** Onto another way without a jump: from where it stands. */
function change(hire: Hire, way: Way) {
  const start = way.track.path.at(0);
  const left = forward(start.heading + Math.PI / 2);
  const { at } = hire;
  hire.way = way;
  hire.runner = createRunner(0, (at.x - start.x) * left.x + (at.z - start.z) * left.z);
  hire.turn = { from: { ...at }, left: 1 };
}

/** Another player asks for a ride, or has one: they go before the people of the town. */
export const withPlayer = () => {
  const { seeking, offer, ride } = useHail.getState();
  return seeking || offer !== null || ride !== null;
};
/** Why no driver can come right now, or null. */
export function whyNot(to: Stand | null): string | null {
  const me = whereabouts();
  if (useWorld.getState().mode !== "walking") return "Get off first, then a driver can pick you up.";
  if (elsewhere() || ojek.drive) return "Finish what you are doing first.";
  if (ojek.hire || withPlayer()) return "A driver is already on the way.";
  const from = standNear(me);
  if (!from || Math.hypot(from.x - me.x, from.z - me.z) > 45) return "No driver can get here. Walk to a street first.";
  if (to && Math.hypot(to.x - from.x, to.z - from.z) < 90) return "That is right around the corner.";
  if (to && pocket() < fareFor(rideLength(from, to))) return "Not enough play money.";
  return null;
}
/** Whether another player could be paid for it: the contract holds the fare in OJIR. */
const canPay = (from: Stand, to: Stand) => (usePurse.getState().purse?.coins ?? 0n) >= coins(fareOf([from.x, from.z], [to.x, to.z]));
/** The players who drive are asked first, then the drivers of the town. */
export function order(to: Stand): string | null {
  if (!paysFor("order a ride")) return null;
  const why = whyNot(to);
  if (why) return why;
  const from = standNear(whereabouts())!;
  if (!canPay(from, to)) return orderInTown(to);
  useOjek.setState({ hire: "searching", receipt: null });
  void hailPlayers([from.x, from.z], [to.x, to.z]).then((found) => {
    // Cancelled, or a mission began meanwhile.
    if (ojek.hire) return;
    show({ hire: null, sign: null });
    const problem = found === "nobody" ? orderInTown(to) : null;
    if (problem) say(NAME, problem);
  });
  return null;
}
function orderInTown(to: Stand): string | null {
  const why = whyNot(to);
  if (why) return why;
  const from = standNear(whereabouts())!;
  const start = startFor(from, Math.random);
  if (!start) return "No driver is free nearby. Try again in a moment.";
  const way = wayTo(start, from);
  const at = placeRunner(way.track, createRunner());
  ojek.hire = {
    phase: "searching", time: 0, driver: { name: DRIVERS[Math.floor(Math.random() * DRIVERS.length)]!, plate: plateOf(Math.random) },
    from, to, fare: fareFor(rideLength(from, to)), way, ride: null, runner: createRunner(), at, turn: null, me: createFigure(from),
    box: { ...at, halfWidth: 0.45, halfLength: 1.05 }, said: 0, off: false,
  };
  useOjek.setState({ hire: "searching", receipt: null });
  return null;
}
const stage = (hire: Hire, phase: HirePhase) => {
  Object.assign(hire, { phase, time: 0 });
  useOjek.setState({ hire: phase === "leaves" ? null : phase });
};
export function cancelRide() {
  const { hire } = ojek;
  if (useHail.getState().seeking) return callOff();
  if (!hire || !["searching", "coming", "here"].includes(hire.phase)) return;
  if (hire.phase === "searching") {
    ojek.hire = null;
    show({ hire: null });
  } else stage(hire, "leaves");
  pin(null);
  duty(false);
  show({ sign: null, act: null });
}
const take = (box: Obstacle) => {
  const i = live.placed.indexOf(box);
  if (i >= 0) live.placed.splice(i, 1);
};
export const canClimb = () => {
  const { hire } = ojek;
  return hire?.phase === "here" && useWorld.getState().mode === "walking" && !live.board && !useWorld.getState().sitting && Math.hypot(live.walker.x - hire.at.x, live.walker.z - hire.at.z) < 4;
};
/** `film` comes from the picture side: camera and body. */
export function climb(film: Parameters<typeof startFilm>[0]) {
  const { hire } = ojek;
  if (!hire || !canClimb() || !startFilm(film)) return;
  const { walker } = live;
  Object.assign(hire.me, createFigure({ x: walker.x, z: walker.z, heading: walker.facing }));
  duty(true);
  pin(null);
  stage(hire, "climbs");
  show({ act: null, sign: null });
}
function land(hire: Hire) {
  const { at, me } = hire;
  const spot = besideBike(at, SEAT, me.side);
  place(live.walker, { ...spot, heading: hire.to.heading });
  live.walker.facing = hire.to.heading;
  endFilm();
  duty(false);
  spend(Math.min(pocket(), hire.fare));
  stage(hire, "leaves");
  show({ sign: null });
  useOjek.setState({ receipt: { who: hire.driver.name, to: hire.to.name, fare: hire.fare, tip: 0, stars: 0, words: "Thank you for riding with Kera Ride!", paid: false } });
}
/** Straight to the end, behind the curtain. */
export function skipRide() {
  const { hire } = ojek;
  if (hire?.phase !== "rides" || !hire.ride || useWorld.getState().travelling) return;
  useWorld.setState({ travelling: true });
  setTimeout(() => {
    if (ojek.hire !== hire || hire.phase !== "rides") return arrive();
    Object.assign(hire.runner, { distance: hire.way.track.length, side: hire.way.kerb, speed: 0, drift: 0 });
    hire.turn = null;
    Object.assign(hire.at, placeRunner(hire.way.track, hire.runner));
    land(hire);
    const since = performance.now();
    const wait = setInterval(() => {
      const waited = performance.now() - since;
      if (waited < 700 || (!streets.here && waited < 9000)) return;
      clearInterval(wait);
      arrive();
    }, 100);
  }, 450);
}

function stepHire(hire: Hire, dt: number) {
  hire.time += dt;
  const { runner, box, me, at } = hire;
  const others = [...live.vehicles, ...live.solids];
  const roll = () => {
    const there = drive(hire.way, runner, others, dt);
    const spot = placeRunner(hire.way.track, runner);
    if (hire.turn) {
      // Turning round takes a moment, and is slow.
      hire.turn.left -= dt / 1.9;
      const t = Math.max(0, hire.turn.left);
      const s = t * t * (3 - 2 * t);
      runner.speed = Math.min(runner.speed, 1.2 + (1 - t) * 4);
      Object.assign(at, { x: spot.x, z: spot.z, heading: spot.heading + wrap(hire.turn.from.heading - spot.heading) * s });
      if (t <= 0) hire.turn = null;
    } else Object.assign(at, spot);
    Object.assign(box, { x: at.x, z: at.z, heading: at.heading });
    return there;
  };
  if (hire.phase === "searching") {
    if (hire.time < 2.4) return;
    stage(hire, "coming");
    live.placed.push(box);
    live.noises.push({ kind: "bell", ...whereabouts() });
    pin(hire.from, "Your pickup point");
    return;
  }
  // The way of the ride is worked out in a quiet moment.
  if (hire.phase === "coming" && !hire.ride && hire.time > 0.8) hire.ride = wayTo(hire.from, hire.to);
  if (hire.phase === "coming" || hire.phase === "here") {
    if (elsewhere()) return cancelRide();
    if (hire.phase === "coming") {
      if (roll() || hire.time > 90) {
        stage(hire, "here");
        live.noises.push({ kind: "horn", x: at.x, z: at.z });
      }
    } else if (hire.time > 80) {
      say(hire.driver.name, "Nobody here? I'm off, then.");
      return cancelRide();
    }
    const here = whereabouts();
    const far = Math.hypot(at.x - here.x, at.z - here.z);
    show({ act: canClimb() ? "Get on" : null });
    return sign(() => ({
      title: `${hire.driver.name}, ${hire.driver.plate}`, tone: hire.phase === "here" ? "good" : "", bar: null,
      big: hire.phase === "here" ? "Is here" : metres(far), small: hire.phase === "here" ? (canClimb() ? "Get on behind" : `Walk to the motorbike, ${Math.max(1, Math.round(far))} m`) : "On the way to you",
    }));
  }
  if (hire.phase === "climbs") {
    if (!getOnBike(me, at, SEAT, dt)) return void Object.assign(live.walker, { x: me.x, z: me.z });
    change(hire, (hire.ride ??= wayTo(hire.from, hire.to)));
    stage(hire, "rides");
    say(hire.driver.name, `${hire.to.name}? Hold on!`);
    return;
  }
  if (hire.phase === "rides") {
    const there = roll();
    Object.assign(live.walker, { x: at.x, z: at.z, vx: 0, vz: 0 });
    const along = runner.distance / hire.way.track.length;
    const text = [[0.3, "First time in Malang?"], [0.62, "Mind the bend here."]].find(([when]) => along >= (when as number) && hire.said < (when as number));
    if (text) say(hire.driver.name, text[1] as string);
    hire.said = along;
    if (there) {
      me.side = sideOf(at, hire.to);
      stage(hire, "down");
    }
    return sign(() => ({ title: `To ${hire.to.name}`, big: metres(hire.way.track.length - runner.distance), small: `${hire.driver.name}, ${hire.driver.plate}`, bar: along, tone: "" }));
  }
  if (hire.phase === "down") {
    if (getOffBike(me, at, SEAT, dt)) land(hire);
    return;
  }
  // Off to the next one, and gone once nobody sees.
  if (hire.time < 1.3) return;
  if (!hire.off) {
    hire.off = true;
    const to = startFor({ ...at, name: "" }, Math.random);
    if (to) change(hire, wayTo(at, to));
  }
  roll();
  const here = whereabouts();
  if (Math.hypot(here.x - at.x, here.z - at.z) > 75 || hire.time > 45) {
    take(box);
    ojek.hire = null;
  }
}

/** Once per picture. */
export function stepOjek(delta: number) {
  if (useWorld.getState().travelling || useWorld.getState().away) return;
  const dt = Math.min(delta, 0.05);
  const { hire } = ojek;
  if (hire && (inTown() || live.film)) stepHire(hire, dt);
  if (!inTown()) return;
  if (ojek.drive) stepDriving(ojek.drive, dt);
  else stepOffers(dt);
  stepLeaving(dt);
  stepPay();
}
