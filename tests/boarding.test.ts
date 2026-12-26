// Getting in, on and down: every hand and foot has to be able to get where it is told to be.
import { describe, expect, it } from "vitest";
import { boardFrom, boardSeat, boardTo, boardUp, isDone, standAt, stepBoard } from "../src/game/boarding.ts";
import { createBody, REST, stepBody } from "../src/game/body.ts";
import { CAR } from "../src/game/car.ts";
import { fromCafe } from "../src/game/cafe.ts";
import { planSeats, type Seat, seatNear } from "../src/game/seats.ts";
import { type Into, onRim, stageAt, WHEEL } from "../src/game/stage.ts";

const DT = 1 / 60;
const at = { x: 0, z: 0, heading: 0 };
/** Plays a way in or out and gives the pose of every step. */
function play(into: Into, way: "in" | "out", settled: Parameters<typeof stageAt>[3] = {}, flip = false) {
  const body = createBody();
  const rows = [];
  for (let i = 0; i <= 126; i++) {
    const u = way === "in" ? i / 126 : 1 - i / 126;
    const stage = stageAt(into, u, flip, settled);
    stepBody(body, { x: stage.x, z: stage.z, vx: 0, vz: 0, lift: 0, rise: 0, facing: stage.yaw, state: way === "in" ? "enter" : "leave", since: i * DT, wants: false, tall: 1, broad: 1, stage, seated: null }, () => 0, DT);
    rows.push({ u, stage, hips: body.places[0]!.clone(), hands: [0, 3].map((k) => body.handPlaces[k]!.clone()), feet: body.feet.map(({ x, z, high }) => ({ x, z, high })), yaw: body.root.yaw, x: body.root.x, z: body.root.z, turns: body.turns.map((q) => q.clone()) });
  }
  return rows;
}
const ALL: [string, Into, Parameters<typeof stageAt>[3], boolean][] = [
  ["the car", "car", {}, false], ["the car from the left", "car", {}, true],
  ["the motorbike", "ride", { lean: 0.13 }, false], ["the motorbike from the right", "ride", { lean: 0.13 }, true],
  ["a chair", "seat", { high: 0.47 }, false], ["a chair at a table", "seat", { high: 0.47, side: 1 }, false], ["a tall stool", "seat", { high: 0.77, kind: "stool", side: -1 }, false], ["a lounger", "seat", { high: 0.38, kind: "lounger" }, false],
];

