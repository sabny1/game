// The mission that is being played right now: a stuck door, a chase, a drift contest, a fragile load, the race.
// run.ts has the rules. Here they meet the player, the town and the signs on screen. Nothing of it is saved.
import { create } from "zustand";
import { followTown, hourNow, setClock } from "../game/clock.ts";
import { bodyOf, createCar } from "../game/car.ts";
import { bikeOut, carOut } from "../game/fleet.ts";
import type { Car as Driver } from "../game/drive.ts";
import { createRoute, keepOnRoad, type Point } from "../game/layout.ts";
import type { Obstacle } from "../game/ride.ts";
import { place } from "../game/walk.ts";
import { live, setPin, standUp, stopKeys, useWorld, whereabouts } from "../game/world.ts";
import { fromWorkshop, START, STREET, WORKSHOP_SPOTS, workshopHeading } from "./bengkel.ts";
import { lossesOf, perksOf } from "./engine.ts";
import { borrow, stepLoans } from "./loan.ts";
import { onStage } from "./films/stage.ts";
import { useFilms } from "./films/store.ts";
import { type DeliveryStopDef, type PartId, SPARE_PARTS, WORKSHOP_MEET_SPOT, WORKSHOP_NAME } from "./quests.ts";
import {
  CATCH, type Chase, chaseTrack, CLOSE_CALL, createChase, createDrift, createLoad, createPassing, createRace, createShutter, type Drift, DRIFT, forkAt, gapOf, gradeRace,
  type Load, nearestAlong, placeRunner, pullShutter, type Race, raceGates, raceOver, raceTrack, shortTrack, SHUTTER, type Shutter, slipOf, stepChase, stepDrift, stepLoad, stepRace, stepShutter,
} from "./run.ts";
import { useMissions } from "./store.ts";
import { askQuiet, endQuiet } from "./street.ts";

export type Activity =
  | { kind: "shutter"; shutter: Shutter; jerk: number }
  | { kind: "chase"; chase: Chase; box: Obstacle }
  | { kind: "drift"; drift: Drift }
  | { kind: "load"; load: Load; to: Point; going: boolean; passing: ReturnType<typeof createPassing>; stop: DeliveryStopDef | null }
  | { kind: "race"; race: Race; box: Obstacle; barrier: Obstacle | null; gate: number; onFoot: number; over: number };
type Kind = Activity["kind"];

export interface Sign {
  title: string;
  big: string;
  small: string;
  /** 0 to 1, or nothing to show. */
  bar: number | null;
  tone: "" | "good" | "bad";
}
export interface Card {
  won: boolean;
  title: string;
  lines: string[];
  again?: () => void;
}
interface Playing {
  kind: Kind | null;
  sign: Sign | null;
  /** What just happened, for a moment. Counted, so that the same words can come twice. */
  pop: { text: string; tone: Sign["tone"]; id: number } | null;
  card: Card | null;
}
export const usePlay = create<Playing>(() => ({ kind: null, sign: null, pop: null, card: null }));

/** Read in frame loops. */
export const play = {
  now: null as Activity | null,
  /** The courier after he was caught, rolling to a stop. */
  after: null as { chase: Chase; until: number } | null,
};
const seen = { car: 9, ride: 9, sign: 0, pops: 0 };

const pop = (text: string, tone: Sign["tone"] = "good") => usePlay.setState({ pop: { text, tone, id: ++seen.pops } });
const missions = () => useMissions.getState();
/** Races between players (src/online) raise these flags too, so only what was raised here is lowered here. */
const raised = { duty: false, clear: false };
function raise(flag: keyof typeof raised, on: boolean) {
  if (on || raised[flag]) live[flag] = on;
  raised[flag] = on;
}
/** Something other than a mission keeps the player busy. */
export const busyElsewhere = () => live.duty && !raised.duty;
const boxAt = (halfWidth: number, halfLength: number): Obstacle => ({ x: 0, z: 0, heading: 0, halfWidth, halfLength });
const put = (box: Obstacle) => void live.placed.push(box);
const take = (box: Obstacle | null) => {
  const i = box ? live.placed.indexOf(box) : -1;
  if (i >= 0) live.placed.splice(i, 1);
};

