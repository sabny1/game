import { Keypair, StrKey } from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { PHOTO_HOUSES } from "../src/game/photo-houses.ts";
import { FINISH, raceGates, raceTrack } from "../src/missions/run.ts";
import { MISSION_BITS } from "../src/missions/engine.ts";
import { GATES, GRID, LIGHTS, LONGEST, REACH } from "../src/online/course.ts";
import { AREAS, HOMES } from "../src/online/homes.ts";
import { MOST_NAMES, nameOf } from "../src/online/names.ts";
import { type At, type FromPlayer, type FromServer, IN_CAR, type Look, MOST, ON_BIKE, ON_FOOT, parseFromPlayer, VERSION } from "../src/online/protocol.ts";
import { grantHash, numberOf, proves, showNumber, toHex } from "../src/online/number.ts";
import { makeGrant, parseKept, proofOf } from "../src/online/identity.ts";
import { lookUp, parseBook } from "../src/online/phonebook.ts";
import { keySigner } from "../src/chain/signer.ts";
import { REWARDS } from "../src/online/rewards.ts";
import { makePrize, raceWords, refereeKey, seedOf } from "../server/src/prize.ts";
import { PATIENCE, Room } from "../server/src/room.ts";

const LOOK: Look = { woman: false, volt: false, paint: null, top: null, bottom: null };
const at = (x: number, z: number, how: At[3] = IN_CAR): At => [x, z, 0, how, 0, 0, 0];
const [ANNA, BUDI] = [Keypair.random().publicKey(), Keypair.random().publicKey()];

/** A town on paper: what each player was told, and a clock that only moves when asked. */
function town() {
  const heard = new Map<number, FromServer[]>();
  const paid: { who: string; coins: number }[] = [];
  const room = new Room({
    send: (id, message) => void heard.set(id, [...(heard.get(id) ?? []), message]),
    prize: async (who, race, coins) => (paid.push({ who, coins }), { contract: "C", race, coins, signature: "" }),
    nonce: () => "ab".repeat(16),
    proven: async ({ sign }) => sign === "11".repeat(64),
  });
  let now = 1_000_000;
  const own = {
    room, paid,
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
      own.say(two[0], { t: "ask", to: two[1] });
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

describe("asking for a race", () => {
  it("brings both to the line, the one who asked first", () => {
    const t = town();
    const [a, b] = t.pair();
    expect(t.told(b, "ask")).toEqual([{ t: "ask", from: a }]);
    expect(t.told(a, "race")).toEqual([{ t: "race", other: b, slot: 0, wait: LIGHTS }]);
    expect(t.told(b, "race")).toEqual([{ t: "race", other: a, slot: 1, wait: LIGHTS }]);
  });

  it("says why nothing came of it", () => {
    const t = town();
    const [a, b, c] = [t.join(), t.join(), t.join()];
    const why = () => t.told(a, "no").at(-1)?.why;
    t.say(a, { t: "ask", to: 99 });
    expect(why()).toBe("gone");
    t.say(a, { t: "ask", to: b });
    t.say(a, { t: "ask", to: c });
    expect(why()).toBe("soon");
    t.say(b, { t: "answer", to: a, yes: false });
    expect(why()).toBe("no");
    t.say(a, { t: "ask", to: b });
    t.wait(PATIENCE + 1);
    t.beat();
    expect(why()).toBe("late");
    // Too late to say yes.
    t.say(b, { t: "answer", to: a, yes: true });
    expect(t.told(a, "race")).toEqual([]);
    t.say(a, { t: "ask", to: b });
    t.leave(b);
    expect(why()).toBe("gone");
  });

  it("takes two who ask each other as a yes, and nobody into two races", () => {
    const t = town();
    const [a, b, c] = [t.join(), t.join(), t.join()];
    t.say(a, { t: "ask", to: b });
    t.say(b, { t: "ask", to: a });
    expect(t.told(a, "race")).toHaveLength(1);
    t.say(c, { t: "ask", to: a });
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
    t.say(a, { t: "ask", to: b });
    expect(t.told(b, "ask")).toHaveLength(2);
  });

  it("pays nothing to guests, to one person twice, or when somebody left", async () => {
    for (const [one, two, notes] of [[undefined, BUDI, ["guest", null]], [ANNA, ANNA, ["same", "same"]]] as const) {
      const t = town();
      const ids = [t.join(one), t.join(two)] as const;
      t.say(ids[0], { t: "ask", to: ids[1] });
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
    expect(50 + all).toBeGreaterThan(Math.min(...HOMES.map((h) => h.price)));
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
    expect(lookUp(showNumber(ANNA), [{ id: 1, name: 1, look: LOOK, racing: false, phone: ANNA }])).toBe(ANNA);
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
