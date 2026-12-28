import { Keypair, StrKey } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { PHOTO_HOUSES } from "../src/game/photo-houses.ts";
import { FINISH, raceGates, raceTrack } from "../src/missions/run.ts";
import { MISSION_BITS } from "../src/missions/engine.ts";
import { GATES, GRID, LIGHTS, LONGEST, NIGHT_GATES, NIGHT_GRID, NOTICE, PATIENT, PAYS, REACH } from "../src/online/course.ts";
import { HOUR_SECONDS, TOWN_BEGAN } from "../src/game/clock.ts";
import { nightTrack, sideStreets, STAND, toCircuit } from "../src/online/circuit.ts";
import { roadDistance } from "../src/game/layout.ts";
import { AREAS, HOMES } from "../src/online/homes.ts";
import { MOST_NAMES, nameOf } from "../src/online/names.ts";
import { fareOf, JOB_LEFT, SWIFT } from "../src/online/rides.ts";
import { type At, CALM, type FromPlayer, type FromServer, IN_CAR, type Look, MOST, ON_BIKE, ON_FOOT, parseFromPlayer, VERSION } from "../src/online/protocol.ts";
import { grantHash, numberOf, proves, showNumber, toHex } from "../src/online/number.ts";
import { makeGrant, parseKept, proofOf } from "../src/online/identity.ts";
import { lookUp, parseBook } from "../src/online/phonebook.ts";
import { keySigner } from "../src/chain/signer.ts";
import { REWARDS, START_COINS } from "../src/online/rewards.ts";
import { makePrize, raceWords, refereeKey, seedOf } from "../server/src/prize.ts";
import { PATIENCE, Room } from "../server/src/room.ts";
import { netOf, sourceOf } from "../server/src/source.ts";

const LOOK: Look = { woman: false, bike: 23, car: 29, paint: null, top: null, bottom: null };
const at = (x: number, z: number, how: At[3] = IN_CAR): At => [x, z, 0, how, 0, 0, 0];
const [ANNA, BUDI] = [Keypair.random().publicKey(), Keypair.random().publicKey()];

/** A town on paper: what each player was told, and a clock that only moves when asked. */
function town(night = false) {
  const heard = new Map<number, FromServer[]>();
  const paid: { who: string; coins: number }[] = [];
  const told_: { deal: string; to: string | null }[] = [];
  const room = new Room({
    send: (id, message) => void heard.set(id, [...(heard.get(id) ?? []), message]),
    prize: async (who, race, coins) => (paid.push({ who, coins }), { contract: "C", race, coins, signature: "" }),
    verdict: async (deal, to) => (told_.push({ deal, to }), { contract: "C", deal, to, signature: "" }),
    nonce: () => "ab".repeat(16),
    proven: async ({ sign }) => sign === "11".repeat(64),
  });
  // Noon in town, or an hour before midnight.
  let now = TOWN_BEGAN + (night ? 23 : 12) * HOUR_SECONDS * 1000;
  const own = {
    room, paid, verdicts: told_,
    wait: (ms: number) => void (now += ms),
    join(who?: string, x = 0) {
      const id = room.number();
      room.hear(id, { t: "hello", v: VERSION, name: id, look: LOOK, at: at(x, 0), ...(who && { who }) }, now);
      return id;
    },
    say: (id: number, message: FromPlayer) => room.hear(id, message, now),
    leave: (id: number) => room.leave(id, now),
    beat: () => room.beat(now),
    /** What this player was told of one kind, oldest first. */
    told: <T extends FromServer["t"]>(id: number, t: T) => (heard.get(id) ?? []).filter((m): m is Extract<FromServer, { t: T }> => m.t === t),
    /** Both said yes. */
    pair(a = ANNA as string | undefined, b = BUDI as string | undefined) {
      const two = [own.join(a), own.join(b)] as [number, number];
      own.say(two[0], { t: "ask", to: two[1], stake: 0 });
      own.say(two[1], { t: "answer", to: two[0], yes: true });
      return two;
    },
    /** Drives on to the next gate, reporting on the way like the game does. */
    drive(id: number, gate: number, seconds: number, how: At[3] = IN_CAR) {
      const [from, to] = [gate ? GATES[gate - 1]! : GRID, GATES[gate]!];
      for (let s = 1; s <= seconds; s++) {
        now += 1000;
        const u = s / seconds;
        own.say(id, { t: "at", at: at(from.x + (to.x - from.x) * u, from.z + (to.z - from.z) * u, how) });
      }
    },
  };
  return own;
}

