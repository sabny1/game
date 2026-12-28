// The front door behind the gate. It opens with the same key, the deed, and leads into the house.
import { atBed, atFrontDoor, entrance, insideOf, kindOf, placeOf } from "../game/interiors.ts";
import type { Point } from "../game/roads.ts";
import { place } from "../game/walk.ts";
import { arrive, letGo, live, rememberSpot, standUp, useWorld, whereabouts } from "../game/world.ts";
import { holdsKey } from "./gates.ts";
import { useHail } from "./hail.ts";
import { type Home, homeOf, HOMES, VILLA } from "./homes.ts";
import { race } from "./race.ts";
import { tell } from "./town.ts";

type Offer = { id: string; text: string; run?: () => unknown };
const REACH = 1.5;
const NEAR = 60;
const CURTAIN = 450;
/** A slow line may need long for the furniture, but not for ever. */
const PATIENCE = 45_000;

/** The house whose front wall somebody stands at, on the side of the street. */
export function frontAt(p: Point): Home | null {
  for (const home of HOMES) {
    if (!home.front || Math.abs(home.x - p.x) > 45 || Math.abs(home.z - p.z) > 45) continue;
    const [a, b] = home.front;
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    const [ux, uz] = [(b.x - a.x) / long, (b.z - a.z) / long];
    const along = (p.x - a.x) * ux + (p.z - a.z) * uz;
    const out = (p.x - a.x) * Math.sin(home.heading) + (p.z - a.z) * Math.cos(home.heading);
    if (along > 0 && along < long && out > 0 && out < REACH) return home;
  }
  return null;
}
/** A house of the player's own close by, so that it can be made ready. */
export function doorAhead(): Home | null {
  if (useWorld.getState().away) return null;
  const { x, z } = whereabouts();
  return HOMES.find((home) => home.id !== VILLA && Math.hypot(home.x - x, home.z - z) < NEAR && holdsKey(home.id)) ?? null;
}
export function doorOf(p: Point): Offer | null {
  const home = frontAt(p);
  const mine = home && holdsKey(home.id);
  if (!home || mine === null) return null;
  if (!mine) return { id: "private", text: "This house is private" };
  const { ride, seeking } = useHail.getState();
  return live.duty || race.now || ride || seeking ? null : { id: "door", text: "Go into your house", run: () => goInside(home.id) };
}

let cameFrom = { x: 0, z: 0, heading: 0 };
export function goInside(house: number): boolean {
  const home = homeOf(house);
  const { travelling, away, mode } = useWorld.getState();
  // Asked again here, so that no other way leads in without the deed.
  if (!home || travelling || away || mode !== "walking" || holdsKey(house) !== true) return false;
  rememberSpot();
  letGo();
  standUp();
  useWorld.setState({ travelling: true, canPark: false, canMount: false, canDrive: false, errand: null });
  setTimeout(() => {
    cameFrom = { x: live.walker.x, z: live.walker.z, heading: home.heading + Math.PI };
    place(live.walker, entrance(placeOf(kindOf(home))));
    // The house lifts the curtain itself, once it is drawn: Interior.tsx.
    useWorld.setState({ away: true, inside: house });
    setTimeout(() => {
      if (!useWorld.getState().travelling || useWorld.getState().inside !== house) return;
      tell("Your house is still loading. Try the door again in a moment", 6);
      goOutside(true);
    }, PATIENCE);
  }, CURTAIN);
  return true;
}
export function goOutside(late = false) {
  const { inside, travelling } = useWorld.getState();
  if (inside === null || (travelling && !late)) return;
  letGo();
  standUp();
  useWorld.setState({ travelling: true, errand: null });
  setTimeout(() => {
    place(live.walker, cameFrom);
    useWorld.setState({ away: false, inside: null });
    setTimeout(arrive, CURTAIN);
  }, CURTAIN);
}

/** What E does inside. */
export function insideOffer(sleep: () => void): Offer | null {
  const { walker, sat } = live;
  const inside = insideOf(walker);
  if (!inside || sat || useWorld.getState().travelling) return null;
  if (atFrontDoor(inside, walker)) return { id: "outside", text: "Go outside", run: () => goOutside() };
  return atBed(inside, walker) ? { id: "sleep", text: "Sleep a while", run: sleep } : null;
}
