// Rides between players: this side of the line. Who drives says so once; who wants to go somewhere
// asks, and hears within a moment whether a player comes or one of the town's own drivers has to.
// The picture of it (signs, getting on, sitting behind) is up to src/ojek/.
import { create } from "zustand";
import { useAccount } from "../account/account.ts";
import type { FromServer, Point2 } from "./protocol.ts";
import { addVerdict, compare, forgetOutcome, putFareAside } from "./purse.ts";
import { ears, nameOfPlayer, sendRide, tell, useOnline } from "./town.ts";

export interface Offer {
  from: number;
  name: string;
  pick: Point2;
  to: Point2;
  /** Whole OJIR. */
  fare: number;
  /** By performance.now(). */
  until: number;
}
export interface SharedRide {
  role: "rider" | "driver";
  /** `pays`: `pays` says whose turn it is with the contract. `comes`: the driver is on the way. */
  step: "pays" | "comes" | "aboard";
  pays: "rider" | "driver" | null;
  /** Number and name of the other one: where they are is in others.tracks. */
  other: number;
  name: string;
  who: string;
  deal: string;
  fare: number;
  from: Point2;
  to: Point2;
  until: number;
}
interface Hail {
  /** This player takes passengers. */
  duty: boolean;
  /** Looking for a player who drives. */
  seeking: boolean;
  offer: Offer | null;
  ride: SharedRide | null;
  /** How the last one ended. */
  ended: { role: "rider" | "driver"; how: "done" | "off"; fare: number } | null;
}
export const useHail = create<Hail>(() => ({ duty: false, seeking: false, offer: null, ride: null, ended: null }));
const set = useHail.setState;

/** On duty or not. Said again by itself after the line dropped. */
export function takePassengers(duty: boolean) {
  if (useHail.getState().duty === duty) return;
  set({ duty, offer: null });
  sendRide({ t: "duty", on: duty });
}
const known = () => useAccount.getState().kind !== "guest" && useOnline.getState().line === "on";
/** `player`: one is coming. `nobody`: for the town's own drivers. `off`: the passenger changed their mind. */
export type Found = "player" | "nobody" | "off";
let found: ((what: Found) => void) | null = null;
const settle = (what: Found) => {
  found?.(what);
  found = null;
  set({ seeking: false });
};
/** Asks the players who drive, one after the other, 16 seconds each and three at most. */
export function hailPlayers(from: Point2, to: Point2): Promise<Found> {
  const { ride, seeking } = useHail.getState();
  if (!known() || ride || seeking) return Promise.resolve("nobody");
  set({ seeking: true, ended: null });
  sendRide({ t: "hail", from, to });
  return new Promise((done) => (found = done));
}
export function answerOffer(yes: boolean) {
  const { offer } = useHail.getState();
  if (!offer) return;
  set({ offer: null });
  sendRide({ t: "job", from: offer.from, yes });
}
/** The passenger's fare, or the driver's yes to it. */
export async function payRide(): Promise<boolean> {
  const { ride } = useHail.getState();
  if (!ride || ride.step !== "pays" || ride.pays !== ride.role) return false;
  if (!(await putFareAside({ deal: ride.deal, coins: ride.fare, name: ride.name, who: ride.who, first: ride.role === "rider" }))) return false;
  sendRide({ t: "paid", deal: ride.deal });
  return true;
}
/** Only the passenger says so, once they really sit or stand again. */
export const sitDown = () => sendRide({ t: "aboard", on: true });
export const getOff = () => sendRide({ t: "aboard", on: false });
/** Either of the two. Nearly there it counts as driven. */
export function callOff() {
  if (useHail.getState().seeking || useHail.getState().ride) sendRide({ t: "drop" });
}

ears.ride = (message: Extract<FromServer, { t: "job" | "ride" | "rode" }>) => {
  if (message.t === "job") {
    const { from, pick, to, fare, left } = message;
    return set({ offer: { from, name: nameOfPlayer(from), pick, to, fare, until: performance.now() + left } });
  }
  if (message.t === "ride") {
    const { t: _, left, ...ride } = message;
    if (useHail.getState().ride === null) forgetOutcome();
    set({ ride: { ...ride, name: nameOfPlayer(ride.other), until: performance.now() + left }, offer: null, ended: null });
    return settle("player");
  }
  const { role, how, fare, verdict } = message;
  // Asked, but it is no longer up to this player.
  if (role === "driver" && how === "none") return set({ offer: null });
  if (verdict) addVerdict(verdict, fare, true);
  const { ride } = useHail.getState();
  // A driver who only said that they took the fare gets none: then it can be taken back at once.
  if (ride && role === "rider" && how === "done" && ride.fare) void compare(ride.deal);
  set({ ride: null, offer: null, ended: ride && how !== "none" ? { role, how, fare } : null });
  if (ride && how === "off") tell(fare && role === "rider" ? "The ride is off. Your fare is under OJIR on your phone" : "The ride is off", 7);
  settle(how === "none" ? "nobody" : "off");
};
useOnline.subscribe(({ line }, old) => {
  if (line === old.line) return;
  if (line === "on" && useHail.getState().duty) sendRide({ t: "duty", on: true });
  if (line === "on") return;
  if (useHail.getState().ride || useHail.getState().offer) set({ ride: null, offer: null });
  settle("nobody");
});
// An offer that nobody answered is gone.
setInterval(() => {
  const { offer } = useHail.getState();
  if (offer && performance.now() > offer.until) set({ offer: null });
}, 500);
