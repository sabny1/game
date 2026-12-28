// A ride from player to player. online/hail.ts knows how far it is, and the contract holds the fare;
// here it meets the town: where to go, getting on behind the other one, and sitting there.
import { useAccount } from "../account/account.ts";
import { endFilm, type Film, startFilm } from "../game/film.ts";
import { byPart } from "../game/fleet.ts";
import type { Point } from "../game/layout.ts";
import { isBike } from "../game/vehicles.ts";
import { groundAt, place } from "../game/walk.ts";
import { live, useWorld, whereabouts } from "../game/world.ts";
import { answerOffer, callOff, type SharedRide, sitDown, takePassengers, useHail } from "../online/hail.ts";
import { ON_BIKE, ON_FOOT, PILLION } from "../online/protocol.ts";
import { usePurse } from "../online/purse.ts";
import { others, useOnline } from "../online/town.ts";
import type { Now } from "../online/track.ts";
import { behind } from "./behind.ts";
import { describe, PLACES, standNear } from "./places.ts";
import { besideBike, byRoad, createFigure, dropOffer, duty, elsewhere, type Figure, getOffBike, getOnBike, metres, ojek, pin, repin, saddleOf, SEAT, show, sideOf, sign, useOjek, wrap } from "./play.ts";
import type { Saddle } from "./pose.ts";
import type { Stand } from "./rules.ts";

type Bike = Point & { heading: number };
/** The player on the back seat of somebody else. */
export interface Behind {
  figure: Figure;
  bike: Bike;
  saddle: Saddle;
  speed: number;
  lean: number;
  floor: number;
  /** Seconds since they began to get on, since the server heard that they sit, and without a driver. */
  time: number;
  asked: number;
  alone: number;
}
/** Another player on a back seat: this player's own, or that of a third one. */
export interface Rear {
  figure: Figure;
  /** Number of the driver, or null for this player. */
  host: number | null;
  /** Whether the driver is there to sit behind. */
  seen: boolean;
}
export const shared = {
  me: null as Behind | null,
  rears: new Map<number, Rear>(),
  /** Whoever is waited for, and where to stop. */
  mark: null as Point | null,
  stop: null as Stand | null,
};
/** Metres: from here the passenger walks to the motorbike, and from here they are asked to stop. */
const COMES_ON = 10;
const NEAR_GOAL = 32;
/** Metres per second. */
const STANDS = 0.6;

export const saddleBehind = (bike: number): Saddle => {
  const id = byPart(bike)?.id;
  return id && isBike(id) ? saddleOf(id) : SEAT;
};
const nowOf = (id: number): Now | undefined => others.tracks.get(id)?.now;
const nameFor = (at: Stand) => PLACES().find((one) => Math.hypot(one.x - at.x, one.z - at.z) < 25)?.name ?? describe(at);
const standAt = ([x, z]: readonly [number, number]): Stand => {
  const at = standNear({ x, z }) ?? { x, z, heading: 0, name: "" };
  return { ...at, x, z, name: nameFor({ ...at, x, z }) };
};
export const placeAt = (at: readonly [number, number]) => standAt(at).name;

/** Players are only sent to whoever could really take them, and be paid. */
export const canDrive = () => {
  const { card, online } = useOjek.getState();
  return online && card !== null && useAccount.getState().kind !== "guest" && usePurse.getState().purse !== null && useWorld.getState().mode === "riding" && live.ride.spec.id !== "bobber" && (!ojek.drive || ojek.drive.phase === "offer") && !ojek.hire && !elsewhere();
};

// ---- Getting on, sitting, getting off ----

