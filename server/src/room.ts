// The town as the server sees it: who is there, who asked whom, and who won. Plain logic without
// a network or a clock of its own, so that tests can play through it.
import { GATES, GRID, LAST_CHANCE, LIGHTS, LONGEST, REACH, TOO_FAST } from "../../src/online/course.ts";
import { type At, type FromPlayer, type FromServer, IN_CAR, type Look, MOST, type Note, ON_FOOT, type Person, type PrizeWords } from "../../src/online/protocol.ts";
import type { Proof } from "../../src/online/number.ts";
import { RACE_PRIZE } from "../../src/online/rewards.ts";

interface Guest {
  id: number;
  name: number;
  look: Look;
  at: At;
  moved: boolean;
  who: string | null;
  race: Race | null;
  /** Whom they asked last, and when. */
  asked: { to: number; at: number } | null;
  said: number;
  /** What they prove their number with, and the address once they did. */
  nonce: string;
  phone: string | null;
  wrote: number;
  rang: number;
}
interface Racer {
  id: number;
  who: string | null;
  gate: number;
  /** When they passed the last gate. */
  passed: number;
  /** Where they were when, to tell driving from jumping. */
  last: { x: number; z: number; at: number };
  seconds: number | null;
}
interface Race {
  start: number;
  both: [Racer, Racer];
  /** When the first came home. */
  first: number | null;
  /** One of them is not coming any more. */
  broken: boolean;
}

/** An invitation stands this long, and another one needs this long, in milliseconds. */
export const PATIENCE = 20_000;
const AGAIN = 3_000;
const HUSH = 900;
/** Between two messages, and between two calls. */
const [WRITES, RINGS] = [600, 3_000];

export interface Outside {
  send(id: number, message: FromServer): void;
  /** Makes out a prize that the contract accepts, or null where there is no key. */
  prize(who: string, race: number, coins: number): Promise<PrizeWords | null>;
  /** Something nobody can guess, new for everybody. */
  nonce(): string;
  proven(proof: Proof, nonce: string): Promise<boolean>;
}

export class Room {
  private guests = new Map<number, Guest>();
  private races = new Set<Race>();
  private next = 1;
  private out: Outside;
  constructor(out: Outside) {
    this.out = out;
  }

  get size() {
    return this.guests.size;
  }
  private tell(message: FromServer, except = 0) {
    for (const id of this.guests.keys()) if (id !== except) this.out.send(id, message);
  }
  private person = ({ id, name, look, at, race, phone }: Guest): Person => ({ id, name, look, at, racing: race !== null, phone });

  /** A number for a new connection. They are in town once they said hello. */
  number = () => this.next++;

  hear(id: number, message: FromPlayer, now: number) {
    const me = this.guests.get(id);
    if (message.t === "hello") {
      if (me) return;
      if (this.guests.size >= MOST) return this.out.send(id, { t: "full" });
      const guest: Guest = { id, name: message.name, look: message.look, at: message.at, moved: false, who: message.who ?? null, race: null, asked: null, said: 0, nonce: this.out.nonce(), phone: null, wrote: 0, rang: 0 };
      this.out.send(id, { t: "hi", you: id, people: [...this.guests.values()].map(this.person), nonce: guest.nonce });
      this.guests.set(id, guest);
      return this.tell({ t: "in", person: this.person(guest) }, id);
    }
    if (!me) return;
    switch (message.t) {
      case "at":
        me.at = message.at;
        me.moved = true;
        return this.drove(me, now);
      case "look":
        me.look = message.look;
        return this.tell({ t: "look", id, look: message.look }, id);
      case "say":
        if (now - me.said < HUSH) return;
        me.said = now;
        return this.tell({ t: "say", id, line: message.line }, id);
      case "ask":
        return this.ask(me, message.to, now);
      case "answer":
        return this.answer(me, message.to, message.yes, now);
      case "quit":
        return this.giveUp(me, now);
      case "phone":
        return this.switchOn(me, message);
      case "text": {
        const to = me.phone && now - me.wrote >= WRITES ? this.reached(message.to) : undefined;
        if (to) this.out.send(to.id, { t: "text", from: me.phone!, name: me.name, text: message.text });
        if (to) me.wrote = now;
        return this.out.send(id, { t: "sent", ref: message.ref, ok: Boolean(to) });
      }
      case "call": {
        const { call, step, sdp } = message;
        const ring = step === "ring";
        const to = me.phone && !(ring && now - me.rang < RINGS) ? this.reached(message.to) : undefined;
        if (ring && to) me.rang = now;
        if (to) return this.out.send(to.id, { t: "call", from: me.phone!, name: me.name, call, step, ...(sdp !== undefined && { sdp }) });
        return this.out.send(id, { t: "call", from: message.to, name: 0, call, step: "gone" });
      }
    }
  }

