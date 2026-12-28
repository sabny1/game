// A street race between two players, along the streets of the race in the missions. The server
// starts it and says who won; this part puts the player on the line, leads the way and shows
// how it stands. By day both drive the same coupe; on race nights each drives what is theirs. No collision with the other car: each has their own town around them.
import { create } from "zustand";
import { createCar } from "../game/car.ts";
import type { Car as Driver } from "../game/drive.ts";
import { forward, type Point } from "../game/layout.ts";
import { standAt } from "../game/boarding.ts";
import type { Spot } from "../game/left.ts";
import { carSpec } from "../game/car-parts.ts";
import { useFleet } from "../game/fleet.ts";
import { type CarSpec, CARS } from "../game/vehicles.ts";
import { place } from "../game/walk.ts";
import { live, setPin, standUp, stopKeys, useWorld } from "../game/world.ts";
import { raceGates, raceTrack } from "../missions/run.ts";
import { askQuiet, endQuiet } from "../missions/street.ts";
import { progressOn, type Track } from "../missions/track.ts";
import { nightGates, nightTrack } from "./circuit.ts";
import { type CourseName, LONGEST } from "./course.ts";
import type { FromServer, Note, PrizeWords } from "./protocol.ts";
import { addPrize, addVerdict, bothPutIn, forgetOutcome, loseStake, refit, type Stake } from "./purse.ts";
import { ears, mindMe, myId, nameOfPlayer, others, quitRace, tell, useOnline } from "./town.ts";

interface Racing {
  other: number;
  name: string;
  slot: 0 | 1;
  /** By performance.now(). */
  start: number;
  me: number;
  theirs: number;
  gates: number;
  away: number;
  /** Seconds too far from the track, and out of the car. */
  lost: number;
  onFoot: number;
  sign: number;
  course: CourseName;
}
export interface Sign { title: string; big: string; small: string; bar: number }
interface Result { how: "won" | "lost" | "over"; title: string; lines: string[]; prize: PrizeWords | null }
/** `stake` waits for this player's yes, `before` counts the races before theirs. */
export const useRace = create<{ sign: Sign | null; result: Result | null; stake: (Stake & { until: number }) | null; before: number | null }>(() => ({ sign: null, result: null, stake: null, before: null }));
/** Where the race goes that runs now, or the one by day. */
export const trackNow = (course = race.now?.course ?? "day"): Track => (course === "night" ? nightTrack() : raceTrack());
const gatesOf = (course: CourseName): readonly { at: Point; name: string }[] => (course === "night" ? nightGates() : raceGates());
/** Read in frame loops. */
export const race = { now: null as Racing | null };

const WHO = "street-race";
/** Beside each other, metres to the left of the line. */
const SIDES = [2.7, -2.7] as const;
export function gridSpot(slot: 0 | 1, course: CourseName = "day") {
  const at = trackNow(course).path.at(0);
  const left = forward(at.heading + Math.PI / 2);
  return { x: at.x + left.x * SIDES[slot], z: at.z + left.z * SIDES[slot], heading: at.heading };
}
/** Traffic whose way crosses the track, now or soon. */
function onTrack(car: Driver) {
  const track = trackNow();
  const near = ({ x, z }: Point) => {
    for (let d = 0; d < track.length; d += 14) {
      const p = track.path.spot(d);
      if (Math.abs(p.x - x) < 12 && Math.abs(p.z - z) < 12) return true;
    }
    return false;
  };
  return near(car.body) || [15, 30, 45, 60].some((d) => near(car.route.path.spot(car.distance + d)));
}

/** Nobody is torn out of a mission, a film, a shop or the museum. */
export function mayRace(): boolean {
  const { mode, away, travelling, filming, sleeping } = useWorld.getState();
  return (mode === "walking" || mode === "riding" || mode === "driving") && !away && !travelling && !filming && !sleeping && !live.film && !live.duty;
}