describe("who is in town", () => {
  it("tells newcomers who is there, and the others who came and went", () => {
    const t = town();
    const [a, b] = [t.join(ANNA), t.join()];
    expect(t.told(b, "hi")[0]!.people.map((p) => p.id)).toEqual([a]);
    expect(t.told(a, "in")[0]!.person.id).toBe(b);
    // Nobody hears an address.
    expect(JSON.stringify([t.told(b, "hi"), t.told(a, "in")])).not.toContain(ANNA);
    t.leave(b);
    expect(t.told(a, "out")).toEqual([{ t: "out", id: b }]);
  });

  it("passes on only who moved, and nobody their own steps", () => {
    const t = town();
    const [a, b] = [t.join(), t.join()];
    t.say(a, { t: "at", at: at(5, 6, ON_FOOT) });
    t.beat();
    t.beat();
    expect(t.told(b, "s")).toEqual([{ t: "s", all: [[a, 5, 6, 0, ON_FOOT, 0, 0, 0]] }]);
    expect(t.told(a, "s")).toEqual([]);
  });

  it("closes the gates when the town is full", () => {
    const t = town();
    for (let i = 0; i < MOST; i++) t.join();
    expect(t.told(t.join(), "full")).toHaveLength(1);
    expect(t.room.size).toBe(MOST);
  });

  it("passes on new clothes and microphones no more than once in a second, and the last word counts", () => {
    const t = town();
    const [me, other] = [t.join(ANNA), t.join(BUDI)];
    for (let i = 0; i < 9; i++) {
      t.say(me, { t: "look", look: { ...LOOK, top: [i, i, i] as never } });
      t.say(me, { t: "mic", on: i % 2 === 0 });
    }
    expect([t.told(other, "look").length, t.told(other, "mic").length]).toEqual([1, 1]);
    t.wait(1100);
    t.beat();
    expect(t.told(other, "look")).toHaveLength(2);
    expect(t.told(other, "look")[1]!.look.top).toEqual([8, 8, 8]);
    expect(t.told(other, "mic").at(-1)!.on).toBe(true);
    t.beat();
    expect(t.told(other, "look")).toHaveLength(2);
  });
  it("listens only to what it understands", () => {
    const hello = { t: "hello", v: VERSION, name: 3, look: LOOK, at: at(1, 2), who: ANNA };
    expect(parseFromPlayer(JSON.stringify(hello))).toEqual(hello);
    for (const bad of [
      { ...hello, who: "SABC" }, { ...hello, name: MOST_NAMES }, { ...hello, v: 99 }, { ...hello, at: [NaN, 0, 0, 0, 0, 0, 0] },
      { ...hello, look: { ...LOOK, top: [3, 0] } }, { t: "at", at: [1, 2] }, { t: "at", at: at(9e9, 0) }, { t: "say", line: 99 }, { t: "say", line: "hi" }, { t: "?" }, [], 7, null,
    ])
      expect(parseFromPlayer(JSON.stringify(bad))).toBeNull();
    expect(parseFromPlayer("{")).toBeNull();
    expect(parseFromPlayer(new ArrayBuffer(8))).toBeNull();
  });
});

describe("where connections come from", () => {
  it("counts one home as one, however its address is written", () => {
    expect(sourceOf("203.0.113.7")).toBe("203.0.113.7");
    expect(sourceOf("2001:db8:0:1:aaaa::1")).toBe(sourceOf("2001:0db8::1:bbbb:0:0:9"));
    expect(sourceOf("2001:db8::1")).toBe("2001:db8:0:0");
    expect(sourceOf("2001:db8:0:2::1")).not.toBe(sourceOf("2001:db8:0:1::1"));
    expect(netOf(sourceOf("2001:db8:0:2::1")!)).toBe(netOf(sourceOf("2001:db8:0:1::1")!));
    expect(netOf(sourceOf("2001:db8:1:1::1")!)).not.toBe(netOf(sourceOf("2001:db8:0:1::1")!));
    expect(netOf("203.0.113.7")).toBe("203.0.113.7");
    // This computer, while trying things out.
    expect([sourceOf(null), sourceOf("127.0.0.1"), sourceOf("::1")]).toEqual([null, null, null]);
  });
});