  // ---- Phones ----

  private reached = (who: string) => [...this.guests.values()].find((g) => g.phone === who);
  private switchOn(me: Guest, proof: Proof) {
    if (me.phone) return;
    const done = (good: boolean) => {
      // They may have left meanwhile.
      if (this.guests.get(me.id) !== me) return;
      if (!good) return this.out.send(me.id, { t: "phone", id: me.id, who: null });
      // The same person in another window: the newest one has the phone.
      for (const other of this.guests.values()) {
        if (other.phone !== proof.who) continue;
        other.phone = null;
        this.tell({ t: "phone", id: other.id, who: null });
      }
      me.phone = proof.who;
      this.tell({ t: "phone", id: me.id, who: proof.who });
    };
    void this.out.proven(proof, me.nonce).then(done, () => done(false));
  }

  leave(id: number, now: number) {
    const me = this.guests.get(id);
    if (!me) return;
    this.giveUp(me, now);
    this.guests.delete(id);
    this.tell({ t: "out", id });
    // Whoever they asked need not think about it any longer, and whoever asked them hears of it.
    if (me.asked) this.out.send(me.asked.to, { t: "no", from: id, why: "gone" });
    for (const other of this.guests.values()) if (other.asked?.to === id) this.refuse(other, id, "gone");
  }

  /** Every BEAT: where everybody is who moved, and what ran out of time. */
  beat(now: number) {
    const all = [...this.guests.values()].filter((g) => g.moved).map((g): [number, ...At] => [g.id, ...g.at]);
    for (const guest of this.guests.values()) {
      const others = all.filter(([id]) => id !== guest.id);
      if (others.length) this.out.send(guest.id, { t: "s", all: others });
    }
    for (const guest of this.guests.values()) {
      guest.moved = false;
      if (guest.asked && now - guest.asked.at > PATIENCE) {
        this.out.send(guest.asked.to, { t: "no", from: guest.id, why: "late" });
        this.refuse(guest, guest.asked.to, "late");
      }
    }
    for (const race of [...this.races]) if (now > race.start + LONGEST * 1000 || (race.first !== null && now > race.first + LAST_CHANCE * 1000)) this.close(race);
  }

  // ---- Asking ----

  private refuse(asker: Guest, by: number, why: "no" | "gone" | "busy" | "late" | "soon") {
    if (why !== "soon") asker.asked = null;
    this.out.send(asker.id, { t: "no", from: by, why });
  }
  private ask(me: Guest, to: number, now: number) {
    const other = this.guests.get(to);
    if (me.race || to === me.id) return;
    if (!other) return this.refuse(me, to, "gone");
    if (me.asked) return this.refuse(me, to, "soon");
    // Whoever is asked by the one they asked themselves has their answer.
    if (other.asked?.to === me.id) return this.answer(me, to, true, now);
    if (other.race) return this.refuse(me, to, "busy");
    if ([...this.guests.values()].some((g) => g.asked?.to === to && now - g.asked.at < AGAIN)) return this.refuse(me, to, "busy");
    me.asked = { to, at: now };
    this.out.send(to, { t: "ask", from: me.id });
  }
  private answer(me: Guest, from: number, yes: boolean, now: number) {
    const asker = this.guests.get(from);
    if (asker?.asked?.to !== me.id) return;
    if (!yes) return this.refuse(asker, me.id, "no");
    if (me.race || asker.race) return this.refuse(asker, me.id, "busy");
    // Other plans of either of them are off.
    for (const guest of this.guests.values()) {
      if (guest === asker || guest === me || !guest.asked || (guest.asked.to !== asker.id && guest.asked.to !== me.id)) continue;
      this.refuse(guest, guest.asked.to, "busy");
    }
    if (me.asked) this.out.send(me.asked.to, { t: "no", from: me.id, why: "gone" });
    asker.asked = me.asked = null;
    const racer = ({ id, who }: Guest): Racer => ({ id, who, gate: 0, passed: now + LIGHTS, last: { ...GRID, at: now + LIGHTS }, seconds: null });
    const race: Race = { start: now + LIGHTS, both: [racer(asker), racer(me)], first: null, broken: false };
    asker.race = me.race = race;
    this.races.add(race);
    this.out.send(asker.id, { t: "race", other: me.id, slot: 0, wait: LIGHTS });
    this.out.send(me.id, { t: "race", other: asker.id, slot: 1, wait: LIGHTS });
  }

