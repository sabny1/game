// Race night for everybody who does not race: they hear of it, the streets are closed, their
// vehicle finds itself round the corner and they themselves on the pavement, from where they may
// watch. Afterwards the streets are open again. Players in a mission are left in peace.
import { createCar } from "../game/car.ts";
import type { Car as Driver } from "../game/drive.ts";
import { isHere } from "../game/fleet.ts";
import { awayFromRoad, type Point, roadDistance } from "../game/layout.ts";
import type { Obstacle } from "../game/ride.ts";
import { place } from "../game/walk.ts";
import { arrive, letGo, live, standUp, useWorld } from "../game/world.ts";
import { askQuiet, endQuiet } from "../missions/street.ts";
import { blocksNow, sideStreets, STAND, toCircuit } from "./circuit.ts";
import { CLOSING } from "./course.ts";
import { race } from "./race.ts";
import { myId, tell, useOnline } from "./town.ts";

const WHO = "race-night";
/** Read in frame loops: whether the barriers stand. */
export const arena = { shut: false };
const NONE: readonly Obstacle[] = [];
/** What vehicles cannot pass. Whoever races stays inside the same barriers. */
export const arenaBlocks = (): readonly Obstacle[] => (arena.shut ? blocksNow() : NONE);

const onCircuit = (car: Driver) => {
  if (toCircuit(car.body.x, car.body.z) < 7) return true;
  return [15, 30, 45, 60].some((d) => {
    const p = car.route.path.spot(car.distance + d);
    return toCircuit(p.x, p.z) < 3;
  });
};
/** Around the nearest corner that has room, each a little further than the one before. */
function roundTheCorner(from: Point, k: number) {
  const roomy = sideStreets().filter(({ out }) => roadDistance(out.x, out.z) < -2.2).sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z));
  const { out } = roomy[k % roomy.length] ?? roomy[0]!;
  return out;
}
/** Nobody's own car or motorbike is left on the track. */
function clearOwn() {
  const { mode } = useWorld.getState();
  let moved = false;
  [live.car, live.ride].forEach((own, k) => {
    if (!isHere(own) || toCircuit(own.x, own.z) > 1.5) return;
    const sits = mode === (k ? "riding" : "driving");
    const { x, z, heading } = roundTheCorner(own, sits ? 0 : k);
    if (k) Object.assign(live.ride, { x, z, heading, speed: 0, steer: 0 });
    else Object.assign(live.car, createCar({ x, z, heading, spec: live.car.spec }));
    moved = true;
  });
  if (moved) tell("The streets are closed for a race. Your vehicle is round the corner", 7);
}
const racing = () => {
  const { arena: now } = useOnline.getState();
  return race.now !== null || (now !== null && (now.a === myId() || now.b === myId()));
};
const excused = () => live.duty || live.film !== null || useWorld.getState().away || useWorld.getState().mode === "title";

/** Every picture. */
export function stepArena(dt: number) {
  const { arena: now } = useOnline.getState();
  const shut = now !== null && performance.now() > now.start - CLOSING && !(excused() && !race.now);
  if (shut !== arena.shut) {
    arena.shut = shut;
    if (shut) {
      askQuiet(WHO, onCircuit);
      if (!racing()) clearOwn();
    } else endQuiet(WHO);
  }
  if (!shut || racing()) return;
  const { walker } = live;
  const { mode } = useWorld.getState();
  if (mode !== "walking" || walker.storey || toCircuit(walker.x, walker.z) > -0.05) return;
  // Gently to the kerb, and no step back onto the road.
  const out = awayFromRoad(walker.x, walker.z);
  const step = Math.min(6 * dt + 0.01, 0.4);
  walker.x += out.x * step;
  walker.z += out.z * step;
}

/** To the pavement at the finish. Whoever drives leaves their vehicle where it is. */
export function watchRace() {
  const { mode, travelling, away, filming } = useWorld.getState();
  if (travelling || away || filming || live.duty || live.film || racing()) return tell("Not right now");
  letGo();
  standUp();
  useWorld.setState({ travelling: true, mapOpen: false, canPark: false, canMount: false, canDrive: false });
  setTimeout(() => {
    live.car.speed = live.ride.speed = 0;
    live.board = null;
    if (mode === "riding" || mode === "driving") useWorld.setState({ mode: "walking" });
    place(live.walker, STAND, 0.02);
    setTimeout(arrive, 450);
  }, 450);
}