describe("getting in and out", () => {
  for (const [name, into, settled, flip] of ALL) {
    it(`moves without jumps: ${name}`, () => {
      for (const way of ["in", "out"] as const) {
        const rows = play(into, way, settled, flip);
        for (let i = 3; i < rows.length; i++) {
          const [a, b] = [rows[i - 1]!, rows[i]!];
          expect(Math.hypot(b.x - a.x, b.z - a.z), `${way} ${b.u} body`).toBeLessThan(0.07);
          expect(b.hips.distanceTo(a.hips), `${way} ${b.u} hips`).toBeLessThan(0.04);
          b.feet.forEach((f, k) => expect(Math.hypot(f.x - a.feet[k]!.x, f.z - a.feet[k]!.z, f.high - a.feet[k]!.high), `${way} ${b.u} foot ${k}`).toBeLessThan(0.13));
          b.hands.forEach((h, k) => expect(h.distanceTo(a.hands[k]!), `${way} ${b.u} hand ${k}`).toBeLessThan(0.16));
          for (const q of b.turns) expect(Number.isFinite(q.x + q.y + q.z + q.w)).toBe(true);
        }
      }
    });
  }

  it("keeps both hands on the steering wheel, however far it turns", () => {
    for (const wheel of [-2.2, -0.9, 0, 0.9, 2.2]) {
      const body = createBody();
      const stage = stageAt("car", 1, false, { wheel });
      for (let i = 0; i < 60; i++) stepBody(body, { x: stage.x, z: stage.z, vx: 0, vz: 0, lift: 0, rise: 0, facing: 0, state: "drive", since: i * DT, wants: false, tall: 1, broad: 1, stage, seated: 0 }, () => 0, DT);
      for (const k of [0, 3]) {
        const p = body.handPlaces[k]!;
        const grip = stage.hands[k ? 1 : 0]!;
        // The wrist is a hand's length from what the fist holds.
        expect(Math.hypot(p.x + stage.x - grip.x, p.y - grip.y, p.z + stage.z - grip.z), `wheel ${wheel} hand ${k}`).toBeLessThan(0.12);
      }
    }
    const top = onRim(0);
    expect(Math.hypot(top.x - WHEEL.x, top.y - WHEEL.y, top.z - WHEEL.z)).toBeCloseTo(WHEEL.radius, 5);
  });

  it("opens the door before anybody is in the way of it, and shuts it", () => {
    for (let u = 0; u <= 1; u += 0.02) {
      const { door, x } = stageAt("car", u, false);
      if (x > 0.72 && x < 1.3) expect(door, `at ${u}`).toBeGreaterThan(0.95);
    }
    expect(stageAt("car", 0, false).door).toBe(0);
    expect(stageAt("car", 1, false).door).toBe(0);
  });

  it("walks round the car to the driver's door, never through it", () => {
    for (const from of [{ x: -1.8, z: 0.4 }, { x: -1.6, z: -1.5 }, { x: 0.2, z: -3 }, { x: 0, z: 3.1 }, { x: 1.7, z: 1 }]) {
      const board = boardFrom(from, "car", at);
      expect(board.flip).toBe(false);
      const me = { ...from };
      for (let i = 0; i < 900 && !isDone(board); i++) {
        const go = stepBoard(board, me, DT);
        if (!go) continue;
        me.x += go.vx * DT;
        me.z += go.vz * DT;
        expect(Math.abs(me.x) > CAR.halfWidth || Math.abs(me.z) > CAR.halfLength, `${me.x} ${me.z}`).toBe(true);
      }
      expect(isDone(board)).toBe(true);
      expect(Math.hypot(me.x - standAt("car", at, false).x, me.z - standAt("car", at, false).z)).toBeLessThan(0.1);
    }
  });

  it("gets in on the other side when a wall leaves no way round", () => {
    const board = boardFrom({ x: -1.8, z: 0 }, "car", at, (_, to) => to.x < 0);
    expect(board.flip).toBe(true);
    expect(boardTo("car", at, true).along).toBe(1);
  });
});

describe("seats", () => {
  const seats = planSeats([{ kind: "sit", x: 5, z: 5, facing: 0 }, { kind: "eat", x: 9, z: 9, facing: 0 }], { stall: [{ x: 20, z: 20, facing: Math.PI / 2 }] });
  it("knows benches, stools, the café and the house, but not where people stand", () => {
    expect(seats.filter(({ x, z }) => x === 5 && z === 5)).toHaveLength(1);
    expect(seats.some(({ x, z }) => x === 9 && z === 9)).toBe(false);
    expect(seats.some(({ storey }) => storey === 1)).toBe(true);
    expect(seats.length).toBeGreaterThan(60);
    // The stools of a stall look at its table.
    const stools = seats.filter(({ x, z }) => Math.hypot(x - 20, z - 20) < 1.2);
    expect(stools).toHaveLength(3);
    for (const { x, z, heading } of stools) expect(Math.hypot(x - Math.sin(heading) * 0.6 - 20, z - Math.cos(heading) * 0.6 - 20)).toBeLessThan(0.7);
  });
  it("takes the one that is close, free and on the same floor", () => {
    const me = { ...fromCafe(-9.5, 2.2), heading: 0, storey: 0 };
    const seat = seatNear(seats, me, () => false, () => true)!;
    expect(Math.hypot(seat.x - me.x, seat.z - me.z)).toBeLessThan(1.25);
    expect(seatNear(seats, me, () => true, () => true)).toBeNull();
    expect(seatNear(seats, { ...me, storey: 1 }, () => false, () => true)).toBeNull();
  });
  it("puts the hips on the seat and brings one back up", () => {
    const seat: Seat = { x: 0, z: 0, heading: 0, kind: "chair", high: 0.47, storey: 0, tucked: false };
    const board = boardSeat({ x: 0.2, z: -0.9 }, seat);
    expect(board.path).toHaveLength(1);
    const { hip } = stageAt("seat", 1, false, { high: 0.47 });
    expect(hip).toBeGreaterThan(0.53);
    expect(hip).toBeLessThan(0.62);
    expect(boardUp({ ...board, along: 1 }).way).toBe("out");
    expect(REST[0]![1]).toBeCloseTo(0.95);
  });
});
