// Every mission played from its first word to its last, by a made-up driver with the real car in the real town.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createCar, stepCar } from "../src/game/car.ts";
import { hourNow, setClock } from "../src/game/clock.ts";
import { day } from "../src/game/light.ts";
import { live, useWorld } from "../src/game/world.ts";
import { fromWorkshop, STREET } from "../src/missions/bengkel.ts";
import { collectPart, createInitialState, lossesOf, meetWorkshop, type MissionState, perksOf, syncCoffeeOrder } from "../src/missions/engine.ts";
import { useFilms } from "../src/missions/films/store.ts";
import { backOnTrack, busyElsewhere, beginChase, beginDrift, beginEscape, beginExpress, beginLoom, beginRace, beginShutter, giveUp, play, pull, stepPlay, stop, usePlay } from "../src/missions/play.ts";
import { DELIVERY_ORIGIN, DELIVERY_STOPS, SPARE_PARTS } from "../src/missions/quests.ts";
import { chaseTrack, nearestAlong, offBeat, raceTrack } from "../src/missions/run.ts";
import { useMissions } from "../src/missions/store.ts";
import { limitAt, progressOn, type Track } from "../src/missions/track.ts";

vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
const DT = 1 / 60;
let clock = 1000;
vi.spyOn(performance, "now").mockImplementation(() => clock);

function drive(track: Track, d: number, skill: number, most = 99) {
  const { car } = live;
  const v = Math.abs(car.speed);
  const aim = track.path.spot(d + 5 + v * 0.42);
  const off = Math.atan2(-(aim.x - car.x), -(aim.z - car.z)) - car.heading;
  const goal = Math.min(most, limitAt(track, d + v * 0.12) * skill);
  stepCar(car, { steer: Math.max(-1, Math.min(1, -Math.atan2(Math.sin(off), Math.cos(off)) * 3.2)), gas: v < goal, brake: v > goal + 1.5 }, [], DT);
}
/** Goes on until `done`, with a step of driving before each step of the mission. */
function run(done: () => boolean, step: () => void = () => {}, most = 240) {
  for (let t = 0; t < most && !done(); t += DT) {
    clock += DT * 1000;
    step();
    stepPlay(DT);
  }
  expect(done()).toBe(true);
}
const state = () => useMissions.getState().state;
const at = (stage: MissionState["main"]["stage"]): MissionState => {
  const parts = meetWorkshop(createInitialState());
  if (stage === "parts") return parts;
  return syncCoffeeOrder(collectPart(collectPart(collectPart(parts, "manifold"), "coilovers"), "harness"), 3);
};
const quiet = () => {
  expect(live.placed.length).toBe(placed);
  expect(live.duty).toBe(false);
  expect(play.now).toBe(null);
};
let placed = 0;

beforeEach(() => {
  stop();
  usePlay.setState({ card: null });
  Object.assign(live, { film: null, board: null, vehicles: [], solids: [], placed: [] });
  placed = 0;
  useWorld.setState({ mode: "driving", mapOpen: false, settingsOpen: false, away: false, travelling: false, filming: false, pin: null });
  useMissions.setState({ hydrated: true, state: at("parts"), dialog: null, prompt: null, journalOpen: false, toast: null });
  useFilms.setState({ active: null });
});

describe("a race against another player", () => {
  it("keeps its flags while no mission is on, and missions lower only their own", () => {
    Object.assign(live, { duty: true, clear: true });
    for (let i = 0; i < 60; i++) stepPlay(DT);
    stop();
    expect([live.duty, live.clear, busyElsewhere()]).toEqual([true, true, true]);
    Object.assign(live, { duty: false, clear: false });
    useMissions.setState({ state: at("coffee") });
    beginRace();
    stepPlay(DT);
    expect([live.duty, live.clear, busyElsewhere()]).toEqual([true, true, false]);
    giveUp();
    expect([live.duty, live.clear, busyElsewhere()]).toEqual([false, false, false]);
  });
});

describe("the other players", () => {
  it("are out of the story while it is played, and back right after", () => {
    stepPlay(DT);
    expect(live.alone).toBe(false);
    beginEscape();
    stepPlay(DT);
    expect(live.alone).toBe(true);
    giveUp();
    expect(live.alone).toBe(false);
    // A scene is part of it too, also one that is only looked at again.
    useWorld.setState({ mode: "walking" });
    useFilms.getState().play("night-0-plan", { replay: true });
    stepPlay(DT);
    expect(live.alone).toBe(true);
    useFilms.getState().finish(true);
    stepPlay(DT);
    expect(live.alone).toBe(false);
  });
  it("stay for a ride, a race with one of them, and a delivery", () => {
    live.duty = true;
    stepPlay(DT);
    expect(live.alone).toBe(false);
    live.duty = false;
    beginExpress(DELIVERY_ORIGIN, DELIVERY_STOPS[0]!);
    stepPlay(DT);
    expect(play.now?.kind).toBe("load");
    expect(live.alone).toBe(false);
  });
});