function begin(now: Activity) {
  stop();
  missions().closeDialog();
  missions().setPrompt(null);
  seen.car = live.car.sinceHit;
  seen.ride = live.ride.sinceHit;
  seen.sign = 0;
  play.now = now;
  usePlay.setState({ kind: now.kind, sign: signOf(now), card: null, pop: null });
}
/** Whatever was on is over, and the town is as it was. */
export function stop() {
  const { now } = play;
  if (now && "box" in now) take(now.box);
  if (now?.kind === "race") take(now.barrier);
  endQuiet("race");
  // No road works, football or parking on the track: Life.tsx sees to it.
  raise("clear", false);
  play.now = null;
  play.after = null;
  raise("duty", false);
  usePlay.setState({ kind: null, sign: null, card: null });
}
const finish = (card: Card | null) => {
  stop();
  usePlay.setState({ card });
};
export const closeCard = () => usePlay.setState({ card: null });
/** By hand, from the button on screen. */
export function giveUp() {
  if (play.now?.kind === "load" && play.now.stop) missions().abortDelivery();
  stop();
  setPin(null);
}

/** Moves the player's vehicle, whichever they are in. */
function carry(at: Point & { heading: number }) {
  const { x, z, heading } = at;
  if (useWorld.getState().mode === "driving") Object.assign(live.car, createCar({ x, z, heading, spec: live.car.spec }));
  else if (useWorld.getState().mode === "riding") Object.assign(live.ride, { x, z, heading, speed: 0, steer: 0 });
}
/** On the road by a place, looking the way that leads to the next. */
function laneAt(from: Point, to: Point) {
  const { x, z } = keepOnRoad(from, 2.2);
  const next = createRoute(to, 1)({ x, z }).find((p) => Math.hypot(p.x - x, p.z - z) > 5) ?? to;
  return { x, z, heading: Math.atan2(x - next.x, z - next.z) };
}

// ---- The stuck shutter ----

export function beginShutter() {
  live.board = null;
  standUp();
  begin({ kind: "shutter", shutter: createShutter(), jerk: 0 });
  // Seen before or skipped, it is open.
  useFilms.getState().play("door", { onComplete: () => {
    stop();
    useFilms.getState().play("scene-1-shutter", { onComplete: opened });
  } });
}
function opened() {
  missions().meet();
  const part = SPARE_PARTS[0]!;
  setPin({ x: part.spot.x, z: part.spot.z, name: `${part.npcName} (${part.name})` });
  missions().openDialog({ speaker: "Pak Darmo", npcPos: WORKSHOP_SPOTS.ownerBefore, lines: [
    "Mbak Sari, Budi and Tante Lilis still have my best parts. Any order you like. Race night won't wait!",
    ...(bikeOut() || carOut() ? [] : ["No wheels of your own? They will lend you some. And if you want to earn your own: ask me about work."]),
  ], index: 0 });
}
export function pull() {
  const { now } = play;
  if (now?.kind !== "shutter" || useFilms.getState().dark) return;
  const good = pullShutter(now.shutter) === "good";
  pop(good ? "Heave!" : "Too early or late. Listen to the beat.", good ? "good" : "bad");
  now.jerk = good ? 0.42 : 0.2;
  if (good) live.noises.push({ kind: "shovel", ...fromWorkshop(0.5, 0.5) });
}

// ---- The three parts ----

const partOf = (id: PartId) => SPARE_PARTS.find((part) => part.id === id)!;
function gotPart(id: PartId, speaker: string, well: boolean) {
  const part = partOf(id);
  const ms = missions();
  ms.takePart(id, well);
  const me = whereabouts();
  live.noises.push({ kind: "bell", x: me.x, z: me.z });
  const next = () => {
    const { main } = missions().state;
    const left = SPARE_PARTS.find((other) => !main.parts[other.id]);
    if (main.stage === "parts" && left) setPin({ x: left.spot.x, z: left.spot.z, name: `${left.npcName} (${left.name})` });
    else setPin({ x: WORKSHOP_MEET_SPOT.x, z: WORKSHOP_MEET_SPOT.z, name: WORKSHOP_NAME });
    missions().showToast(main.stage === "parts" ? `${part.name}: in the bag!` : "All three parts are here. Back to Pak Darmo!");
  };
  ms.openDialog({ speaker, lines: well ? [part.done, part.well] : [part.done], index: 0, onDone: next });
}

/** Caught within this many seconds, that many points, that much of it whole: then there is a favour. */
export const WELL = { chase: 75, drift: 4500, load: 0.7 };