export const canBoard = () => {
  const { ride } = useHail.getState();
  if (ride?.role !== "rider" || ride.step !== "comes" || shared.me || useWorld.getState().mode !== "walking" || live.board || live.film || useWorld.getState().sitting) return false;
  const now = nowOf(ride.other);
  return now?.how === ON_BIKE && Math.abs(now.speed) < STANDS && Math.hypot(now.x - live.walker.x, now.z - live.walker.z) < COMES_ON;
};
export function board(film: Film) {
  const { ride } = useHail.getState();
  if (!ride || !canBoard() || !startFilm(film)) return;
  const { walker } = live;
  const { x, z, heading } = nowOf(ride.other)!;
  shared.me = {
    figure: createFigure({ x: walker.x, z: walker.z, heading: walker.facing }), bike: { x, z, heading }, saddle: saddleBehind(useOnline.getState().people[ride.other]?.look.bike ?? 0),
    speed: 0, lean: 0, floor: groundAt({ x, z }), time: 0, asked: 9, alone: 0,
  };
  show({ act: null, behind: true });
}
/** Where the driver is in this very picture. Once the ride is over the motorbike stays where it stopped, for them. */
export function follow(me: Behind, dt: number) {
  const { ride } = useHail.getState();
  const now = ride && nowOf(ride.other);
  if (!now || now.how !== ON_BIKE) return void (me.speed = 0);
  const turned = dt > 0 ? wrap(now.heading - me.bike.heading) / dt : 0;
  const ease = 1 - Math.exp(-dt * 7);
  // The same lean and the same bumps as online/Others.tsx gives the motorbike.
  me.lean += (Math.max(-0.55, Math.min(0.55, (turned * now.speed) / 11)) - me.lean) * ease;
  const floor = groundAt(now);
  me.floor = Math.abs(floor - me.floor) < 0.5 ? me.floor + (floor - me.floor) * ease : floor;
  Object.assign(me.bike, { x: now.x, z: now.z, heading: now.heading });
  me.speed = Math.abs(now.speed);
}
function stand(at: Bike) {
  place(live.walker, at);
  live.walker.facing = at.heading;
  shared.me = null;
  behind.on = false;
  endFilm();
  show({ behind: false });
}
function stepBehind(me: Behind, ride: SharedRide | null, dt: number) {
  const { figure, bike, saddle } = me;
  me.time += dt;
  const away = Math.hypot(bike.x - figure.x, bike.z - figure.z);
  if (figure.stage === "waits" || figure.stage === "walks") {
    // Gone again before a foot was on it.
    if (!ride || me.speed > 1.5 || away > COMES_ON + 4 || me.time > 14) return stand(figure);
    getOnBike(figure, bike, saddle, dt);
    Object.assign(live.walker, { x: figure.x, z: figure.z, facing: figure.heading, vx: 0, vz: 0 });
    return;
  }
  Object.assign(live.walker, { x: bike.x, z: bike.z, facing: bike.heading, vx: 0, vz: 0 });
  if (!ride) {
    if (figure.stage !== "down" && me.speed > 1.5) return stand(standNear(bike) ?? { ...besideBike(bike, saddle, figure.side), heading: bike.heading });
    // To the pavement, not into the traffic.
    if (figure.stage === "sits" && shared.stop) figure.side = sideOf(bike, shared.stop);
    // Called off with one foot in the air.
    if (figure.stage === "climbs") figure.stage = "down";
    if (getOffBike(figure, bike, saddle, dt)) stand({ ...besideBike(bike, saddle, figure.side), heading: figure.heading });
    return;
  }
  behind.on = true;
  if (figure.stage === "climbs") getOnBike(figure, bike, saddle, dt);
  me.asked += dt;
  if (ride.step === "comes") {
    if (me.time > 24) return stand({ ...besideBike(bike, saddle, figure.side), heading: bike.heading });
    if (me.asked > 1) {
      me.asked = 0;
      sitDown();
    }
  }
  // Without a driver there is nothing to sit on.
  const now = nowOf(ride.other);
  me.alone = now?.how === ON_BIKE ? 0 : me.alone + dt;
  if (me.alone > 3) {
    me.alone = -60;
    callOff();
  }
}

// ---- Others on a back seat ----