describe("asking for a race", () => {
  it("brings both to the line, the one who asked first", () => {
    const t = town();
    const [a, b] = t.pair();
    expect(t.told(b, "ask")).toEqual([{ t: "ask", from: a, stake: 0 }]);
    expect(t.told(a, "race")).toEqual([{ t: "race", other: b, slot: 0, wait: LIGHTS, course: "day" }]);
    expect(t.told(b, "race")).toEqual([{ t: "race", other: a, slot: 1, wait: LIGHTS, course: "day" }]);
  });

  it("says why nothing came of it", () => {
    const t = town();
    const [a, b, c] = [t.join(), t.join(), t.join()];
    const why = () => t.told(a, "no").at(-1)?.why;
    t.say(a, { t: "ask", to: 99, stake: 0 });
    expect(why()).toBe("gone");
    t.say(a, { t: "ask", to: b, stake: 0 });
    t.say(a, { t: "ask", to: c, stake: 0 });
    expect(why()).toBe("soon");
    t.say(b, { t: "answer", to: a, yes: false });
    expect(why()).toBe("no");
    t.say(a, { t: "ask", to: b, stake: 0 });
    t.wait(PATIENCE + 1);
    t.beat();
    expect(why()).toBe("late");
    // Too late to say yes.
    t.say(b, { t: "answer", to: a, yes: true });
    expect(t.told(a, "race")).toEqual([]);
    t.say(a, { t: "ask", to: b, stake: 0 });
    t.leave(b);
    expect(why()).toBe("gone");
  });

  it("takes two who ask each other as a yes, and nobody into two races", () => {
    const t = town();
    const [a, b, c] = [t.join(), t.join(), t.join()];
    t.say(a, { t: "ask", to: b, stake: 0 });
    t.say(b, { t: "ask", to: a, stake: 0 });
    expect(t.told(a, "race")).toHaveLength(1);
    t.say(c, { t: "ask", to: a, stake: 0 });
    expect(t.told(c, "no")[0]!.why).toBe("busy");
  });
});

describe("the race", () => {
  const settle = () => new Promise((done) => setTimeout(done));

  it("pays the first more than the second", async () => {
    const t = town();
    const [a, b] = t.pair();
    t.wait(LIGHTS);
    for (const gate of [0, 1, 2]) {
      t.drive(a, gate, 14);
      if (gate < 2) t.drive(b, gate, 14);
    }
    expect(t.told(a, "end")).toEqual([]);
    t.drive(b, 2, 14);
    await settle();
    expect(t.told(a, "end")[0]).toMatchObject({ how: "won", note: null, prize: { coins: 20 } });
    expect(t.told(b, "end")[0]).toMatchObject({ how: "lost", note: null, prize: { coins: 5 } });
    expect(t.told(a, "end")[0]!.seconds).toBeLessThan(t.told(b, "end")[0]!.seconds!);
    // Free for the next one.
    t.say(a, { t: "ask", to: b, stake: 0 });
    expect(t.told(b, "ask")).toHaveLength(2);
  });

  it("pays nothing to guests, to one person twice, or when somebody left", async () => {
    for (const [one, two, notes] of [[undefined, BUDI, ["guest", null]], [ANNA, ANNA, ["same", "same"]]] as const) {
      const t = town();
      const ids = [t.join(one), t.join(two)] as const;
      t.say(ids[0], { t: "ask", to: ids[1], stake: 0 });
      t.say(ids[1], { t: "answer", to: ids[0], yes: true });
      t.wait(LIGHTS);
      for (const gate of [0, 1, 2]) for (const id of ids) t.drive(id, gate, 14);
      await settle();
      expect(ids.map((id) => t.told(id, "end")[0]!.note)).toEqual(notes);
    }
    const t = town();
    const [a, b] = t.pair();
    t.wait(LIGHTS);
    t.drive(a, 0, 14);
    t.leave(b);
    expect(t.told(a, "end")[0]).toMatchObject({ how: "over", prize: null, note: "left" });
    expect(t.paid).toEqual([]);
  });

  it("does not count gates out of order, on foot, on a motorbike, before the start or by magic", () => {
    const t = town();
    const [a, b] = t.pair();
    t.say(a, { t: "at", at: at(GATES[0]!.x, GATES[0]!.z) });
    t.wait(LIGHTS + 20_000);
    expect(t.told(a, "gate")).toEqual([]);
    t.drive(a, 0, 14, ON_FOOT);
    t.drive(a, 0, 14, ON_BIKE);
    expect(t.told(a, "gate")).toEqual([]);
    // Across the town in one second.
    t.wait(1000);
    t.say(a, { t: "at", at: at(GRID.x, GRID.z) });
    expect(t.told(a, "end")[0]!.note).toBe("left");
    expect(t.told(b, "end")).toHaveLength(1);
  });

  it("ends by itself", () => {
    const t = town();
    const [a] = t.pair();
    t.wait(LIGHTS + LONGEST * 1000 + 1);
    t.beat();
    expect(t.told(a, "end")[0]).toMatchObject({ how: "lost", seconds: null, note: "slow" });
  });

  it("runs along the same streets as the race of the missions", () => {
    const gates = raceGates();
    expect(GATES.map(({ x, z }) => [x, z])).toEqual(gates.map(({ at: p }) => [p.x, p.z]));
    const { path, length } = raceTrack();
    expect(Math.hypot(path.at(0).x - GRID.x, path.at(0).z - GRID.z)).toBeLessThan(0.5);
    expect(GATES.at(-1)).toMatchObject(FINISH);
    // Whoever stays on the track gets through every gate, and no car is as fast as the least time.
    let from = 0;
    for (const gate of GATES) {
      let [best, where] = [Infinity, 0];
      for (let d = from; d < length; d += 4) {
        const p = path.at(d);
        const far = Math.hypot(p.x - gate.x, p.z - gate.z);
        if (far < best) [best, where] = [far, d];
      }
      expect(best).toBeLessThan(REACH - 8);
      expect((where - from) / gate.least).toBeGreaterThan(50);
      from = where;
    }
  });
});