export function beginChase(from: Point = partOf("manifold").spot) {
  begin({ kind: "chase", chase: createChase(from), box: boxAt(0.45, 1.05) });
  const { now } = play;
  if (now?.kind === "chase") {
    Object.assign(now.box, placeRunner(chaseTrack(), now.chase.runner));
    put(now.box);
    // Road works would hide him where he waits.
    raise("clear", true);
    setPin({ x: now.box.x, z: now.box.z, name: "The courier" });
  }
}
export const beginDrift = () => begin({ kind: "drift", drift: createDrift() });
/** In front of the doors, where one can pull in. */
const YARD = { ...fromWorkshop(-1, 6.2 + STREET * 0.45), road: WORKSHOP_MEET_SPOT.road };
export function beginLoom(again = false) {
  const { spot } = partOf("harness");
  if (again) carry(laneAt(spot, YARD));
  setPin({ x: YARD.x, z: YARD.z, name: WORKSHOP_NAME });
  begin({ kind: "load", load: createLoad(spot, YARD), to: YARD, going: false, passing: createPassing(), stop: null });
}
export function beginExpress(from: Point, stopAt: DeliveryStopDef) {
  setPin({ x: stopAt.spot.x, z: stopAt.spot.z, name: stopAt.label });
  begin({ kind: "load", load: createLoad(from, stopAt.spot), to: stopAt.spot, going: false, passing: createPassing(), stop: stopAt });
}

// ---- The race ----

const GRID = { x: 2.1, z: 14.7 + STREET, heading: -Math.PI / 2 };
/** Everybody whose way crosses the track, now or soon. */
function onTrack(car: Driver) {
  const track = raceTrack();
  const near = ({ x, z }: Point) => {
    for (let d = 0; d < track.length; d += 14) {
      const p = track.path.spot(d);
      if (Math.abs(p.x - x) < 12 && Math.abs(p.z - z) < 12) return true;
    }
    return false;
  };
  if (near(car.body)) return true;
  for (let d = 15; d < 75; d += 15) if (near(car.route.path.spot(car.distance + d))) return true;
  return false;
}
/** Races are at night. */
let night = false;
export function nightfall() {
  const hour = hourNow();
  if (hour > 4.5 && hour < 19.4) {
    setClock(20.5);
    night = true;
  }
}
let raceOwn = true;
/** Which car it will be: their own, or the coupe of the workshop. Stays so for another try. */
export const chooseCar = (own: boolean) => void (raceOwn = own);
export function beginRace() {
  const { state } = missions();
  const perks = perksOf(state);
  const race = createRace({ headStart: perks.headStart, shortcut: perks.shortcut, losses: lossesOf(state) });
  const box = boxAt(1, 2.3);
  Object.assign(box, placeRunner(raceTrack(), race.rival));
  let barrier: Obstacle | null = null;
  if (!perks.shortcut) {
    const at = shortTrack().path.at(forkAt() + 16);
    barrier = { x: at.x, z: at.z, heading: at.heading, halfWidth: 5, halfLength: 0.3 };
  }
  begin({ kind: "race", race, box, barrier, gate: 0, onFoot: 0, over: 0 });
  put(box);
  if (barrier) put(barrier);
  askQuiet("race", onTrack);
  raise("clear", true);
  nightfall();
  live.board = null;
  standUp();
  stopKeys();
  const at = { ...fromWorkshop(GRID.x, GRID.z), heading: workshopHeading(GRID.heading) };
  // Without a car, or with one that is no match for Galang, one drives Raka's.
  if (!raceOwn || !carOut()) borrow("coupe", "Raka", at, true);
  Object.assign(live.car, createCar({ ...at, spec: live.car.spec }));
  useWorld.setState({ mode: "driving", canPark: false, canMount: false, canDrive: false });
  const gate = raceGates()[0]!;
  setPin({ ...gate.at, name: gate.name });
}
/** Back on the track where one left it. */
export function backOnTrack() {
  const { now } = play;
  if (now?.kind !== "race" || now.race.clock < 0) return;
  const { me, onShort } = now.race;
  const track = onShort ? shortTrack() : raceTrack();
  carry(track.path.at(onShort ? me - (raceTrack().length - track.length) : me));
  now.race.lostFor = 0;
}
/** Out of the car, in front of the workshop. The car waits at the kerb. */
function stepOut() {
  live.board = null;
  standUp();
  stopKeys();
  Object.assign(live.car, createCar({ ...fromWorkshop(-14, 7.4 + STREET), heading: workshopHeading(GRID.heading), spec: live.car.spec }));
  place(live.walker, { ...fromWorkshop(-0.45, 4.4), heading: workshopHeading(-0.2) });
  useWorld.setState({ mode: "walking", canPark: false, canMount: false, canDrive: false });
}
function endRace(race: Race, won: boolean) {
  const seconds = race.myTime ?? race.clock;
  const ms = missions();
  if (!won) {
    ms.raceLost();
    return finish({
      won: false,
      title: "Galang was home first",
      lines: [`He finished in ${(race.rivalTime ?? race.clock).toFixed(1)} s, you had ${Math.round(race.left)} m to go.`, "Raka watched him closely. Next time he won't get away as easily."],
      again: beginRace,
    });
  }
  const first = ms.state.main.stage === "test-drive";
  const grade = gradeRace(seconds, race.hits);
  ms.raceWon(seconds, grade);
  stop();
  stepOut();
  setPin(first ? { ...WORKSHOP_SPOTS.ownerBefore, name: WORKSHOP_NAME } : null);
  const card: Card = {
    won: true,
    title: "Home first!",
    lines: [`${seconds.toFixed(1)} s, grade ${grade}${race.hits ? `, ${race.hits} knock${race.hits > 1 ? "s" : ""}` : ", not a scratch"}.`, first ? "Now talk to Pak Darmo: the workshop needs a direction." : "Galang wants another go, whenever you like."],
    again: first ? undefined : beginRace,
  };
  useFilms.getState().play("scene-3-finish", { onComplete: () => usePlay.setState({ card }) });
}

