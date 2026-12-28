// The town as the server sees it: who is there, who asked whom, and who won. Plain logic without
// a network or a clock of its own, so that tests can play through it.
import { townHours } from "../../src/game/clock.ts";
import { type CourseName, COURSES, isRaceNight, LAST_CHANCE, LIGHTS, LONGEST, MOST_WAITING, NOTICE, PATIENT, PAYS, REACH, TOO_FAST } from "../../src/online/course.ts";
import { type At, CALM, CLOSE, type FromPlayer, type FromServer, IN_CAR, type Look, MOST, type Note, ON_FOOT, type Person, type PrizeWords, type VerdictWords, type Why } from "../../src/online/protocol.ts";
import type { Proof } from "../../src/online/number.ts";
import { type Ride, Rides, type Traveller } from "./rides.ts";
import { RACE_PRIZE } from "../../src/online/rewards.ts";

interface Guest extends Traveller {
  id: number;
  name: number;
  look: Look;
  at: At;
  moved: boolean;
  /** Moved since everybody was told. */
  strayed: boolean;
  who: string | null;
  race: Race | null;
  ride: Ride | null;
  mic: boolean;
  /** When everybody last heard of their looks and their microphone, and whether there is something newer. */
  shown: { look: number; mic: number };
  stale: { look: boolean; mic: boolean };
  /** Voices they set up in this second. */
  voices: [second: number, count: number];
  /** Whom they asked last, and when. */
  asked: { to: number; at: number; stake: number } | null;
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
  /** Their stake is with the contract, as they say. The contract knows better, and pays nothing without it. */
  paid: boolean;
}
interface Race {
  course: CourseName;
  /** `pays`: the stakes are being put aside. `waits`: for the streets. `called`: everybody knows, they start soon. */
  phase: "pays" | "waits" | "called" | "on";
  /** The phase of the stakes ends then. */
  until: number;
  /** Whole coins of each. */
  stake: number;
  deal: string;
  /** When the first stake was asked for. The contract counts from when it came, and this server only hears of that. */
  opened: number | null;
  start: number;
  both: [Racer, Racer];
  /** When the first came home. */
  first: number | null;
  /** One of them is not coming any more. */
  broken: boolean;
  /** Who left after the start. */
  left: number | null;
}

/** An invitation stands this long, and another one needs this long, in milliseconds. */
export const PATIENCE = 20_000;
const AGAIN = 3_000;
const HUSH = 900;
/** Everybody hears of somebody's new clothes and of their microphone no more often than this. The last word counts. */
const NEWS = 1_000;
/** Between two messages, and between two calls. */
const [WRITES, RINGS] = [600, 3_000];

export interface Outside {
  send(id: number, message: FromServer): void;
  /** Makes out a prize that the contract accepts, or null where there is no key. */
  prize(who: string, race: number, coins: number): Promise<PrizeWords | null>;
  /** Says who gets the stakes, or with null that both get theirs back. */
  verdict(deal: string, to: string | null): Promise<VerdictWords | null>;
  /** Something nobody can guess, new for everybody. */
  nonce(): string;
  proven(proof: Proof, nonce: string): Promise<boolean>;
}

export class Room {
  private guests = new Map<number, Guest>();
  private races = new Set<Race>();
  /** Who has the closed streets, and who comes next. */
  private arena: Race | null = null;
  private line: Race[] = [];
  private next = 1;
  private beats = 0;
  private out: Outside;
  private rides: Rides;
  constructor(out: Outside) {
    this.out = out;
    this.rides = new Rides(out, this.guests);
  }

  get size() {
    return this.guests.size;
  }
  private tell(message: FromServer, except = 0) {
    for (const id of this.guests.keys()) if (id !== except) this.out.send(id, message);
  }
  private person = ({ id, name, look, at, race, phone, mic }: Guest): Person => ({ id, name, look, at, racing: race !== null, phone, mic });

  /** A number for a new connection. They are in town once they said hello. */
  number = () => this.next++;