const feet = new Map<number, Point & { t: number }>();
function stepRears(ride: SharedRide | null, dt: number) {
  const { rears } = shared;
  const t = performance.now();
  const mine = ride?.role === "driver" ? ride.other : null;
  for (const [id, { now }] of others.tracks) {
    if (now.how === ON_FOOT) feet.set(id, { x: now.x, z: now.z, t });
    if (now.how !== PILLION) {
      rears.delete(id);
      continue;
    }
    let rear = rears.get(id);
    if (!rear || !rear.seen) {
      const host = id === mine ? null : nearestBike(now);
      if (host === undefined) continue;
      if (!rear) {
        const last = feet.get(id);
        const fresh = last !== undefined && t - last.t < 1500;
        const bike = host === null ? live.ride : nowOf(host)!;
        rear = { host, seen: true, figure: { ...createFigure({ x: now.x, z: now.z, heading: 0 }), stage: fresh ? "climbs" : "sits", u: fresh ? 0 : 1, side: fresh ? sideOf(bike, last) : -1 } };
        rears.set(id, rear);
      } else rear.host = host;
    }
    const { figure, host } = rear;
    const bike = host === null ? live.ride : nowOf(host);
    rear.seen = host === null || (bike !== undefined && (bike as Now).how === ON_BIKE && Math.hypot(bike.x - now.x, bike.z - now.z) < 30);
    if (!rear.seen) continue;
    // Nobody drives off while somebody has a foot in the air.
    if (host === null && figure.stage !== "sits" && figure.stage !== "leaves") live.ride.speed = 0;
    if (host === null && !ride) {
      if (figure.stage === "sits" && shared.stop) figure.side = sideOf(live.ride, shared.stop);
      if (figure.stage === "climbs") figure.stage = "down";
      getOffBike(figure, live.ride, saddleOf(live.ride.spec.id), dt);
    } else if (figure.stage === "climbs") getOnBike(figure, bike!, SEAT, dt);
  }
  for (const id of rears.keys()) if (!others.tracks.has(id)) rears.delete(id);
  for (const id of feet.keys()) if (!others.tracks.has(id)) feet.delete(id);
}
/** What a passenger says is a moment behind their driver. */
function nearestBike(at: Point): number | undefined {
  let [best, far] = [undefined as number | undefined, 14];
  for (const [id, { now }] of others.tracks) {
    const d = Math.hypot(now.x - at.x, now.z - at.z);
    if (now.how === ON_BIKE && d < far) [best, far] = [id, d];
  }
  return best;
}

// ---- The ride ----

const was = { ride: null as SharedRide | null, offer: 0, to: null as Stand | null, from: null as Stand | null };
const seconds = (until: number) => Math.max(0, Math.ceil((until - performance.now()) / 1000));