describe("race nights", () => {
  const settle = () => new Promise((done) => setTimeout(done));
  /** Two who put 10 aside, up to the lights. */
  function staked() {
    const t = town(true);
    const [a, b, c] = [t.join(ANNA), t.join(BUDI), t.join()];
    t.say(a, { t: "ask", to: b, stake: 10 });
    t.say(b, { t: "answer", to: a, yes: true });
    const { deal } = t.told(a, "stake")[0]!;
    return { t, a, b, c, deal };
  }
  const start = (t: ReturnType<typeof town>) => (t.wait(NOTICE - LIGHTS), t.beat(), t.wait(LIGHTS));
  function drive(t: ReturnType<typeof town>, id: number, gates: number) {
    for (let g = 0; g < gates; g++) {
      const [from, to] = [g ? NIGHT_GATES[g - 1]! : NIGHT_GRID, NIGHT_GATES[g]!];
      for (let s = 1; s <= 14; s++) t.wait(1000), t.say(id, { t: "at", at: at(from.x + ((to.x - from.x) * s) / 14, from.z + ((to.z - from.z) * s) / 14) });
    }
  }

  it("takes the stakes one after the other, tells everybody, and gives them to the faster one", async () => {
    const { t, a, b, c, deal } = staked();
    expect(t.told(a, "stake")[0]).toMatchObject({ stake: 10, who: BUDI, first: true });
    expect(t.told(b, "stake")).toEqual([]);
    // Not before the first one, and only under the right number.
    t.say(b, { t: "paid", deal });
    t.say(a, { t: "paid", deal: "1" });
    expect(t.told(b, "stake")).toEqual([]);
    t.say(a, { t: "paid", deal });
    expect(t.told(b, "stake")[0]).toMatchObject({ who: ANNA, first: false, deal });
    expect(t.told(c, "arena")).toEqual([]);
    t.say(b, { t: "paid", deal });
    expect(t.told(c, "arena")).toEqual([{ t: "arena", race: { a, b, stake: 10, wait: NOTICE } }]);
    expect(t.told(a, "race")).toEqual([]);
    start(t);
    expect(t.told(a, "race")).toEqual([{ t: "race", other: b, slot: 0, wait: LIGHTS, course: "night" }]);
    drive(t, b, 4);
    drive(t, a, 4);
    await settle();
    expect(t.verdicts).toEqual([{ deal, to: BUDI }]);
    expect(t.told(b, "end")[0]).toMatchObject({ how: "won", stake: 10, verdict: { to: BUDI } });
    expect(t.told(a, "end")[0]).toMatchObject({ how: "lost", stake: 10, verdict: null });
    expect(t.told(c, "arena").at(-1)).toEqual({ t: "arena", race: null });
  });

  it("gives everything back when it never started", async () => {
    const early = staked();
    early.t.wait(PAYS + 1);
    early.t.beat();
    await settle();
    expect(early.t.verdicts).toEqual([]);
    expect(early.t.told(early.a, "end")[0]).toMatchObject({ how: "over", stake: 0 });
    const one = staked();
    one.t.say(one.a, { t: "paid", deal: one.deal });
    one.t.leave(one.b);
    await settle();
    expect(one.t.verdicts).toEqual([{ deal: one.deal, to: null }]);
    expect(one.t.told(one.a, "end")[0]).toMatchObject({ stake: 10, verdict: { to: null } });
    const both = staked();
    for (const id of [both.a, both.b]) both.t.say(id, { t: "paid", deal: both.deal });
    both.t.say(both.a, { t: "quit" });
    await settle();
    expect(both.t.verdicts).toEqual([{ deal: both.deal, to: null }]);
  });

  it("counts leaving after the start as losing, and nobody home as nobody's win", async () => {
    const left = staked();
    for (const id of [left.a, left.b]) left.t.say(id, { t: "paid", deal: left.deal });
    start(left.t);
    left.t.say(left.a, { t: "quit" });
    await settle();
    expect(left.t.verdicts).toEqual([{ deal: left.deal, to: BUDI }]);
    const slow = staked();
    for (const id of [slow.a, slow.b]) slow.t.say(id, { t: "paid", deal: slow.deal });
    start(slow.t);
    slow.t.wait(LONGEST * 1000 + 1);
    slow.t.beat();
    await settle();
    expect(slow.t.verdicts).toEqual([{ deal: slow.deal, to: null }]);
  });

  it("calls a race with stakes off that could not be over before the contract gives them back", async () => {
    const t = town(true);
    // Somebody else has the streets, and nobody of them moves.
    const first = t.pair();
    const [a, b] = [t.join(ANNA), t.join(BUDI)];
    t.say(a, { t: "ask", to: b, stake: 10 });
    t.say(b, { t: "answer", to: a, yes: true });
    const { deal } = t.told(a, "stake")[0]!;
    t.say(a, { t: "paid", deal });
    t.say(b, { t: "paid", deal });
    expect(t.told(a, "line").at(-1)!.before).toBe(1);
    expect(first).toHaveLength(2);
    // In one long step, as if the queue had been that slow.
    t.wait(PATIENT + 1);
    t.beat();
    await new Promise((done) => setTimeout(done));
    expect(t.verdicts).toEqual([{ deal, to: null }]);
    expect(t.told(a, "end")[0]).toMatchObject({ how: "over", stake: 10, verdict: { to: null } });
    expect(PATIENT + NOTICE + LONGEST * 1000).toBeLessThan(1200_000 - 60_000);
  });
  it("lets one pair at a time onto the streets", () => {
    const t = town(true);
    const [a, b] = t.pair();
    const [c, d] = t.pair();
    expect(t.told(c, "line")).toEqual([{ t: "line", before: 1 }]);
    expect(t.told(d, "arena")[0]!.race).toMatchObject({ a, b, stake: 0 });
    const late = t.join();
    // Whoever comes later hears of it at once.
    expect(t.told(late, "arena")).toHaveLength(1);
    t.say(a, { t: "quit" });
    expect(t.told(late, "arena").at(-1)!.race).toMatchObject({ a: c, b: d, wait: NOTICE });
  });

  it("knows no stakes by day, for guests, or between two windows of one person", () => {
    const why = (t: ReturnType<typeof town>, one?: string, two?: string) => {
      const [a, b] = [t.join(one), t.join(two)];
      t.say(a, { t: "ask", to: b, stake: 5 });
      return t.told(a, "no")[0]?.why;
    };
    expect(why(town(), ANNA, BUDI)).toBe("day");
    expect(why(town(true), ANNA)).toBe("guest");
    expect(why(town(true), ANNA, ANNA)).toBe("guest");
    expect(parseFromPlayer(JSON.stringify({ t: "ask", to: 2, stake: 7 }))).toBeNull();
  });

  it("follows streets that can be driven and closed", () => {
    const { path, length } = nightTrack();
    let from = 0;
    for (const gate of NIGHT_GATES) {
      let [best, where] = [Infinity, 0];
      for (let d = from; d <= length; d += 2) {
        const far = Math.hypot(path.at(d).x - gate.x, path.at(d).z - gate.z);
        if (far < best) [best, where] = [far, d];
      }
      expect(best).toBeLessThan(REACH - 8);
      expect((where - from) / gate.least).toBeGreaterThan(50);
      from = where;
    }
    for (let d = 0; d < length; d += 5) expect(roadDistance(path.at(d).x, path.at(d).z)).toBeLessThan(-1);
    expect(sideStreets().length).toBeGreaterThan(10);
    expect(toCircuit(STAND.x, STAND.z)).toBeGreaterThan(0.3);
  });
});