describe("beginning anew", () => {
  it("ends whatever was being played, in a tuned car too", () => {
    const plain = live.car.spec;
    const tuned = { ...plain };
    live.car.spec = tuned;
    for (const [stage, start] of [["parts", beginChase], ["parts", beginDrift], ["parts", beginLoom], ["coffee", beginRace]] as const) {
      useWorld.setState({ mode: "driving" });
      useMissions.setState({ state: at(stage) });
      start();
      stepPlay(DT);
      expect(play.now, start.name).not.toBe(null);
      expect(live.car.spec).toBe(tuned);
      useMissions.getState().reset();
      stepPlay(DT);
      quiet();
      expect([live.clear, useWorld.getState().pin, state().main.stage]).toEqual([false, null, "meet"]);
    }
    live.car.spec = plain;
  });
});

describe("the door", () => {
  it("goes up with five pulls in time and leads into the first scene and the parts", () => {
    useMissions.setState({ state: createInitialState() });
    useWorld.setState({ mode: "walking" });
    beginShutter();
    expect(useFilms.getState().active?.id).toBe("door");
    useFilms.setState({ dark: false });
    let armed = true;
    run(() => play.now === null, () => {
      if (play.now?.kind !== "shutter") return;
      const off = Math.abs(offBeat(play.now.shutter.clock));
      if (off < 0.05 && armed && play.now.shutter.clock > 0.5) pull();
      armed = off > 0.05;
    }, 20);
    expect(useFilms.getState().active?.id).toBe("scene-1-shutter");
    useFilms.getState().finish(true);
    expect(state().main.stage).toBe("parts");
    // Then everybody round the map, on one long night.
    expect(useFilms.getState().active?.id).toBe("night-0-plan");
    useFilms.getState().finish(true);
    expect(hourNow()).toBeGreaterThan(19);
    expect(useWorld.getState().pin?.name).toContain("Mbak Sari");
    quiet();
  });
});

describe("the courier", () => {
  const { spot } = SPARE_PARTS[0]!;
  it("is caught, hands over the key, and the tank does not empty on the way", () => {
    const track = chaseTrack();
    let d = nearestAlong(track, spot);
    Object.assign(live.car, createCar(track.path.at(d)));
    beginChase();
    expect(live.clear).toBe(true);
    let duty = true;
    run(() => useFilms.getState().active !== null, () => {
      d = progressOn(track, live.car, d).distance;
      drive(track, d, 1, 20);
      if (play.now) duty &&= live.duty || play.now.kind !== "chase" || play.now.chase.time < 0.1;
    }, 120);
    expect(duty).toBe(true);
    expect(useFilms.getState().active?.id).toBe("night-1-key");
    expect(useWorld.getState().mode).toBe("walking");
    useFilms.getState().finish(true);
    expect(state().main.parts.manifold).toBe(true);
    expect(useMissions.getState().dialog?.speaker).toBe("Mbak Sari");
    stepPlay(DT);
    expect([live.duty, live.clear]).toEqual([false, false]);
    expect(live.placed).toEqual([]);
  });
  it("gets away from who stands still, and can be chased again at once", () => {
    beginChase();
    if (play.now?.kind !== "chase") throw new Error("no chase");
    const { x, z } = chaseTrack().path.spot(play.now.chase.runner.distance - 15);
    Object.assign(live.car, createCar({ x, z, heading: 0 }));
    run(() => usePlay.getState().card !== null, () => {
      // All the while the pin is where he is, not where he was.
      const [{ pin }, { now }] = [useWorld.getState(), play];
      if (now?.kind === "chase") expect(Math.hypot(pin!.x - now.box.x, pin!.z - now.box.z)).toBeLessThan(10);
    });
    expect(usePlay.getState().card?.won).toBe(false);
    quiet();
    usePlay.getState().card!.again!();
    expect(play.now).toMatchObject({ kind: "chase" });
    expect(play.now?.kind === "chase" && play.now.chase.gap).toBeLessThan(60);
  });
});

describe("Budi", () => {
  it("waits for the car, and the guards are gone for enough points", () => {
    useWorld.setState({ mode: "riding" });
    beginDrift();
    for (let i = 0; i < 200; i++) stepPlay(DT);
    expect(play.now?.kind === "drift" && play.now.drift.left).toBe(60);
    useWorld.setState({ mode: "driving" });
    run(() => useFilms.getState().active !== null, () => {
      const wild = clock % 7000 < 5000;
      Object.assign(live.car, { speed: 11, slide: wild ? 7 : 0 });
    }, 70);
    expect(useFilms.getState().active?.id).toBe("night-2-galang");
    useFilms.getState().finish(true);
    expect(state().main.parts.coilovers).toBe(true);
    expect(useMissions.getState().dialog?.speaker).toBe("Budi");
    expect(perksOf(state()).shortcut).toBe(play.now === null && useMissions.getState().dialog!.lines.length > 1);
  });
});