/** What was theirs before the start, to go back to. */
let mineBefore: { spec: CarSpec; spot: Spot } | null = null;
/** On race nights each drives the car they have out, with whatever the workshop put into it. Whoever has none gets the coupe. */
export function carForNight(): CarSpec {
  const { car } = useFleet.getState();
  return car ? carSpec(car) : CARS.coupe;
}
function lineUp(other: number, slot: 0 | 1, wait: number, course: CourseName) {
  useRace.setState({ stake: null, before: null });
  if (!mayRace()) return quitRace();
  live.board = null;
  standUp();
  stopKeys();
  live.duty = live.clear = true;
  const { x, z, heading, spec } = live.car;
  mineBefore = { spec, spot: { x, z, heading } };
  Object.assign(live.car, createCar({ ...gridSpot(slot, course), spec: course === "night" ? carForNight() : CARS.coupe }));
  useWorld.setState({ mode: "driving", canPark: false, canMount: false, canDrive: false, mapOpen: false, settingsOpen: false });
  race.now = { other, name: nameOfPlayer(other), slot, start: performance.now() + wait, me: 0, theirs: 0, gates: 0, away: 0, lost: 0, onFoot: 0, sign: 0, course };
  askQuiet(WHO, onTrack);
  useRace.setState({ result: null });
  lead(0);
}
function lead(gate: number) {
  const { at, name } = gatesOf(race.now!.course)[gate]!;
  setPin({ ...at, name });
}
/** The town is as it was. */
function clear() {
  if (!race.now) return;
  race.now = null;
  live.duty = live.clear = false;
  giveCarBack();
  endQuiet(WHO);
  setPin(null);
  useRace.setState({ sign: null });
}
/** The coupe of the race goes, and the own car is where it was. Whoever still sits in the coupe gets out first. */
function giveCarBack() {
  if (!mineBefore) return;
  const { spec, spot } = mineBefore;
  mineBefore = null;
  if (useWorld.getState().mode === "driving") {
    place(live.walker, standAt("car", live.car, false));
    useWorld.setState({ mode: "walking", canPark: false, canMount: false, canDrive: false });
  }
  live.board = null;
  stopKeys();
  Object.assign(live.car, createCar({ ...spot, spec }));
  refit();
}
export const closeResult = () => useRace.setState({ result: null });
export function giveUpRace() {
  if (race.now) quitRace();
}
/** Back on the track where one left it. */
export function backOnTrack() {
  const { now } = race;
  if (!now || performance.now() < now.start) return;
  const { x, z, heading } = trackNow().path.at(now.me);
  Object.assign(live.car, createCar({ x, z, heading, spec: live.car.spec }));
  useWorld.setState({ mode: "driving" });
  live.board = null;
  now.lost = 0;
}

const NOTES: Record<Note, string> = {
  guest: "Guests race for the honour. Sign in, and the next one pays OJIR.",
  same: "Both of you use the same wallet, so there is no prize.",
  left: "It was not driven to the end by both of you, so there is no prize.",
  slow: "Time ran out before the finish.",
};
/** The number under which this player last put something aside. */
let put = "";
function over({ how, seconds, prize, note, stake, verdict }: Extract<FromServer, { t: "end" }>, name: string) {
  const time = seconds === null ? null : `${seconds.toFixed(1)} seconds`;
  const title = how === "won" ? `You beat ${name}` : how === "lost" ? `${name} was faster` : "The race is off";
  const about = !stake ? [] : verdict?.to ? [`Both stakes are yours: ${stake * 2} OJIR, less 1 percent. Take them within 20 minutes: after that each may ask for their own back.`] : verdict ? [`Your ${stake} OJIR come back to you.`] : how === "lost" ? [`Your stake of ${stake} OJIR goes to ${name}.`] : ["The stakes come back by themselves: see OJIR on your phone in 20 minutes."];
  const lines = [...(time ? [`Your time: ${time}.`] : []), ...about, ...(note ? (stake ? [] : [NOTES[note]]) : prize ? [] : how === "over" ? [] : ["The prize could not be made out this time."])];
  forgetOutcome();
  if (prize) addPrize(prize);
  if (verdict) addVerdict(verdict, stake);
  else if (stake && how === "lost") void loseStake(put);
  useRace.setState({ result: { how, title, lines, prize } });
}