describe("rides between players", () => {
  const settle = () => new Promise((done) => setTimeout(done));
  const [FROM, TO] = [[0, 0], [800, 0]] as const;
  function hailed() {
    const t = town();
    const [rider, near, far] = [t.join(ANNA), t.join(BUDI, 300), t.join(Keypair.random().publicKey(), 900)];
    t.say(near, { t: "duty", on: true });
    t.say(far, { t: "duty", on: true });
    t.say(rider, { t: "hail", from: FROM, to: TO });
    return { t, rider, near, far };
  }
  /** Fare put aside, driver beside the passenger, passenger on the back. */
  function seated() {
    const all = hailed();
    const { t, rider, near } = all;
    t.say(near, { t: "job", from: rider, yes: true });
    const { deal } = t.told(rider, "ride")[0]!;
    t.say(rider, { t: "paid", deal });
    t.say(near, { t: "paid", deal });
    t.say(rider, { t: "aboard", on: true });
    expect(t.told(rider, "ride").at(-1)!.step).toBe("comes");
    t.say(near, { t: "at", at: at(5, 0, ON_BIKE) });
    t.say(rider, { t: "aboard", on: true });
    return { ...all, deal };
  }

  it("asks the nearest driver first, then the next, then nobody", async () => {
    const { t, rider, near, far } = hailed();
    expect(t.told(near, "job")[0]).toMatchObject({ from: rider, pick: FROM, to: TO, fare: fareOf(FROM, TO), left: JOB_LEFT });
    expect(t.told(far, "job")).toEqual([]);
    t.say(near, { t: "job", from: rider, yes: false });
    expect(t.told(far, "job")).toHaveLength(1);
    t.wait(JOB_LEFT + 1);
    t.beat();
    await settle();
    expect(t.told(rider, "rode")).toEqual([{ t: "rode", role: "rider", how: "none", fare: 0, verdict: null }]);
  });

  it("holds the fare until both are at the goal", async () => {
    const { t, rider, near, deal } = seated();
    expect(t.told(rider, "ride").map(({ step, pays }) => [step, pays])).toEqual([["pays", "rider"], ["pays", "driver"], ["comes", null], ["aboard", null]]);
    expect(t.told(near, "ride")[0]).toMatchObject({ role: "driver", who: ANNA, deal });
    t.say(near, { t: "at", at: at(790, 5, ON_BIKE) });
    t.beat();
    await settle();
    // There at once: nobody drives like that.
    expect(t.verdicts).toEqual([]);
    t.wait((800 / SWIFT) * 1000 + 1);
    t.beat();
    await settle();
    expect(t.verdicts).toEqual([{ deal, to: BUDI }]);
    expect(t.told(near, "rode")[0]).toMatchObject({ how: "done", fare: 4, verdict: { to: BUDI } });
    expect(t.told(rider, "rode")[0]).toMatchObject({ how: "done", verdict: null });
  });

  it("gives the fare back when the ride breaks off, but not to whoever hops off at the door", async () => {
    const early = seated();
    early.t.leave(early.near);
    await settle();
    expect(early.t.verdicts).toEqual([{ deal: early.deal, to: null }]);
    expect(early.t.told(early.rider, "rode")[0]).toMatchObject({ how: "off", fare: 4, verdict: { to: null } });
    const late = seated();
    late.t.wait((800 / SWIFT) * 1000 + 1);
    late.t.say(late.near, { t: "at", at: at(650, 0, ON_BIKE) });
    late.t.say(late.rider, { t: "drop" });
    await settle();
    expect(late.t.verdicts).toEqual([{ deal: late.deal, to: BUDI }]);
    const jumped = seated();
    jumped.t.say(jumped.near, { t: "at", at: at(795, 0, ON_BIKE) });
    jumped.t.say(jumped.near, { t: "drop" });
    await settle();
    expect(jumped.t.verdicts).toEqual([{ deal: jumped.deal, to: null }]);
    const unpaid = hailed();
    unpaid.t.say(unpaid.near, { t: "job", from: unpaid.rider, yes: true });
    unpaid.t.wait(PAYS + 1);
    unpaid.t.beat();
    await settle();
    expect(unpaid.t.verdicts).toEqual([]);
    expect(unpaid.t.told(unpaid.near, "rode")[0]!.how).toBe("off");
  });

  it("asks no guests, not oneself, nobody in a race, and only from where one stands", async () => {
    const t = town();
    const [guest, me, twin, away] = [t.join(), t.join(ANNA), t.join(ANNA, 20), t.join(BUDI, 20)];
    for (const id of [guest, twin]) t.say(id, { t: "duty", on: true });
    t.say(me, { t: "hail", from: FROM, to: TO });
    t.say(away, { t: "hail", from: [500, 0], to: TO });
    t.say(guest, { t: "hail", from: FROM, to: TO });
    await settle();
    for (const id of [guest, me, away]) expect(t.told(id, "rode")[0]?.how).toBe("none");
  });
});