// ---- Every picture ----

const place_ = (n: number) => (n === 1 ? "1st" : "2nd");
const metres = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`);
const wheelsOf = () => {
  const { mode } = useWorld.getState();
  return mode === "driving" ? "car" : mode === "riding" ? "ride" : null;
};
function signOf(now: Activity): Sign {
  const wheels = wheelsOf();
  switch (now.kind) {
    case "shutter":
      return { title: "The stuck shutter", big: `${Math.floor(now.shutter.pulls)}/${SHUTTER.needed}`, small: "Pull when the ring closes", bar: null, tone: "" };
    case "chase": {
      const { chase } = now;
      if (!chase.going) return { title: "Catch the courier", big: metres(chase.gap), small: wheels ? "He waits ahead, under the yellow arrow" : "Get your car or motorbike", bar: 0, tone: "" };
      const near = chase.gap < CATCH.near;
      return { title: "Catch the courier", big: metres(chase.gap), small: chase.spurt > 0 ? "He sprints! Hang on" : near ? "Stay on him!" : chase.gap > CATCH.far * 0.65 ? "You are losing him!" : "Get closer", bar: chase.caught, tone: near ? "good" : chase.gap > CATCH.far * 0.65 ? "bad" : "" };
    }
    case "drift": {
      const { drift } = now;
      const total = Math.round(drift.score + drift.chain);
      return {
        title: `Drift for Budi: ${DRIFT.goal} points`,
        big: String(total),
        small: wheels !== "car" ? "Get into your car" : !drift.going ? "Any street will do. The clock starts when you move" : `${Math.ceil(drift.left)} s${drift.chain > 0 ? `, slide x${drift.times}` : ""}`,
        bar: Math.min(1, total / DRIFT.goal),
        tone: drift.chain > 0 ? "good" : drift.going && drift.left < 12 ? "bad" : "",
      };
    }
    case "load": {
      const { load, stop: customer } = now;
      const me = whereabouts();
      const far = metres(Math.hypot(me.x - now.to.x, me.z - now.to.z));
      return {
        title: customer ? customer.item : "The wiring loom",
        big: `${Math.ceil(load.left)} s`,
        small: !now.going ? (wheels ? "The clock starts when you move" : "Get your car or motorbike") : customer ? `${far} to go, ${load.near} close calls` : `${far} to go, loom ${Math.round(load.state * 100)}%`,
        bar: customer ? load.left / Math.max(load.whole, load.left) : load.state,
        tone: load.left < 12 || load.state < 0.4 ? "bad" : "",
      };
    }
    case "race": {
      const { race } = now;
      if (race.clock < 0) return { title: "Malam Roda Teduh", big: String(Math.min(3, Math.ceil(-race.clock))), small: "Get ready", bar: 0, tone: "" };
      const ahead = race.me >= race.rival.distance;
      const gap = Math.abs(gapOf(race));
      return {
        title: "Malam Roda Teduh",
        big: race.clock < 0.9 ? "GO!" : place_(ahead ? 1 : 2),
        small: race.away > 16 ? "Back to the track!" : `${ahead ? "+" : "-"}${gap.toFixed(1)} s, ${metres(race.left)} to go`,
        bar: 1 - race.left / raceTrack().length,
        tone: ahead ? "good" : "bad",
      };
    }
  }
}

/** It gives a bit with every good pull, and a little less than that stays. */
function stepDoor(now: Extract<Activity, { kind: "shutter" }>, dt: number) {
  const films = useFilms.getState();
  if (films.active?.id !== "door") return films.active ? undefined : stop();
  if (films.dark) return;
  const { shutter } = now;
  stepShutter(shutter, dt);
  now.jerk = Math.max(0, now.jerk - dt);
  const stays = 0.15 + shutter.high * 0.05;
  if (onStage.now) onStage.now.doorGoal[1] = stays + (now.jerk > 0 ? 0.075 : 0);
  if (shutter.done && now.jerk <= 0) return films.finish();
  sayNow(now);
}
/** The signs change ten times a second, and only if there is something new. */
function sayNow(now: Activity) {
  if (play.now !== now || performance.now() - seen.sign <= 90) return;
  seen.sign = performance.now();
  const [sign, old] = [signOf(now), usePlay.getState().sign];
  if (!old || (Object.keys(sign) as (keyof Sign)[]).some((key) => (key === "bar" ? Math.abs((sign.bar ?? 0) - (old.bar ?? 0)) > 0.004 : sign[key] !== old[key]))) usePlay.setState({ sign });
}

/** One step of whatever is on. */
export function stepPlay(delta: number) {
  const { now, after } = play;
  const world = useWorld.getState();
  if (after) {
    const { runner } = after.chase;
    runner.speed = Math.max(0, runner.speed - 7 * delta);
    runner.distance += runner.speed * delta;
    if (performance.now() > after.until) play.after = null;
  }
  const { delivery, main } = missions().state;
  raise("duty", Boolean((now && now.kind !== "shutter") || delivery.run?.active || (main.stage === "coffee" && (main.neighborStep === "fetch" || main.neighborStep === "return"))));
  // The race is over, and so is the scene after it: the hour is again what it is for everybody.
  if (night && !now && !world.filming && !usePlay.getState().card && main.stage !== "choose") {
    night = false;
    followTown();
  }
  const back = stepLoans(live.duty);
  if (back) missions().showToast(`${back.from} took the ${back.kind === "bike" ? "motorbike" : "car"} back. Thank you!`);
  if (now?.kind === "shutter") return stepDoor(now, Math.min(delta, 0.05));
  // Everything but the door comes after it, so the missions were begun anew in the middle of this one.
  if (now && main.stage === "meet") {
    stop();
    return setPin(null);
  }
  if (!now || world.mapOpen || world.travelling || world.filming || world.away) return;
  if (world.mode !== "walking" && world.mode !== "riding" && world.mode !== "driving") {
    // At a till or in a fitting room: a load waits in the bag, everything else is over.
    if (now.kind !== "load") stop();
    return;
  }
  const dt = Math.min(delta, 0.05);
  const wheels = wheelsOf();
  const [carHit, rideHit] = [live.car.sinceHit < seen.car && live.car.hit > 0.14, live.ride.sinceHit < seen.ride && live.ride.hit > 0.14];
  seen.car = live.car.sinceHit;
  seen.ride = live.ride.sinceHit;
  const hit = wheels === "car" && carHit ? live.car.hit : wheels === "ride" && rideHit ? live.ride.hit : 0;
  const me = whereabouts();
  const speed = wheels === "car" ? live.car.speed : wheels === "ride" ? live.ride.speed : 0;

  if (now.kind === "chase") {
    const { chase, box } = now;
    const spurt = chase.spurt;
    const others = [...live.vehicles, ...live.solids.filter((o) => o !== box)];
    stepChase(chase, { x: me.x, z: me.z, speed }, wheels !== null, others, dt);
    const at = placeRunner(chaseTrack(), chase.runner);
    Object.assign(box, at);
    if (chase.spurt > spurt) {
      pop("He sprints!", "bad");
      live.noises.push({ kind: "horn", x: at.x, z: at.z });
    }
    const { pin } = world;
    // The pin rides along with him, but not in every picture: the green line is a new way through
    // town each time. Close to him it counts as reached and is taken away, so it is put back.
    if (pin?.name === "The courier" ? Math.hypot(pin.x - at.x, pin.z - at.z) > 8 : !pin) setPin({ x: at.x, z: at.z, name: "The courier" });
    if (chase.phase === "caught") {
      const well = chase.time <= WELL.chase;
      stop();
      play.after = { chase, until: performance.now() + 25_000 };
      return gotPart("manifold", "Courier", well);
    }
    if (chase.phase === "lost") {
      return finish({ won: false, title: "He got away", lines: ["He turned a corner and was gone. He always does the same round, though."], again: () => {
        const track = chaseTrack();
        const near = track.path.spot(nearestAlong(track, whereabouts()));
        const here = whereabouts();
        // Far from his round one starts at Mbak Sari's again.
        const { spot } = partOf("manifold");
        if (Math.hypot(near.x - here.x, near.z - here.z) > 60) carry(track.path.at(nearestAlong(track, spot)));
        beginChase(whereabouts());
      } });
    }
  } else if (now.kind === "drift") {
    if (wheels === "car") {
      const { drift } = now;
      const chain = Math.round(drift.chain);
      const times = drift.times;
      const event = stepDrift(drift, live.car, hit, dt);
      if (event === "banked" && chain > 150) pop(`+${chain}`);
      else if (event === "broken") pop("Crash! Slide lost", "bad");
      else if (drift.times > times && slipOf(live.car) > DRIFT.slip) pop(`x${drift.times}`);
      if (drift.phase === "won") {
        const well = drift.score >= WELL.drift;
        stop();
        return gotPart("coilovers", "Budi", well);
      }
      if (drift.phase === "lost")
        return finish({ won: false, title: "Time's up", lines: [`${Math.round(drift.score)} of ${DRIFT.goal} points, best slide ${drift.best}.`, "Turn in, pull the handbrake, then steer into the slide and stay on the gas."], again: beginDrift });
    }
  } else if (now.kind === "load") {
    const { load, stop: customer } = now;
    if (!now.going) now.going = wheels !== null && Math.abs(speed) > 1.5;
    else {
      const passed = wheels !== null && now.passing({ ...me, speed }, wheels === "car" ? 0.99 : 0.4, live.vehicles, hit > 0);
      stepLoad(load, { hit, slide: wheels === "car" ? live.car.slide : 0, passed }, dt, customer ? 1e6 : 1);
      if (passed) pop(`Close call! +${CLOSE_CALL} s`);
      else if (hit) pop(customer ? "Bump! No clean ride" : "Careful! The loom!", "bad");
      if (customer) {
        // Late is late, but coffee still gets there: World.tsx sees to that.
        if (load.phase === "lost") {
          stop();
          return missions().showToast(`Out of time, but ${customer.recipient} still wants it.`);
        }
      } else if (load.phase === "run" && Math.hypot(me.x - now.to.x, me.z - now.to.z) < 15) {
        const well = load.state >= WELL.load;
        stop();
        return gotPart("harness", "Pak Darmo", well);
      } else if (load.phase === "lost")
        return finish({ won: false, title: load.why === "time" ? "Too late" : "The loom broke", lines: [load.why === "time" ? "The glue set before you got there. Passing traffic closely wins you seconds." : "Brake before the bends and keep your distance from the kerb.", "Tante Lilis has already soldered another."], again: () => beginLoom(true) });
    }
  } else {
    const { race, box } = now;
    if (race.clock < 0) {
      // Nobody rolls before the lights.
      const at = fromWorkshop(GRID.x, GRID.z);
      Object.assign(live.car, at, { heading: workshopHeading(GRID.heading), speed: 0, slide: 0, spin: 0 });
      const before = Math.ceil(-race.clock);
      stepRace(race, live.car, [], dt);
      if (Math.ceil(-race.clock) < before) live.noises.push({ kind: race.clock >= 0 ? "whistle" : "bell", ...START });
    } else {
      stepRace(race, live.car, [...live.vehicles, ...live.solids.filter((o) => o !== box), bodyOf(live.car)], dt);
      if (hit) race.hits++;
      if (race.lostFor > 4) backOnTrack();
      now.onFoot = wheels === "car" ? 0 : now.onFoot + dt;
      const gate = raceGates().findLastIndex(({ from }) => race.me >= from);
      if (gate > now.gate) {
        now.gate = gate;
        const { at, name } = raceGates()[gate]!;
        setPin({ ...at, name });
        live.noises.push({ kind: "bell", x: me.x, z: me.z });
      }
      const result = now.onFoot > 2.5 ? "lost" : raceOver(race);
      if (result && (now.over += dt) > (result === "won" ? 1.3 : 0.6)) return endRace(race, result === "won");
    }
    Object.assign(box, placeRunner(raceTrack(), race.rival));
  }
  sayNow(now);
}
