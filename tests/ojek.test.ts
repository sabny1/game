import { describe, expect, it } from "vitest";
import { LOOKS } from "../src/game/crowd.ts";
import { contains, createRandom, roadDistance, townGround } from "../src/game/layout.ts";
import { KEDAI } from "../src/game/cafe.ts";
import { WORKSHOP_MEET_SPOT } from "../src/missions/quests.ts";
import { FAR, findTrip, NEAR, PLACES, rideLength, somebody, standNear } from "../src/ojek/places.ts";
import { accept, addRide, climbOn, createCard, createDrive, FARE, fareFor, FAST, finish, lineAt, OFFER, openToday, paidOne, rate, ratingOf, readCard, stepDrive, type Trip } from "../src/ojek/rules.ts";

const trip = (mood: "hurry" | "calm" | "chatty" = "chatty"): Trip => ({
  who: { name: "Mbak Lina", look: "lina", colour: "#7a6a50", mood },
  from: { x: 0, z: 0, heading: 0, name: "A" }, to: { x: 600, z: 0, heading: 0, name: "B" }, metres: 700, fare: fareFor(700),
});
const smooth = { hit: 0, slip: 0, speed: 9 };
const riding = (mood?: "hurry" | "calm" | "chatty") => {
  const drive = createDrive(trip(mood));
  accept(drive, 100);
  climbOn(drive);
  return drive;
};

describe("what a ride costs", () => {
  it("grows with the way, and is never nothing", () => {
    expect(fareFor(0)).toBe(FARE.least);
    expect(fareFor(1000)).toBe(17_000);
    expect(fareFor(1500)).toBeGreaterThan(fareFor(1000));
    expect(fareFor(733) % 500).toBe(0);
  });
});

describe("driving somebody", () => {
  it("an offer runs out, and so does the patience of who waits", () => {
    const drive = createDrive(trip());
    expect(stepDrive(drive, smooth, OFFER - 0.1)).toBeNull();
    expect(stepDrive(drive, smooth, 0.2)).toBe("late");
    const waiting = createDrive(trip());
    accept(waiting, 400);
    expect(waiting.left).toBeGreaterThan(400 / 8);
    expect(stepDrive(waiting, smooth, 500)).toBe("gone");
  });
  it("a careful and quick ride gets five stars and a tip", () => {
    const drive = riding();
    for (let t = 0; t < drive.due - 5; t += 0.1) stepDrive(drive, smooth, 0.1);
    const receipt = finish(drive);
    expect(receipt.stars).toBe(5);
    expect(receipt.tip).toBeGreaterThan(0);
  });
  it("knocks and lateness cost stars, and too many knocks end the ride", () => {
    const knocked = riding();
    expect(stepDrive(knocked, { hit: 0.6, slip: 0, speed: 8 }, 0.1)).toBe("knock");
    // Still the same crash.
    expect(stepDrive(knocked, { hit: 0.6, slip: 0, speed: 8 }, 0.1)).toBeNull();
    expect(knocked.knocks).toBe(1);
    expect(stepDrive(knocked, { hit: 0.6, slip: 0, speed: 8 }, 1.6)).toBe("knock");
    expect(rate(knocked)).toBeLessThan(5);
    const late = riding();
    late.time = late.due * 1.6;
    expect(rate(late)).toBeLessThan(5);
    const wild = riding("calm");
    let last = null;
    for (let i = 0; i < 6 && last !== "off"; i++) last = stepDrive(wild, { hit: 1, slip: 0, speed: 8 }, 1.6);
    expect(last).toBe("off");
  });
  it("a calm one minds speed, one in a hurry does not", () => {
    const [calm, hurry] = [riding("calm"), riding("hurry")];
    for (const drive of [calm, hurry]) for (let t = 0; t < 10; t += 0.1) stepDrive(drive, { hit: 0, slip: 0, speed: FAST + 4 }, 0.1);
    expect(calm.comfort).toBeLessThan(0.75);
    expect(hurry.comfort).toBeGreaterThan(0.85);
  });
  it("says each line once", () => {
    let said = 0;
    for (let i = 0; i < 1000; i++) if (lineAt("hurry", i / 1000, (i + 1) / 1000)) said++;
    expect(said).toBe(3);
  });
});