describe("a town of a hundred", () => {
  it("tells of whoever is close at once, and of the others now and then", () => {
    const t = town();
    const [a, near, far] = [t.join(), t.join(undefined, 100), t.join(undefined, 2000)];
    t.say(a, { t: "at", at: at(5, 0) });
    t.beat();
    expect(t.told(near, "s")).toHaveLength(1);
    expect(t.told(far, "s")).toHaveLength(0);
    for (let i = 0; i < CALM; i++) t.beat();
    expect(t.told(far, "s")).toEqual([{ t: "s", all: [[a, ...at(5, 0)]] }]);
    for (let i = 0; i < CALM * 2; i++) t.beat();
    expect(t.told(far, "s")).toHaveLength(1);
  });

  it("brings voices together only when both opened their microphone and stand close", () => {
    const t = town();
    const [a, b, far, guest] = [t.join(ANNA), t.join(BUDI, 15), t.join(ANNA, 200), t.join(undefined, 5)];
    const offer = (from: number, to: number) => t.say(from, { t: "voice", to, step: "offer", sdp: "v=0" });
    t.say(a, { t: "mic", on: true });
    offer(a, b);
    expect(t.told(b, "voice")).toEqual([]);
    for (const id of [b, far, guest]) t.say(id, { t: "mic", on: true });
    expect(t.told(a, "mic")).toEqual([{ t: "mic", id: b, on: true }, { t: "mic", id: far, on: true }]);
    for (const id of [b, far, guest]) offer(a, id);
    expect(t.told(b, "voice")).toEqual([{ t: "voice", from: a, step: "offer", sdp: "v=0" }]);
    expect(t.told(far, "voice")).toEqual([]);
    expect(t.told(guest, "voice")).toEqual([]);
    for (let i = 0; i < 30; i++) offer(b, a);
    expect(t.told(a, "voice")).toHaveLength(10);
    expect(parseFromPlayer(JSON.stringify({ t: "voice", to: 1, step: "bye", sdp: "x" }))).toBeNull();
  });
});