  hear(id: number, message: FromPlayer, now: number) {
    const me = this.guests.get(id);
    if (message.t === "hello") {
      if (me) return;
      if (this.guests.size >= MOST) return this.out.send(id, { t: "full" });
      const guest: Guest = { id, name: message.name, look: message.look, at: message.at, moved: false, strayed: false, who: message.who ?? null, race: null, asked: null, said: 0, nonce: this.out.nonce(), phone: null, wrote: 0, rang: 0, duty: false, ride: null, mic: false, shown: { look: 0, mic: 0 }, stale: { look: false, mic: false }, voices: [0, 0] };
      this.out.send(id, { t: "hi", you: id, people: [...this.guests.values()].map(this.person), nonce: guest.nonce, now });
      if (this.arena) this.out.send(id, this.arenaNow(now));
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
        me.stale.look = true;
        return this.show(me, now);
      case "say":
        if (now - me.said < HUSH) return;
        me.said = now;
        return this.tell({ t: "say", id, line: message.line }, id);
      case "ask":
        return this.ask(me, message.to, message.stake, now);
      case "paid":
        return void (this.rides.paid(me, message.deal, now) || this.paid(me, message.deal, now));
      case "duty":
        me.duty = message.on && me.who !== null;
        if (!me.duty) this.rides.drop(me, now);
        return;
      case "hail":
        return this.rides.hail(me, message.from, message.to, now);
      case "job":
        return this.rides.answer(me, message.from, message.yes, now);
      case "aboard":
        return this.rides.aboard(me, message.on, now);
      case "drop":
        return this.rides.leave(me, now);
      case "mic":
        // Guests may look around, but nobody hears them.
        if (me.mic === message.on || !me.who) return;
        me.mic = message.on;
        me.stale.mic = true;
        return this.show(me, now);
      case "voice":
        return this.voice(me, message, now);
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

  // ---- Voices of the street ----

  /** Only between two who both opened their microphone, and stand close to each other. */
  private voice(me: Guest, { to, step, sdp }: Extract<FromPlayer, { t: "voice" }>, now: number) {
    const other = this.guests.get(to);
    if (!other || other === me) return;
    const second = Math.floor(now / 1000);
    me.voices = me.voices[0] === second ? [second, me.voices[1] + 1] : [second, 1];
    if (me.voices[1] > 10) return;
    if (step !== "bye" && (!me.mic || !other.mic || Math.hypot(me.at[0] - other.at[0], me.at[1] - other.at[1]) > 45)) return;
    this.out.send(to, { t: "voice", from: me.id, step, ...(sdp !== undefined && { sdp }) });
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
    this.rides.leave(me, now);
    me.duty = false;
    this.rides.drop(me, now);
    this.guests.delete(id);
    this.tell({ t: "out", id });
    // Whoever they asked need not think about it any longer, and whoever asked them hears of it.
    if (me.asked) this.out.send(me.asked.to, { t: "no", from: id, why: "gone" });
    for (const other of this.guests.values()) if (other.asked?.to === id) this.refuse(other, id, "gone");
  }

  /** Tells everybody what is new about somebody, if the last time is long enough ago. The rest follows with the beat. */
  private show(me: Guest, now: number) {
    for (const what of ["look", "mic"] as const) {
      if (!me.stale[what] || now - me.shown[what] < NEWS) continue;
      me.stale[what] = false;
      me.shown[what] = now;
      this.tell(what === "look" ? { t: "look", id: me.id, look: me.look } : { t: "mic", id: me.id, on: me.mic }, me.id);
    }
  }
  /** Every BEAT: where everybody is who moved, and what ran out of time. */
  beat(now: number) {
    // Whoever is close is told of every time, everybody else once in a while: enough for the map.
    const calm = ++this.beats % CALM === 0;
    const moved = [...this.guests.values()].filter((g) => g.moved || (calm && g.strayed));
    for (const guest of this.guests.values()) {
      const near = moved.filter((g) => g !== guest && (calm || g.race !== null || Math.hypot(g.at[0] - guest.at[0], g.at[1] - guest.at[1]) < CLOSE));
      if (near.length) this.out.send(guest.id, { t: "s", all: near.map((g): [number, ...At] => [g.id, ...g.at]) });
    }
    this.rides.beat(now);
    for (const guest of this.guests.values()) {
      guest.strayed = calm ? false : guest.strayed || guest.moved;
      guest.moved = false;
      this.show(guest, now);
      if (guest.asked && now - guest.asked.at > PATIENCE) {
        this.out.send(guest.asked.to, { t: "no", from: guest.id, why: "late" });
        this.refuse(guest, guest.asked.to, "late");
      }
    }
    // The contract holds stakes for 20 minutes only. Whoever could not be home by then does not start.
    for (const race of [...this.races]) if (race.phase === "waits" && race.opened !== null && now > race.opened + PATIENT) {
      race.broken = true;
      this.close(race, now);
    }
    for (const race of [...this.races]) if (race.phase === "pays" && now > race.until) {
      race.broken = true;
      this.close(race, now);
    }
    if (this.arena?.phase === "called" && now >= this.arena.start - LIGHTS) this.go(this.arena, now);
    for (const race of [...this.races]) if (race.phase === "on" && (now > race.start + LONGEST * 1000 || (race.first !== null && now > race.first + LAST_CHANCE * 1000))) this.close(race, now);
  }

  // ---- Asking ----

  private refuse(asker: Guest, by: number, why: Why) {
    if (why !== "soon") asker.asked = null;
    this.out.send(asker.id, { t: "no", from: by, why });
  }
  private ask(me: Guest, to: number, stake: number, now: number) {
    const other = this.guests.get(to);
    if (me.race || me.ride || to === me.id) return;
    if (!other) return this.refuse(me, to, "gone");
    if (me.asked) return this.refuse(me, to, "soon");
    const night = isRaceNight(townHours(now) % 24);
    if (stake && !night) return this.refuse(me, to, "day");
    if (stake && (!me.who || !other.who || me.who === other.who)) return this.refuse(me, to, "guest");
    if (night && this.line.length >= MOST_WAITING) return this.refuse(me, to, "line");
    // Whoever is asked by the one they asked themselves has their answer.
    if (other.asked?.to === me.id && other.asked.stake === stake) return this.answer(me, to, true, now);
    if (other.race || other.ride) return this.refuse(me, to, "busy");
    if ([...this.guests.values()].some((g) => g.asked?.to === to && now - g.asked.at < AGAIN)) return this.refuse(me, to, "busy");
    me.asked = { to, at: now, stake };
    this.out.send(to, { t: "ask", from: me.id, stake });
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
    const { stake } = asker.asked;
    asker.asked = me.asked = null;
    const night = isRaceNight(townHours(now) % 24);
    const course = night ? "night" : "day";
    const racer = ({ id, who }: Guest): Racer => ({ id, who, gate: 0, passed: now + LIGHTS, last: { ...COURSES[course].grid, at: now + LIGHTS }, seconds: null, paid: false });
    const race: Race = { course, phase: "waits", until: now + PAYS, stake, deal: String(now * 1000 + (asker.id % 1000)), opened: null, start: Infinity, both: [racer(asker), racer(me)], first: null, broken: false, left: null };
    asker.race = me.race = race;
    this.races.add(race);
    if (!night) {
      race.start = now + LIGHTS;
      return this.go(race, now);
    }
    // At the end of the night a stake may still be put aside, and the race is driven all the same.
    if (!stake) return this.lineUp(race, now);
    race.phase = "pays";
    race.opened = now;
    this.bill(race, 0, now);
  }

  // ---- The night ----

  /** Asks one of them for the stake. The second one's turn comes when the first one's is there. */
  private bill(race: Race, i: 0 | 1, now: number) {
    race.until = now + PAYS;
    race.both.forEach(({ id }, k) => {
      const other = race.both[1 - k]!;
      if (k === i) this.out.send(id, { t: "stake", deal: race.deal, stake: race.stake, other: other.id, who: other.who!, first: i === 0, left: PAYS });
    });
  }
  private paid(me: Guest, deal: string, now: number) {
    const { race } = me;
    if (race?.phase !== "pays" || race.deal !== deal) return;
    const i = race.both[0].id === me.id ? 0 : 1;
    if (i === 1 && !race.both[0].paid) return;
    race.both[i].paid = true;
    if (i === 0) return this.bill(race, 1, now);
    this.lineUp(race, now);
  }
  private lineUp(race: Race, now: number) {
    race.phase = "waits";
    this.line.push(race);
    this.callNext(now);
    this.sayLine();
  }
  /** The streets are free: whoever waited longest is called, and everybody hears of it. */
  private callNext(now: number) {
    if (this.arena) return;
    const race = this.line.shift();
    if (!race) return;
    this.arena = race;
    race.phase = "called";
    race.start = now + NOTICE;
    this.tell(this.arenaNow(now));
  }
  private sayLine() {
    this.line.forEach((race, i) => race.both.forEach(({ id }) => this.out.send(id, { t: "line", before: i + 1 })));
  }
  private arenaNow(now: number): FromServer {
    const { arena } = this;
    return { t: "arena", race: arena && { a: arena.both[0].id, b: arena.both[1].id, stake: arena.stake, wait: arena.start - now } };
  }
  /** Both to the line. */
  private go(race: Race, now: number) {
    race.phase = "on";
    race.both.forEach((own, i) => {
      own.passed = race.start;
      own.last = { ...COURSES[race.course].grid, at: race.start };
      this.out.send(own.id, { t: "race", other: race.both[1 - i]!.id, slot: i as 0 | 1, wait: race.start - now, course: race.course });
    });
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
    const { gates } = COURSES[race.course];
    const gate = gates[own.gate];
    if (!gate || how === ON_FOOT || Math.hypot(x - gate.x, z - gate.z) > REACH) return;
    if (how !== IN_CAR || now - own.passed < gate.least * 1000) return;
    own.gate++;
    own.passed = now;
    this.tell({ t: "gate", id: me.id, gate: own.gate });
    if (own.gate < gates.length) return;
    own.seconds = (now - race.start) / 1000;
    race.first ??= now;
    if (race.both.every((r) => r.seconds !== null || !this.guests.has(r.id)) || race.broken) this.close(race, now);
  }

  private giveUp(me: Guest, now: number) {
    const { race } = me;
    if (!race) return;
    // Before the lights nobody has lost anything. After them, whoever leaves has: or the slower one would always leave.
    race.broken = true;
    const [own, other] = race.both[0].id === me.id ? race.both : [race.both[1], race.both[0]];
    if (now >= race.start && own.seconds === null) race.left ??= me.id;
    // Nobody wins against an empty street: that would be too easy to arrange.
    if (own.seconds === null || other.seconds !== null || now < race.start || race.stake) return this.close(race, now);
    // Home already: only the other one still drives.
    me.race = null;
    this.out.send(me.id, { t: "end", how: "over", seconds: own.seconds, other: other.id, prize: null, note: "left", stake: 0, verdict: null });
  }

  /** Who gets the stakes: the faster of the two, or whoever is still there. Nobody when it never started, or nobody came home. */
  private winnerOf({ both: [a, b], left }: Race): Racer | null {
    if (left !== null) return left === a.id ? b : a;
    if (a.seconds === null && b.seconds === null) return null;
    const [first, second] = [a.seconds ?? Infinity, b.seconds ?? Infinity];
    return first === second ? null : first < second ? a : b;
  }
  private close(race: Race, now: number) {
    if (!this.races.delete(race)) return;
    this.line = this.line.filter((one) => one !== race);
    if (this.arena === race) {
      this.arena = null;
      this.callNext(now);
      if (!this.arena) this.tell({ t: "arena", race: null });
    }
    this.sayLine();
    const [a, b] = race.both;
    const times = [a.seconds ?? Infinity, b.seconds ?? Infinity] as const;
    const same = a.who !== null && a.who === b.who;
    const winner = this.winnerOf(race);
    // Nothing was put aside, or it goes to the winner, or back to both.
    const verdict = race.stake && a.paid ? this.out.verdict(race.deal, b.paid && winner ? winner.who : null).catch(() => null) : Promise.resolve(null);
    race.both.forEach((own, i) => {
      const guest = this.guests.get(own.id);
      if (guest?.race !== race) return;
      guest.race = null;
      const other = race.both[1 - i]!;
      const how = race.stake && winner ? (winner === own ? "won" : "lost") : own.seconds === null ? (race.broken ? "over" : "lost") : own.seconds <= times[1 - i]! ? "won" : "lost";
      // Two who were there from the first metre to the last: anything else pays nothing.
      const met = other.gate > 0 && other.id !== own.id;
      const note: Note | null = own.seconds === null ? (race.broken ? "left" : "slow") : race.broken || !met ? "left" : same ? "same" : !own.who ? "guest" : null;
      const settled = a.paid ? race.stake : 0;
      if (note && !settled) return this.out.send(own.id, { t: "end", how, seconds: own.seconds, other: other.id, prize: null, note, stake: 0, verdict: null });
      const prize = note ? Promise.resolve(null) : this.out.prize(own.who!, race.start, how === "won" ? RACE_PRIZE.won : RACE_PRIZE.lost).catch(() => null);
      // Whoever lost hears of it, but has nothing to fetch.
      void Promise.all([prize, verdict]).then(([prize, words]) => this.out.send(own.id, { t: "end", how, seconds: own.seconds, other: other.id, prize, note, stake: settled, verdict: words && (words.to === null ? own.paid : words.to === own.who) ? words : null }));
    });
  }
}
