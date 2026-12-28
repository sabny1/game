// Players who take other players along: who is asked, who pays, and when a ride counts as driven.
// The fare is put aside with the contract before the driver sets off, and goes to them only when
// they have been seen at the goal with the passenger on board, and not sooner than anybody could
// drive there. Plain logic, like room.ts.
import type { At, FromServer, Point2, VerdictWords } from "../../src/online/protocol.ts";
import { BOARDS, fareOf, FETCHES, GOAL, JOB_LEFT, MOST_ASKED, NEAR_ENOUGH, PAYS, RIDES, SWIFT } from "../../src/online/rides.ts";

/** What of a player matters here. */
export interface Traveller {
  id: number;
  at: At;
  who: string | null;
  race: unknown;
  /** Takes passengers. */
  duty: boolean;
  ride: Ride | null;
}
export interface Ride {
  rider: number;
  /** Who is asked right now, or who drives. */
  driver: number | null;
  from: Point2;
  to: Point2;
  fare: number;
  deal: string;
  phase: "asks" | "pays" | "comes" | "aboard";
  until: number;
  asked: Set<number>;
  /** When the passenger got on. */
  left: number;
  /** The passenger's coins are there, and the driver's yes. */
  paid: [boolean, boolean];
}
interface Outside {
  send(id: number, message: FromServer): void;
  verdict(deal: string, to: string | null): Promise<VerdictWords | null>;
}
const gap = (at: At, p: Point2) => Math.hypot(at[0] - p[0], at[1] - p[1]);

export class Rides {
  private all = new Set<Ride>();
  private out: Outside;
  private guests: ReadonlyMap<number, Traveller>;
  constructor(out: Outside, guests: ReadonlyMap<number, Traveller>) {
    this.out = out;
    this.guests = guests;
  }
  get size() {
    return this.all.size;
  }

