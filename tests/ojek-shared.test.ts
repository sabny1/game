import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useAccount } from "../src/account/account.ts";
import { live, useWorld } from "../src/game/world.ts";
import { isPillion } from "../src/ojek/behind.ts";
import { ojek, useOjek, whyNot } from "../src/ojek/play.ts";
import { PLACES } from "../src/ojek/places.ts";
import { createCard } from "../src/ojek/rules.ts";
import { board, canBoard, canDrive, follow, isAsked, shared, stepShared } from "../src/ojek/shared.ts";
import { type SharedRide, useHail } from "../src/online/hail.ts";
import { type How, ON_BIKE, ON_FOOT, PILLION } from "../src/online/protocol.ts";
import { usePurse } from "../src/online/purse.ts";
import { others } from "../src/online/town.ts";
import { createTrack } from "../src/online/track.ts";
import { BIKES } from "../src/game/vehicles.ts";

const [FROM, TO] = [PLACES()[0]!, PLACES()[3]!];
const ride = (some: Partial<SharedRide> = {}): SharedRide => ({ role: "rider", step: "comes", pays: null, other: 7, name: "Budi", who: "", deal: "1", fare: 3, from: [FROM.x, FROM.z], to: [TO.x, TO.z], until: performance.now() + 60_000, ...some });
/** The other player stands there. */
const put = (id: number, x: number, z: number, how: How, speed = 0) => {
  const track = createTrack([x, z, FROM.heading, how, speed, 0, 0], 0);
  Object.assign(track.now, { x, z, heading: FROM.heading, how, speed });
  others.tracks.set(id, track);
};
const steps = (seconds: number) => { for (let t = 0; t < seconds; t += 0.05) { if (shared.me) follow(shared.me, 0.05); stepShared(0.05); } };
const film = { act() {}, shoot() {} };

beforeEach(() => {
  Object.assign(live.walker, { x: FROM.x, z: FROM.z });
  Object.assign(live.ride, { x: FROM.x + 2, z: FROM.z, speed: 0, spec: BIKES.matic });
  useWorld.setState({ mode: "walking", mapOpen: false, travelling: false, away: false });
  useAccount.setState({ kind: "google" });
  usePurse.setState({ purse: { coins: 500_000_000n, missions: 0, race: 0n, day: 0n, races: 0 } });
});
afterEach(() => {
  others.tracks.clear();
  useHail.setState({ ride: null, offer: null, ended: null, seeking: false });
  steps(12);
  useOjek.setState({ card: null, online: false });
});

describe("rides with other players", () => {
  it("sends players only to a registered driver on duty, signed in, with a purse and a back seat", () => {
    useOjek.setState({ card: createCard("Me", Math.random), online: true });
    useWorld.setState({ mode: "riding" });
    expect(canDrive()).toBe(true);
    live.ride.spec = BIKES.bobber;
    expect(canDrive()).toBe(false);
    live.ride.spec = BIKES.matic;
    useAccount.setState({ kind: "guest" });
    expect(canDrive()).toBe(false);
    useAccount.setState({ kind: "google" });
    usePurse.setState({ purse: null });
    expect(canDrive()).toBe(false);
  });
  it("asks for a yes only from whoever has to pay or answer", () => {
    useHail.setState({ ride: ride({ step: "pays", pays: "driver" }) });
    expect(isAsked()).toBe(false);
    useHail.setState({ ride: ride({ step: "pays", pays: "rider" }) });
    expect(isAsked()).toBe(true);
    expect(whyNot(TO)).toBe("A driver is already on the way.");
  });
  it("lets the passenger on once the motorbike stands near, and they sit where it goes", () => {
    useHail.setState({ ride: ride() });
    put(7, FROM.x + 3, FROM.z, ON_BIKE, 6);
    steps(0.1);
    expect(canBoard()).toBe(false);
    put(7, FROM.x + 3, FROM.z, ON_BIKE);
    expect(canBoard()).toBe(true);
    board(film);
    expect(isPillion()).toBe(false);
    steps(9);
    expect(shared.me?.figure.stage).toBe("sits");
    expect(isPillion()).toBe(true);
    useHail.setState({ ride: ride({ step: "aboard" }) });
    put(7, FROM.x + 60, FROM.z, ON_BIKE, 9);
    steps(0.2);
    expect(live.walker.x).toBeCloseTo(FROM.x + 60, 3);
    // There: they get off beside it, and are on foot again.
    put(7, TO.x, TO.z, ON_BIKE);
    steps(0.1);
    useHail.setState({ ride: null, ended: { role: "rider", how: "done", fare: 3 } });
    steps(4);
    expect([shared.me, isPillion(), live.film, live.duty]).toEqual([null, false, null, false]);
    expect(Math.hypot(live.walker.x - TO.x, live.walker.z - TO.z)).toBeLessThan(2);
    expect(useOjek.getState().bill).toMatchObject({ role: "rider", name: "Budi", fare: 3 });
  });
  it("gives the player back when the driver leaves before they sit", () => {
    useHail.setState({ ride: ride() });
    put(7, FROM.x + 6, FROM.z, ON_BIKE);
    board(film);
    steps(0.4);
    put(7, FROM.x + 40, FROM.z, ON_BIKE, 8);
    steps(0.3);
    expect([shared.me, live.film, isPillion()]).toEqual([null, null, false]);
  });
  it("puts a passenger on the right motorbike, their own driver's or that of somebody else", () => {
    put(8, FROM.x, FROM.z, ON_BIKE);
    put(9, FROM.x + 1, FROM.z, PILLION);
    steps(0.1);
    expect(shared.rears.get(9)).toMatchObject({ host: 8, seen: true });
    others.tracks.clear();
    steps(0.1);
    expect(shared.rears.size).toBe(0);
    useWorld.setState({ mode: "riding" });
    useHail.setState({ ride: ride({ role: "driver" }) });
    put(7, FROM.x + 1, FROM.z, ON_FOOT);
    steps(0.1);
    put(7, FROM.x + 2, FROM.z, PILLION);
    live.ride.speed = 5;
    steps(0.1);
    expect(shared.rears.get(7)).toMatchObject({ host: null, figure: { stage: "climbs" } });
    // Nobody drives off meanwhile.
    expect(live.ride.speed).toBe(0);
    steps(3);
    expect(shared.rears.get(7)!.figure.stage).toBe("sits");
    expect(ojek.drive).toBeNull();
  });
});