  // ---- Racing ----

  private drove(me: Guest, now: number) {
    const { race } = me;
    if (!race || now < race.start) return;
    const own = race.both.find((r) => r.id === me.id)!;
    if (own.seconds !== null) return;
    const [x, z, , how] = me.at;
    const since = (now - own.last.at) / 1000;
    // Late messages come in a bunch, so this looks at a second or more at a time.
    if (since >= 1) {
      // The first seconds are for getting to the line; after that nobody jumps, and nobody walks.
      const far = Math.hypot(x - own.last.x, z - own.last.z);
      if (far > TOO_FAST * since + 30) return this.giveUp(me, now);
      own.last = { x, z, at: now };
    }
    const gate = GATES[own.gate];
    if (!gate || how === ON_FOOT || Math.hypot(x - gate.x, z - gate.z) > REACH) return;
    if (how !== IN_CAR || now - own.passed < gate.least * 1000) return;
    own.gate++;
    own.passed = now;
    this.tell({ t: "gate", id: me.id, gate: own.gate });
    if (own.gate < GATES.length) return;
    own.seconds = (now - race.start) / 1000;
    race.first ??= now;
    if (race.both.every((r) => r.seconds !== null || !this.guests.has(r.id)) || race.broken) this.close(race);
  }

  private giveUp(me: Guest, now: number) {
    const { race } = me;
    if (!race) return;
    me.race = null;
    race.broken = true;
    const [own, other] = race.both[0].id === me.id ? race.both : [race.both[1], race.both[0]];
    this.out.send(me.id, { t: "end", how: "over", seconds: own.seconds, other: other.id, prize: null, note: "left" });
    // Nobody wins against an empty street: that would be too easy to arrange.
    if (own.seconds === null || other.seconds !== null || now < race.start) this.close(race);
  }

  private close(race: Race) {
    if (!this.races.delete(race)) return;
    const [a, b] = race.both;
    const times = [a.seconds ?? Infinity, b.seconds ?? Infinity] as const;
    const same = a.who !== null && a.who === b.who;
    race.both.forEach((own, i) => {
      const guest = this.guests.get(own.id);
      if (guest?.race !== race) return;
      guest.race = null;
      const other = race.both[1 - i]!;
      const how = own.seconds === null ? (race.broken ? "over" : "lost") : own.seconds <= times[1 - i]! ? "won" : "lost";
      // Two who were there from the first metre to the last: anything else pays nothing.
      const met = other.gate > 0 && other.id !== own.id;
      const note: Note | null = own.seconds === null ? (race.broken ? "left" : "slow") : race.broken || !met ? "left" : same ? "same" : !own.who ? "guest" : null;
      const end = (prize: PrizeWords | null) => this.out.send(own.id, { t: "end", how, seconds: own.seconds, other: other.id, prize, note });
      if (note) return end(null);
      void this.out.prize(own.who!, race.start, how === "won" ? RACE_PRIZE.won : RACE_PRIZE.lost).then(end, () => end(null));
    });
  }
}