function begin(ride: SharedRide) {
  was.from = standAt(ride.from);
  was.to = standAt(ride.to);
  if (ojek.drive) dropOffer();
  duty(true);
  live.noises.push({ kind: "bell", ...whereabouts() });
  show({ hire: null, receipt: null, bill: null, sign: null });
}
function changed(ride: SharedRide | null, old: SharedRide | null) {
  if (ride && (!old || old.deal !== ride.deal)) begin(ride);
  if (ride && (ride.step !== old?.step || ride.pays !== old.pays)) {
    show({ sign: null, act: null });
    if (ride.step === "comes") pin(was.from, ride.role === "driver" ? ride.name : "Your pickup point");
    if (ride.step === "aboard") {
      if (ride.role === "driver") pin(was.to, was.to!.name);
      else pin(null);
    }
  }
  if (ride || !old) return;
  pin(null);
  shared.mark = null;
  duty(false);
  show({ sign: null, act: null });
  const { ended } = useHail.getState();
  if (ended?.how !== "done") return;
  live.noises.push({ kind: "bell", ...whereabouts() });
  show({ bill: { role: ended.role, name: old.name, to: was.to!.name, fare: ended.fare } });
}
function stepDriver(ride: SharedRide) {
  const me = live.ride;
  const riding = useWorld.getState().mode === "riding";
  const still = Math.abs(me.speed) < STANDS;
  if (ride.step === "pays") return ride.pays === "rider" && sign(() => ({ title: `A ride for ${ride.name}`, big: `${ride.fare} OJIR`, small: `They put the fare aside, ${seconds(ride.until)} s`, bar: null, tone: "" }));
  if (ride.step === "comes") {
    const at = nowOf(ride.other) ?? was.from!;
    const far = Math.hypot(at.x - me.x, at.z - me.z);
    const climbs = shared.rears.get(ride.other)?.figure.stage === "climbs";
    shared.mark = climbs ? null : { x: at.x, z: at.z };
    shared.stop = was.from;
    repin(was.from!, ride.name, far);
    return sign(() => ({
      title: `Pick up ${ride.name}`, big: far < COMES_ON ? "Here" : metres(byRoad(me, was.from!, far)), tone: seconds(ride.until) < 40 ? "bad" : "", bar: null,
      small: !riding ? "Get back on your motorbike" : climbs ? "Hold still" : far < COMES_ON ? (still ? "They can get on" : "Stop beside them") : `Waits ${Math.ceil(seconds(ride.until) / 60)} min`,
    }));
  }
  const [to, far] = [was.to!, Math.hypot(was.to!.x - me.x, was.to!.z - me.z)];
  shared.mark = null;
  shared.stop = to;
  repin(to, to.name, far);
  sign(() => ({ title: `${ride.name} to ${to.name}`, big: far < NEAR_GOAL ? "Stop here" : metres(byRoad(me, to, far)), small: riding ? (shared.rears.get(ride.other)?.figure.stage === "climbs" ? "Hold still" : `${ride.fare} OJIR when you arrive`) : "Get back on your motorbike", tone: far < NEAR_GOAL ? "good" : "", bar: null }));
}
function stepRider(ride: SharedRide) {
  if (ride.step === "pays") return ride.pays === "driver" && sign(() => ({ title: `${ride.name} is your driver`, big: "Paid", small: `Waiting for their yes, ${seconds(ride.until)} s`, bar: null, tone: "" }));
  const now = nowOf(ride.other);
  shared.stop = was.to;
  shared.mark = ride.step === "comes" && !shared.me && now ? { x: now.x, z: now.z } : null;
  if (ride.step === "comes") {
    const here = whereabouts();
    const far = now ? Math.hypot(now.x - here.x, now.z - here.z) : Infinity;
    show({ act: canBoard() ? "Get on" : null });
    return sign(() => ({ title: `${ride.name} picks you up`, big: shared.me || far < COMES_ON ? "Is here" : now ? metres(far) : "On the way", small: shared.me ? "Getting on" : far < COMES_ON ? (canBoard() ? "Get on behind" : "Wait until they stand") : "Stay near the street", tone: far < COMES_ON ? "good" : "", bar: null }));
  }
  const at = shared.me?.bike ?? here(now);
  const to = was.to!;
  const far = Math.hypot(to.x - at.x, to.z - at.z);
  sign(() => ({ title: `To ${to.name}`, big: far < NEAR_GOAL ? "Almost there" : metres(byRoad(at, to, far)), small: `${ride.name} drives, ${ride.fare} OJIR`, bar: null, tone: "" }));
}
const here = (now: Now | undefined): Point => now ?? whereabouts();

/** Whether this player has to say yes or no right now. */
export const isAsked = () => {
  const { offer, ride } = useHail.getState();
  return offer !== null || (ride?.step === "pays" && ride.pays === ride.role);
};

/** Once per picture, after the rides with the people of the town. */
export function stepShared(delta: number) {
  const { travelling, away } = useWorld.getState();
  const { ride, offer, seeking } = useHail.getState();
  const dt = Math.min(delta, 0.05);
  if (ride !== was.ride) {
    changed(ride, was.ride);
    was.ride = ride;
  }
  if (!ride) {
    const free = canDrive();
    if (!travelling && !away) takePassengers(free);
    if (offer && !free) answerOffer(false);
    else if (offer) {
      if (ojek.drive) dropOffer();
      if (was.offer !== offer.until) live.noises.push({ kind: "bell", ...whereabouts() });
      show({ left: seconds(offer.until) });
    }
    was.offer = offer?.until ?? 0;
    if (seeking) sign(() => ({ title: "Looking for a driver", big: "Asking players", small: "After them, the drivers of the town", bar: null, tone: "" }));
  }
  show({ asks: isAsked() });
  if (away) return;
  if (ride?.role === "driver") stepDriver(ride);
  else if (ride) stepRider(ride);
  // A mission or a race began: whoever sits already stays seated.
  if (ride && ride.step !== "aboard" && elsewhere()) callOff();
  if (shared.me) stepBehind(shared.me, ride, dt);
  stepRears(ride, dt);
  if (!ride && !shared.me && ![...shared.rears.values()].some(({ host }) => host === null)) shared.stop = null;
}