  hail(me: Traveller, from: Point2, to: Point2, now: number) {
    if (me.ride || me.race) return;
    const none = () => this.out.send(me.id, { t: "rode", role: "rider", how: "none", fare: 0, verdict: null });
    // Only from where they stand, and no trips round the corner for coins.
    if (!me.who || gap(me.at, from) > NEAR_ENOUGH || Math.hypot(to[0] - from[0], to[1] - from[1]) < 100) return none();
    const ride: Ride = { rider: me.id, driver: null, from, to, fare: fareOf(from, to), deal: String(now * 1000 + (me.id % 1000)), phase: "asks", until: 0, asked: new Set(), left: 0, paid: [false, false] };
    me.ride = ride;
    this.all.add(ride);
    this.askNext(ride, now);
  }
  private askNext(ride: Ride, now: number) {
    const rider = this.guests.get(ride.rider);
    ride.driver = null;
    const free = [...this.guests.values()]
      .filter((g) => g.duty && !g.ride && !g.race && g.who && g.who !== rider?.who && !ride.asked.has(g.id) && gap(g.at, ride.from) < FETCHES)
      .sort((a, b) => gap(a.at, ride.from) - gap(b.at, ride.from))[0];
    if (!free || ride.asked.size >= MOST_ASKED) return this.close(ride, "none");
    ride.asked.add(free.id);
    ride.driver = free.id;
    ride.until = now + JOB_LEFT;
    this.out.send(free.id, { t: "job", from: ride.rider, pick: ride.from, to: ride.to, fare: ride.fare, left: JOB_LEFT });
  }
  answer(me: Traveller, from: number, yes: boolean, now: number) {
    const ride = this.guests.get(from)?.ride;
    if (ride?.phase !== "asks" || ride.driver !== me.id) return;
    if (!yes || me.ride || me.race) return this.askNext(ride, now);
    me.ride = ride;
    ride.phase = "pays";
    this.bill(ride, 0, now);
  }
  /** Everybody hears how far it is. The passenger pays first, then the driver says yes to the contract. */
  private bill(ride: Ride, turn: 0 | 1, now: number) {
    ride.until = now + PAYS;
    this.say(ride, turn ? "driver" : "rider", now);
  }
  private say(ride: Ride, pays: "rider" | "driver" | null, now: number) {
    const [rider, driver] = [this.guests.get(ride.rider), this.guests.get(ride.driver!)];
    if (!rider || !driver) return;
    const step = ride.phase === "pays" ? "pays" : ride.phase === "aboard" ? "aboard" : "comes";
    const about = { t: "ride" as const, step, pays, deal: ride.deal, fare: ride.fare, from: ride.from, to: ride.to, left: ride.until - now } as const;
    this.out.send(rider.id, { ...about, role: "rider", other: driver.id, who: driver.who! });
    this.out.send(driver.id, { ...about, role: "driver", other: rider.id, who: rider.who! });
  }
  /** False when that number belongs to something else. */
  paid(me: Traveller, deal: string, now: number): boolean {
    const { ride } = me;
    if (ride?.phase !== "pays" || ride.deal !== deal) return false;
    const i = ride.rider === me.id ? 0 : 1;
    if (i === 1 && !ride.paid[0]) return true;
    ride.paid[i] = true;
    if (i === 0) return this.bill(ride, 1, now), true;
    ride.phase = "comes";
    ride.until = now + RIDES;
    this.say(ride, null, now);
    return true;
  }
  /** The passenger sits, or got off. */
  aboard(me: Traveller, on: boolean, now: number) {
    const { ride } = me;
    if (!ride || ride.rider !== me.id) return;
    const driver = this.guests.get(ride.driver!);
    if (!driver) return;
    if (on) {
      if (ride.phase !== "comes" || gap(driver.at, [me.at[0], me.at[1]]) > BOARDS) return;
      ride.phase = "aboard";
      ride.left = now;
      ride.until = now + RIDES;
      return this.say(ride, null, now);
    }
    if (ride.phase === "aboard") this.leave(me, now);
  }
  /** Whether anybody could be there by now. Whoever is sooner jumped. */
  private driven({ from, to, left }: Ride, now: number) {
    return now - left > (Math.hypot(to[0] - from[0], to[1] - from[1]) / SWIFT) * 1000;
  }
  /** One of the two does not want to go on, or is gone. */
  leave(me: Traveller, now: number) {
    const { ride } = me;
    if (!ride) return;
    const driver = ride.driver === null ? undefined : this.guests.get(ride.driver);
    // Whoever is nearly there cannot get off without paying.
    const whole = Math.hypot(ride.to[0] - ride.from[0], ride.to[1] - ride.from[1]);
    const left = ride.phase === "aboard" && driver && this.driven(ride, now) ? gap(driver.at, ride.to) : Infinity;
    this.close(ride, left < GOAL || (ride.rider === me.id && left < whole * 0.3) ? "done" : "off");
  }
  /** Asked, but gone or no longer on duty: the next one, please. */
  drop(me: Traveller, now: number) {
    for (const ride of this.all) if (ride.phase === "asks" && ride.driver === me.id) this.askNext(ride, now);
  }
  beat(now: number) {
    for (const ride of [...this.all]) {
      const driver = this.guests.get(ride.driver ?? 0);
      if (ride.phase === "aboard" && driver && gap(driver.at, ride.to) < GOAL && Math.abs(driver.at[4]) < 0.6 && this.driven(ride, now)) this.close(ride, "done");
      else if (now <= ride.until) continue;
      else if (ride.phase === "asks") this.askNext(ride, now);
      else this.close(ride, "off");
    }
  }
  private close(ride: Ride, how: "done" | "off" | "none") {
    if (!this.all.delete(ride)) return;
    // Whoever is still thinking about it need not any longer.
    if (ride.phase === "asks" && ride.driver !== null) this.out.send(ride.driver, { t: "rode", role: "driver", how: "none", fare: 0, verdict: null });
    const [rider, driver] = [this.guests.get(ride.rider), ride.phase === "asks" ? undefined : this.guests.get(ride.driver ?? 0)];
    for (const one of [rider, driver]) if (one?.ride === ride) one.ride = null;
    const put = ride.paid[0];
    const words = put ? this.out.verdict(ride.deal, how === "done" && ride.paid[1] ? (driver?.who ?? null) : null).catch(() => null) : Promise.resolve(null);
    void words.then((verdict) => {
      const fare = put ? ride.fare : 0;
      if (rider) this.out.send(rider.id, { t: "rode", role: "rider", how, fare, verdict: verdict?.to ? null : verdict });
      if (driver) this.out.send(driver.id, { t: "rode", role: "driver", how, fare: how === "done" ? fare : 0, verdict: verdict?.to ? verdict : null });
    });
  }
}