describe("the prize", () => {
  const contract = StrKey.encodeContract(Buffer.alloc(32, 7));

  it("is signed so that the contract can check it", async () => {
    const referee = Keypair.random();
    expect(Buffer.from(seedOf(referee.secret())).equals(referee.rawSecretKey())).toBe(true);
    const { signature } = await makePrize(await refereeKey(referee.secret()), contract, ANNA, 1_798_000_000_000, 20);
    const words = Buffer.from(raceWords(contract, ANNA, 1_798_000_000_000, 20));
    expect(referee.verify(words, Buffer.from(signature, "hex"))).toBe(true);
    expect(words.subarray(0, 16).toString()).toBe("ngalamverse race");
    expect(words.readBigUInt64BE(128)).toBe(1_798_000_000_000n);
    expect(words.readBigUInt64BE(144)).toBe(200_000_000n);
    expect(words).toHaveLength(152);
  });

  it("refuses a key with a typing error", () => {
    const secret = Keypair.random().secret();
    expect(() => seedOf(`${secret.slice(0, 20)}${secret[20] === "A" ? "B" : "A"}${secret.slice(21)}`)).toThrow();
    expect(() => seedOf(ANNA)).toThrow();
  });
});

describe("houses and names", () => {
  it("lists many different houses that nobody has to climb into", () => {
    expect(new Set(HOMES.map((h) => h.id)).size).toBe(HOMES.length);
    expect(new Set(HOMES.map((h) => h.title)).size).toBe(HOMES.length);
    expect(HOMES).toHaveLength(76);
    // Not the heritage kampung.
    expect(HOMES.some(({ title }) => title.includes("Kampung"))).toBe(false);
    for (const { title, price, land, built } of HOMES) {
      // The contract takes nothing else on a deed.
      expect(title).toMatch(/^[A-Za-z0-9 .]{1,40}$/);
      expect(Number.isInteger(price) && price >= 60 && land > 0 && built > 0).toBe(true);
    }
  });

  it("asks more on the boulevard than in the streets behind it", () => {
    const mean = (area: keyof typeof AREAS) => {
      const all = HOMES.filter((h) => h.area === area).map((h) => h.price);
      return all.reduce((a, b) => a + b) / all.length;
    };
    expect(mean("boulevard")).toBeGreaterThan(mean("bromo"));
    expect(PHOTO_HOUSES.length).toBeGreaterThan(76);
  });

  it("can be paid with missions alone, for a first house", () => {
    const all = REWARDS.reduce((a, b) => a + b);
    const cheapest = Math.min(...HOMES.map((h) => h.price));
    expect(START_COINS).toBeLessThan(cheapest);
    expect(START_COINS + all).toBeGreaterThan(cheapest);
    expect(REWARDS).toHaveLength(MISSION_BITS.landmarks.length + 10);
  });

  it("has a name for every number", () => {
    expect(nameOf(0)).toBe("Kopi Malam 10");
    expect(nameOf(MOST_NAMES - 1)).toBe("Merpati Utara 99");
    expect(nameOf(MOST_NAMES)).toBe("Somebody");
  });
});