describe("the engine", () => {
  it("gets home in the dark with who drives well, Galang behind them, and is lost by who knocks into things", () => {
    beginLoom(true);
    expect(play.now?.kind === "load" && play.now.going).toBe(false);
    if (play.now?.kind !== "load" || !play.now.hunt) throw new Error("nobody is after us");
    const { track } = play.now.hunt;
    let d = 0;
    let [close, dark, gone] = [Infinity, 1, false];
    run(() => useFilms.getState().active !== null, () => {
      d = progressOn(track, live.car, d).distance;
      drive(track, d, 0.6, 20);
      if (play.now?.kind !== "load" || !play.now.hunt) return;
      const { hunt } = play.now;
      dark = Math.min(dark, day.lampsOn.value);
      if (hunt.gone) gone = true;
      else if (hunt.runner.distance > 0) close = Math.min(close, hunt.gap);
    }, 160);
    expect([dark, gone]).toEqual([0, true]);
    expect(close).toBeGreaterThan(8);
    expect(close).toBeLessThan(40);
    expect(useFilms.getState().active?.id).toBe("night-3-mercy");
    useFilms.getState().finish(true);
    expect(state().main.parts.harness).toBe(true);
    expect(perksOf(state()).lights).toBe(true);

    useMissions.setState({ state: at("parts"), dialog: null });
    useWorld.setState({ mode: "driving" });
    beginLoom(true);
    run(() => usePlay.getState().card !== null, () => {
      live.car.speed = 12;
      Object.assign(live.car, clock % 1000 < 17 ? { sinceHit: 0, hit: 0.6 } : { sinceHit: live.car.sinceHit + DT });
    }, 30);
    expect(usePlay.getState().card?.title).toBe("She fell out of the boot");
    expect(state().main.parts.harness).toBe(false);
    quiet();
  });
  it("lets a late coffee arrive all the same", () => {
    useMissions.getState().beginDelivery(1);
    useWorld.setState({ mode: "riding" });
    beginExpress(DELIVERY_ORIGIN, DELIVERY_STOPS[0]!);
    live.ride.speed = 3;
    run(() => play.now === null, () => {}, 400);
    expect(state().delivery.run?.active).toBe(true);
    beginExpress(DELIVERY_ORIGIN, DELIVERY_STOPS[0]!);
    giveUp();
    expect(state().delivery.run).toBe(null);
  });
});

describe("Malam Roda Teduh", () => {
  function race(skill: number) {
    const track = raceTrack();
    let d = 0;
    beginRace();
    expect(useWorld.getState().mode).toBe("driving");
    run(() => play.now === null, () => {
      if (play.now?.kind !== "race" || play.now.race.clock <= 0) return;
      d = Math.max(d, progressOn(track, live.car, d).distance);
      drive(track, d, skill);
    });
  }
  beforeEach(() => {
    useMissions.setState({ state: at("test-drive") });
    setClock(14);
  });
  it("begins at the line at night, is won, and only then moves the story on", () => {
    race(0.88);
    expect(hourNow()).toBeGreaterThan(20);
    expect(state().main.stage).toBe("choose");
    expect(useFilms.getState().active?.id).toBe("scene-3-finish");
    expect(useWorld.getState().mode).toBe("walking");
    useFilms.getState().finish(true);
    expect(usePlay.getState().card).toMatchObject({ won: true });
    quiet();
  });
  it("is lost by a slow one, who may try again at once", () => {
    race(0.45);
    expect(state().main.stage).toBe("test-drive");
    expect(lossesOf(state())).toBe(1);
    expect(usePlay.getState().card).toMatchObject({ won: false });
    quiet();
    usePlay.getState().card!.again!();
    expect(play.now?.kind === "race" && play.now.race.help.losses).toBe(1);
  });
  it("holds the car until the lights are out, and puts who got lost back on the track", () => {
    beginRace();
    const start = fromWorkshop(2.1, 14.7 + STREET);
    for (let i = 0; i < 100; i++) {
      live.car.speed = 9;
      stepPlay(DT);
    }
    expect(Math.hypot(live.car.x - start.x, live.car.z - start.z)).toBeLessThan(0.05);
    run(() => play.now?.kind === "race" && play.now.race.clock > 1);
    const far = raceTrack().path.at(300);
    if (play.now?.kind === "race") play.now.race.me = 300;
    Object.assign(live.car, { x: far.x + 60, z: far.z + 60 });
    backOnTrack();
    expect(Math.hypot(live.car.x - far.x, live.car.z - far.z)).toBeLessThan(0.1);
  });
  it("is over for who walks away from the car", () => {
    beginRace();
    run(() => play.now?.kind === "race" && play.now.race.clock > 1);
    useWorld.setState({ mode: "walking" });
    run(() => usePlay.getState().card !== null, () => {}, 6);
    expect(usePlay.getState().card?.won).toBe(false);
  });
});
