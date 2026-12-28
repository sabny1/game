// The deed is the key. The gate of a house that somebody owns opens for the wallet with its NFT and
// for nobody else; the chain says whose that is. Give the deed away and the gate stays shut.
import { useAccount } from "../account/account.ts";
import { CURB_HEIGHT, type Point } from "../game/layout.ts";
import { fromHome, HOME, toHome } from "../game/home.ts";
import type { Obstacle } from "../game/ride.ts";
import { place } from "../game/walk.ts";
import { arrive, letGo, live, useWorld, whereabouts } from "../game/world.ts";
import { type Home, HOMES, VILLA } from "./homes.ts";
import { doorOf } from "./doors.ts";
import { usePurse } from "./purse.ts";
import { tell } from "./town.ts";

/** Whether this player holds the deed. Null: nobody does. */
export function holdsKey(house: number): boolean | null {
  const deed = usePurse.getState().deeds.get(house);
  if (!deed) return null;
  const { address, kind } = useAccount.getState();
  return kind !== "guest" && deed.owner === address;
}

// ---- The villa: two gates that really swing ----

/** In the villa's own directions: the door for people and the one for cars, each between two pillars. */
export const LEAVES = [
  { x0: 0.75, x1: 2.85, wings: [1] },
  { x0: 5.1, x1: 12.1, wings: [1, -1] },
] as const;
export const GATE_Z = 16.9;
export const GATE_FLOOR = CURB_HEIGHT;
/** How far each is open, from 0 to 1. */
export const villa = { open: LEAVES.map(() => 0) };
const OPENS = 7.5;
const inside = ({ x, z }: Point) => Math.abs(x) < HOME.halfWidth && z < GATE_Z && z > -HOME.halfDepth;

/** Everything that stands in the way right now. Whoever is in the garden can always leave. */
export function stepGates(dt: number): Obstacle[] {
  const me = toHome(whereabouts());
  const middle = Math.hypot(me.x - 6, me.z - GATE_Z);
  if (middle > 60) return [];
  const may = holdsKey(VILLA) || inside(me);
  return LEAVES.flatMap(({ x0, x1 }, i) => {
    const near = Math.hypot(me.x - Math.min(x1, Math.max(x0, me.x)), me.z - GATE_Z) < OPENS;
    const goal = may && near ? 1 : 0;
    const open = (villa.open[i] = goal > villa.open[i]! ? Math.min(1, villa.open[i]! + dt / 1.1) : Math.max(goal, villa.open[i]! - dt / 1.6));
    return open > 0.45 ? [] : [{ ...fromHome((x0 + x1) / 2, GATE_Z), heading: HOME.facing, halfWidth: (x1 - x0) / 2, halfLength: 0.1 }];
  });
}

// ---- All other houses: their gates are part of the street's model ----

/** Metres from the gate to where one stands, in front of it and behind it. */
const [OUT, IN] = [1.6, 1.5];
const REACH = 1.7;
const CURTAIN = 450;
const behind = ({ x, z, heading }: Home, far: number): Point => ({ x: x - Math.sin(heading) * far, z: z - Math.cos(heading) * far });
/** The house whose gate the player stands at, and on which side. */
export function gateAt(p: Point): { home: Home; within: boolean } | null {
  for (const home of HOMES) {
    if (Math.abs(home.x - p.x) > 8 || Math.abs(home.z - p.z) > 8) continue;
    if (Math.hypot(home.x - p.x, home.z - p.z) < REACH) return { home, within: false };
    const yard = behind(home, OUT + IN);
    if (Math.hypot(yard.x - p.x, yard.z - p.z) < REACH) return { home, within: true };
  }
  return null;
}
function pass(home: Home, within: boolean) {
  if (useWorld.getState().travelling) return;
  letGo();
  useWorld.setState({ travelling: true, canPark: false, canMount: false });
  setTimeout(() => {
    if (!within) tell("Walk up to your house. The front door opens with your deed too", 6);
    place(live.walker, { ...(within ? home : behind(home, OUT + IN)), heading: home.heading + (within ? Math.PI : 0) });
    arrive();
  }, CURTAIN);
}
export function atGateOf(): { id: string; text: string; run?: () => unknown } | null {
  const { walker } = live;
  const door = toHome(walker);
  if (Math.abs(door.x - 6.4) < 6.5 && door.z > GATE_Z && door.z < GATE_Z + 2.2 && holdsKey(VILLA) === false) return { id: "private", text: "This house is private" };
  const at = gateAt(walker);
  if (!at) return doorOf(walker);
  if (at.within) return { id: "gate", text: "Open the gate", run: () => pass(at.home, true) };
  const mine = holdsKey(at.home.id);
  if (mine === null) return null;
  return mine ? { id: "gate", text: "Open your gate with your deed", run: () => pass(at.home, false) } : { id: "private", text: "This house is private" };
}