ears.race = (message) => {
  if (message.t === "race") return lineUp(message.other, message.slot, message.wait, message.course);
  if (message.t === "line") return void (race.now || useRace.setState({ before: message.before, stake: null }));
  if (message.t === "stake") {
    if (!mayRace()) return quitRace();
    const { deal, stake, other, who, first, left } = message;
    put = deal;
    forgetOutcome();
    return useRace.setState({ stake: { deal, coins: stake, name: nameOfPlayer(other), who, first, until: performance.now() + left } });
  }
  const { now } = race;
  // Called off before it began.
  if (!now) {
    if (message.t === "end") useRace.setState({ stake: null, before: null }), over(message, nameOfPlayer(message.other));
    return;
  }
  if (message.t === "gate") {
    if (message.id === now.other) return void (now.theirs = Math.max(now.theirs, message.gate === gatesOf(now.course).length ? trackNow().length : 0));
    now.gates = message.gate;
    if (now.gates < gatesOf(now.course).length) lead(now.gates);
    live.noises.push({ kind: "bell", x: live.car.x, z: live.car.z });
    return;
  }
  over(message, now.name);
  clear();
};
// Their race is called: nothing left to wait for but the start.
useOnline.subscribe(({ arena }, old) => {
  if (arena && arena !== old.arena && (arena.a === myId() || arena.b === myId())) {
    useRace.setState({ stake: null, before: null });
    if (arena.stake) void checkStakes(put);
  }
});
/** Nobody races for coins against somebody who only said that they put theirs in. */
async function checkStakes(deal: string) {
  if ((await bothPutIn(deal)) !== false || race.now || deal !== put) return;
  quitRace();
  tell("The other stake never reached the contract, so the race is off. Yours comes back to you", 8);
}
ears.gone = () => {
  useRace.setState({ stake: null, before: null });
  if (!race.now) return;
  clear();
  tell("The connection was lost, so the race is off");
};
mindMe(() => race.now !== null);
ears.may = () => mayRace() && race.now === null && useRace.getState().stake === null;

/** Metres along the track. After a long pause somebody is further than one step looks, so then it looks further. */
export function follow(track: Track, at: Point, last: number) {
  const near = progressOn(track, at, last, 12, 45);
  if (near.away < 14) return near;
  const far = progressOn(track, at, last, 12, 400);
  return far.away < 14 ? far : near;
}

/** Every picture. */
export function stepStreetRace(dt: number) {
  const { now } = race;
  if (!now) return;
  const t = (performance.now() - now.start) / 1000;
  const track = trackNow();
  const { car } = live;
  if (t < 0) {
    // Nobody rolls before the lights.
    Object.assign(car, gridSpot(now.slot, now.course), { speed: 0, slide: 0, spin: 0 });
    const left = Math.ceil(-t);
    if (left !== now.sign && left <= 3) live.noises.push({ kind: "bell", x: car.x, z: car.z });
    now.sign = left;
    return show({ title: `Against ${now.name}`, big: left <= 3 ? String(left) : "Get ready", small: left <= 3 ? "" : now.course === "night" ? "Kahuripan, Tugu, Majapahit and home, 1.7 km" : "Once round Kayutangan, 1.9 km", bar: 0 });
  }
  if (now.sign >= 0) {
    now.sign = -1;
    live.noises.push({ kind: "whistle", x: car.x, z: car.z });
  }
  const mine = follow(track, car, now.me);
  now.away = mine.away;
  if (mine.away < 24) now.me = mine.distance;
  now.lost = mine.away > 30 ? now.lost + dt : 0;
  if (now.lost > 4) backOnTrack();
  now.onFoot = useWorld.getState().mode === "driving" || live.board ? 0 : now.onFoot + dt;
  if (now.onFoot > 4) return quitRace();
  const there = others.tracks.get(now.other)?.now;
  if (there && now.theirs < track.length) {
    const theirs = follow(track, there, now.theirs);
    if (theirs.away < 24) now.theirs = theirs.distance;
  }
  if (now.gates >= gatesOf(now.course).length) return show({ title: `Against ${now.name}`, big: "Home!", small: `Waiting for ${now.name}`, bar: 1 });
  const ahead = now.me >= now.theirs;
  const gap = Math.round(Math.abs(now.me - now.theirs));
  show({
    title: `Against ${now.name}`,
    big: t < 1 ? "GO!" : ahead ? "1st" : "2nd",
    small: now.away > 16 ? "Back to the track!" : `${ahead ? "+" : "-"}${gap} m, ${Math.max(0, Math.round((track.length - now.me) / 10) * 10)} m to go`,
    bar: Math.min(1, now.me / track.length),
  });
  if (t > LONGEST + 20) clear();
}
function show(sign: Sign) {
  const { sign: old } = useRace.getState();
  if (old && old.big === sign.big && old.small === sign.small && old.title === sign.title && Math.abs(old.bar - sign.bar) < 0.01) return;
  useRace.setState({ sign });
}
/** Whether somebody is a rival right now. */
export const isRival = (id: number) => race.now?.other === id;
export const canAsk = () => useOnline.getState().line === "on" && mayRace() && !race.now;