describe("the driver's card", () => {
  const card = createCard("  Arek <b>Malang</b>  ", createRandom(4));
  it("keeps names plain, and plates of this town", () => {
    expect(card.name).toBe("Arek bMalangb");
    expect(card.plate).toMatch(/^N \d{4} [A-Z]{2}$/);
    expect(ratingOf(card)).toBeNull();
  });
  it("is the same after it was stored, and nonsense is no card", () => {
    const more = addRide(card, { who: "", to: "", fare: 12_000, tip: 1_000, stars: 4, words: "" });
    expect(readCard(JSON.stringify(more))).toEqual(more);
    expect(ratingOf(more)).toBe(4);
    for (const text of [null, "", "{", "[]", "{}", JSON.stringify({ ...card, plate: "B 1 X" }), JSON.stringify({ ...card, name: "<>" })]) expect(readCard(text)).toBeNull();
    expect(readCard(JSON.stringify({ ...card, rides: 2, stars: 999, earned: -4 }))).toMatchObject({ stars: 10, earned: 0 });
  });
  it("counts what the contract still owes, ten a day at most", () => {
    const receipt = { who: "", to: "", fare: 12_000, tip: 0, stars: 5, words: "" };
    let mine = card;
    for (let i = 0; i < 12; i++) mine = addRide(mine, receipt);
    expect(mine.owed).toBe(10);
    // Nobody is paid for a passenger who walked off.
    expect(addRide(card, { ...receipt, fare: 0 }).owed).toBe(0);
    for (let i = 0; i < 4; i++) mine = paidOne(mine, 500);
    expect(mine).toMatchObject({ owed: 6, paid: 4, day: 500 });
    expect(openToday(mine, 10, 500)).toBe(6);
    expect(openToday(mine, 10, 501)).toBe(10);
    expect(paidOne(mine, 501)).toMatchObject({ paid: 1, day: 501 });
  });
});

describe("where people wait", () => {
  const clear = ({ x, z }: { x: number; z: number }) => {
    expect(roadDistance(x, z)).toBeGreaterThan(0.5);
    expect(roadDistance(x, z)).toBeLessThan(2.1);
    expect(townGround().houses.some((house) => contains(house, x, z))).toBe(false);
  };
  it("beside the road, near and not too far, with a ride worth making", () => {
    const random = createRandom(11);
    let found = 0;
    for (const me of [KEDAI, WORKSHOP_MEET_SPOT, { x: 0, z: 60 }, { x: 480, z: 420 }, { x: -430, z: 1030 }])
      for (let i = 0; i < 6; i++) {
        const one = findTrip(me, random);
        if (!one) continue;
        found++;
        clear(one.from);
        clear(one.to);
        const far = Math.hypot(one.from.x - me.x, one.from.z - me.z);
        expect(far).toBeGreaterThan(NEAR[0]);
        expect(far).toBeLessThan(NEAR[1]);
        expect(one.metres).toBeGreaterThan(FAR[0]);
        expect(one.metres).toBeLessThan(FAR[1]);
        expect(one.from.name.length).toBeGreaterThan(3);
      }
    expect(found).toBe(30);
  });
  it("every place in the app has a kerb to stop at", () => {
    expect(PLACES().length).toBe(12);
    for (const place of PLACES()) clear(place);
    expect(new Set(PLACES().map(({ name }) => name)).size).toBe(PLACES().length);
  });
  it("anywhere in town there is a kerb close by", () => {
    for (const at of [{ x: 0, z: 0 }, { x: 300, z: 700 }, { x: -500, z: 300 }]) {
      const stand = standNear(at)!;
      clear(stand);
      expect(rideLength(at, stand)).toBeGreaterThan(0);
    }
  });
  it("passengers are people the town knows how to draw, never twice the same in a row", () => {
    const random = createRandom(2);
    let last = "";
    for (let i = 0; i < 60; i++) {
      const who = somebody(random, last);
      expect(who.name).not.toBe(last);
      const look = LOOKS.find(({ model }) => model === who.look)!;
      expect(look).toBeTruthy();
      // Pupils do not travel with strangers at night.
      expect(look.hours).toBeUndefined();
      last = who.name;
    }
  });
});