describe("phone numbers", () => {
  const proof = (who: string, good = true) => ({ t: "phone" as const, who, key: "", until: 0, grant: "", sign: (good ? "11" : "22").repeat(64) });
  const settle = () => new Promise((done) => setTimeout(done));

  it("belong to whoever holds the wallet", async () => {
    const [owner, thief] = [Keypair.random(), Keypair.random()];
    const now = Date.now();
    const kept = await makeGrant(keySigner(owner), Keypair.random(), now);
    const good = proofOf(owner.publicKey(), kept, "aa");
    expect(await proves(good, "aa", now)).toBe(true);
    // Overheard, run out, for somebody else's number, or with another key.
    expect(await proves(good, "bb", now)).toBe(false);
    expect(await proves(good, "aa", now + 31 * 86_400_000)).toBe(false);
    expect(await proves({ ...good, who: thief.publicKey() }, "aa", now)).toBe(false);
    expect(await proves({ ...proofOf(owner.publicKey(), await makeGrant(keySigner(thief), Keypair.random(), now).catch(() => kept), "aa"), key: toHex(thief.rawPublicKey()) }, "aa", now)).toBe(false);
    expect(await proves({ ...good, until: good.until + 1 }, "aa", now)).toBe(false);
    expect(await grantHash("GABC", good.key, good.until)).toBeNull();
    expect(parseKept(JSON.stringify(kept), now)).toEqual(kept);
    expect(parseKept(JSON.stringify(kept), now + 30 * 86_400_000)).toBeNull();
  });

  it("have eight digits that never change", () => {
    expect(numberOf(ANNA)).toMatch(/^\d{8}$/);
    expect(numberOf(ANNA)).toBe(numberOf(ANNA));
    expect(showNumber(ANNA).replace(" ", "")).toBe(numberOf(ANNA));
    expect(numberOf("GBFJ5HB4V57WF24ZBDWNECHSCNCL3PBPZNPT4XSFSKJJB7BODVIMGIT7")).toMatchInlineSnapshot(`"25448249"`);
    expect(lookUp(ANNA.toLowerCase())).toBe(ANNA);
    expect(lookUp(`${ANNA.slice(0, -1)}${ANNA.endsWith("A") ? "B" : "A"}`)).toBeNull();
    expect(lookUp(showNumber(ANNA), [{ id: 1, name: 1, look: LOOK, racing: false, mic: false, phone: ANNA }])).toBe(ANNA);
  });

  it("carry messages and calls to one person only, after the proof", async () => {
    const t = town();
    const [a, b, c] = [t.join(), t.join(), t.join()];
    const text = { t: "text" as const, to: BUDI, ref: 1, text: "Halo" };
    t.say(a, proof(ANNA, false));
    t.say(b, proof(BUDI));
    await settle();
    expect(t.told(a, "phone")[0]).toMatchObject({ id: a, who: null });
    t.say(a, text);
    expect(t.told(a, "sent")).toEqual([{ t: "sent", ref: 1, ok: false }]);
    t.say(a, proof(ANNA));
    await settle();
    expect(t.told(c, "phone").map((m) => m.who)).toEqual([BUDI, ANNA]);
    t.wait(5000);
    t.say(a, text);
    // Too soon after the last.
    t.say(a, { ...text, ref: 2 });
    expect(t.told(b, "text")).toEqual([{ t: "text", from: ANNA, name: a, text: "Halo" }]);
    expect(t.told(a, "sent").map((m) => m.ok)).toEqual([false, true, false]);
    t.say(a, { t: "call", to: BUDI, call: "0011223344556677", step: "ring", sdp: "v=0" });
    expect(t.told(b, "call")[0]).toMatchObject({ from: ANNA, step: "ring", sdp: "v=0" });
    t.leave(b);
    t.say(a, { t: "call", to: BUDI, call: "0011223344556677", step: "end" });
    expect(t.told(a, "call")[0]).toMatchObject({ from: BUDI, step: "gone" });
    expect([...t.told(c, "text"), ...t.told(c, "call")]).toEqual([]);
  });

  it("move to the newest window of the same person", async () => {
    const t = town();
    const [old, fresh] = [t.join(), t.join()];
    t.say(old, proof(ANNA));
    await settle();
    t.say(fresh, proof(ANNA));
    await settle();
    expect(t.told(old, "phone").at(-2)).toEqual({ t: "phone", id: old, who: null });
    expect(t.told(old, "phone").at(-1)).toEqual({ t: "phone", id: fresh, who: ANNA });
  });

  it("take only plain messages", () => {
    const text = (words: unknown) => parseFromPlayer(JSON.stringify({ t: "text", to: ANNA, ref: 1, text: words }));
    expect(text("  a\n\u202eb  ")).toMatchObject({ text: "a b" });
    expect(text("👩‍🍳 siap")).toMatchObject({ text: "👩‍🍳 siap" });
    for (const bad of ["", " \n ", 5, "x".repeat(241)]) expect(text(bad)).toBeNull();
    const call = (more: object) => parseFromPlayer(JSON.stringify({ t: "call", to: ANNA, call: "0011223344556677", ...more }));
    expect(call({ step: "ring", sdp: "v=0" })).toBeTruthy();
    for (const bad of [{ step: "ring" }, { step: "end", sdp: "v=0" }, { step: "gone" }, { step: "ring", sdp: "x".repeat(13_000) }]) expect(call(bad)).toBeNull();
  });

  it("keeps a phone book that survives nonsense", () => {
    expect(parseBook("{{")).toEqual({ contacts: [], chats: [], blocked: [] });
    const book = parseBook(JSON.stringify({ contacts: [{ who: ANNA, name: "Anna" }, { who: "x", name: "?" }, null], blocked: [BUDI, 3], chats: [{ who: BUDI, name: "Budi", unread: -2, said: [{ mine: true, text: "hi", at: 1, state: "sending" }, { text: "" }] }] }));
    expect(book).toEqual({ contacts: [{ who: ANNA, name: "Anna" }], blocked: [BUDI], chats: [{ who: BUDI, name: "Budi", unread: 0, said: [{ mine: true, text: "hi", at: 1, state: "lost" }] }] });
  });
});
