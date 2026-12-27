// A street race between two players, along the streets of the race in the missions. The server
// starts it and says who won; this part puts the player on the line, leads the way and shows
// how it stands. No collision with the other car: each has their own town around them.
import { create } from "zustand";
import { createCar } from "../game/car.ts";
import type { Car as Driver } from "../game/drive.ts";
import { forward, type Point } from "../game/layout.ts";
import { carSpec } from "../game/car-parts.ts";
import { CARS } from "../game/vehicles.ts";
import { live, setPin, standUp, stopKeys, useWorld } from "../game/world.ts";
import { raceGates, raceTrack } from "../missions/run.ts";
import { askQuiet, endQuiet } from "../missions/street.ts";
import { progressOn, type Track } from "../missions/track.ts";
import { GATES, LONGEST } from "./course.ts";
import type { FromServer, Note, PrizeWords } from "./protocol.ts";
import { addPrize } from "./purse.ts";
import { ears, nameOfPlayer, others, quitRace, tell, useOnline } from "./town.ts";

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
}
export interface Sign { title: string; big: string; small: string; bar: number }
interface Result { how: "won" | "lost" | "over"; title: string; lines: string[]; prize: PrizeWords | null }
export const useRace = create<{ sign: Sign | null; result: Result | null }>(() => ({ sign: null, result: null }));
/** Read in frame loops. */
export const race = { now: null as Racing | null };

const WHO = "street-race";
/** Beside each other, metres to the left of the line. */
const SIDES = [2.7, -2.7] as const;
export function gridSpot(slot: 0 | 1) {
  const at = raceTrack().path.at(0);
  const left = forward(at.heading + Math.PI / 2);
  return { x: at.x + left.x * SIDES[slot], z: at.z + left.z * SIDES[slot], heading: at.heading };
}
/** Traffic whose way crosses the track, now or soon. */
function onTrack(car: Driver) {
  const track = raceTrack();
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

/** Standard parts for both, whatever they bought: the better driver wins. */
function lineUp(other: number, slot: 0 | 1, wait: number) {
  if (!mayRace()) return quitRace();
  live.board = null;
  standUp();
  stopKeys();
  live.duty = live.clear = true;
  askQuiet(WHO, onTrack);
  Object.assign(live.car, createCar({ ...gridSpot(slot), spec: CARS[live.car.spec.id] }));
  useWorld.setState({ mode: "driving", canPark: false, canMount: false, canDrive: false, mapOpen: false, settingsOpen: false });
  race.now = { other, name: nameOfPlayer(other), slot, start: performance.now() + wait, me: 0, theirs: 0, gates: 0, away: 0, lost: 0, onFoot: 0, sign: 0 };
  useRace.setState({ result: null });
  lead(0);
}
function lead(gate: number) {
  const { at, name } = raceGates()[gate]!;
  setPin({ ...at, name });
}
/** The town is as it was. */
function clear() {
  if (!race.now) return;
  race.now = null;
  live.car.spec = carSpec(live.car.spec.id);
  live.duty = live.clear = false;
  endQuiet(WHO);
  setPin(null);
  useRace.setState({ sign: null });
}
export const closeResult = () => useRace.setState({ result: null });
export function giveUpRace() {
  if (race.now) quitRace();
}
/** Back on the track where one left it. */
export function backOnTrack() {
  const { now } = race;
  if (!now || performance.now() < now.start) return;
  const { x, z, heading } = raceTrack().path.at(now.me);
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
function over({ how, seconds, prize, note }: Extract<FromServer, { t: "end" }>, name: string) {
  const time = seconds === null ? null : `${seconds.toFixed(1)} seconds`;
  const title = how === "won" ? `You beat ${name}` : how === "lost" ? `${name} was faster` : "The race is off";
  const lines = [...(time ? [`Your time: ${time}.`] : []), ...(note ? [NOTES[note]] : prize ? [] : how === "over" ? [] : ["The prize could not be made out this time."])];
  if (prize) addPrize(prize);
  useRace.setState({ result: { how, title, lines, prize } });
}

ears.race = (message) => {
  if (message.t === "race") return lineUp(message.other, message.slot, message.wait);
  const { now } = race;
  if (!now) return;
  if (message.t === "gate") {
    if (message.id === now.other) return void (now.theirs = Math.max(now.theirs, message.gate === GATES.length ? raceTrack().length : 0));
    now.gates = message.gate;
    if (now.gates < GATES.length) lead(now.gates);
    live.noises.push({ kind: "bell", x: live.car.x, z: live.car.z });
    return;
  }
  over(message, now.name);
  clear();
};
ears.gone = () => {
  if (!race.now) return;
  clear();
  tell("The connection was lost, so the race is off");
};
ears.may = () => mayRace() && race.now === null;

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
  const track = raceTrack();
  const { car } = live;
  if (t < 0) {
    // Nobody rolls before the lights.
    Object.assign(car, gridSpot(now.slot), { speed: 0, slide: 0, spin: 0 });
    const left = Math.ceil(-t);
    if (left !== now.sign && left <= 3) live.noises.push({ kind: "bell", x: car.x, z: car.z });
    now.sign = left;
    return show({ title: `Against ${now.name}`, big: left <= 3 ? String(left) : "Get ready", small: left <= 3 ? "" : "Once round Kayutangan, 1.9 km", bar: 0 });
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
  if (now.gates >= GATES.length) return show({ title: `Against ${now.name}`, big: "Home!", small: `Waiting for ${now.name}`, bar: 1 });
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
