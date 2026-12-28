import { beforeEach, describe, expect, it } from "vitest";
import { changeTuning, withPart } from "../src/game/car-parts.ts";
import { SALE, saleOf, useFleet } from "../src/game/fleet.ts";
import { contains, createRoute, KEDAI, planTown, roadDistance } from "../src/game/layout.ts";
import { createCar, rollCar } from "../src/game/car.ts";
import { createWalker, noWalls, place, stepWalk } from "../src/game/walk.ts";
import { BIKES, CARS, isBike } from "../src/game/vehicles.ts";
import { live, useWorld } from "../src/game/world.ts";
import { carStands, fromShowroom, gapTo, HALL, inShowroom, SHOWROOM_PLOT, showroomDoor, showroomObstacles, toShowroom } from "../src/showroom/place.ts";
import { atSale, bringOut, closeSale, figuresOf, openSale, pickUp, SHOWN, turnTo, useSale } from "../src/showroom/sale.ts";

const KEYS = { steer: 0, side: 0, gas: true, brake: false, run: false, jump: false };
function walk(...stops: [number, number][]) {
  const walker = createWalker();
  const things = showroomObstacles(SHOWN);
  place(walker, { ...fromShowroom(...stops[0]!), heading: 0 });
  for (const [x, z] of stops.slice(1)) {
    const goal = fromShowroom(x, z);
    for (let i = 0; i < 900 && Math.hypot(goal.x - walker.x, goal.z - walker.z) > 0.25; i++) {
      walker.heading = Math.atan2(walker.x - goal.x, walker.z - goal.z);
      stepWalk(walker, KEYS, noWalls, things, [], 1 / 60);
    }
  }
  return walker;
}

describe("showroom", () => {
  beforeEach(() => {
    changeTuning({ owned: 0, fit: {} });
    useFleet.setState({ bike: null, car: null, lentBike: null, lentCar: null });
    useWorld.setState({ mode: "walking" });
    live.duty = false;
    live.board = null;
    closeSale();
  });

  it("stands on empty ground beside the road", () => {
    const town = planTown();
    for (const b of town.buildings) if (Math.hypot(b.x - KEDAI.x, b.z - KEDAI.z) < 400) expect(SHOWROOM_PLOT.some(({ x, z }) => contains(b.points, x, z)) || b.points.some(({ x, z }) => contains(SHOWROOM_PLOT, x, z))).toBe(false);
    for (const site of town.sites) expect(site.some(({ x, z }) => contains(SHOWROOM_PLOT, x, z))).toBe(false);
    for (let x = -13; x <= 13; x++) for (let z = -14; z <= 4; z++) expect(roadDistance(fromShowroom(x, z).x, fromShowroom(x, z).z)).toBeGreaterThan(1.8);
    expect(roadDistance(showroomDoor().x, showroomDoor().z)).toBeLessThan(8);
    expect(createRoute(showroomDoor())).toBeTruthy();
  });
  it("shows every vehicle that is for sale, once, each kind from cheap to dear", () => {
    expect(SHOWN.map(({ one }) => one.id).sort()).toEqual(SALE.map(({ id }) => id).sort());
    for (const kind of ["bike", "car"]) {
      const prices = SHOWN.filter(({ one }) => one.kind === kind).map(({ one }) => one.price);
      expect(prices).toEqual([...prices].sort((a, b) => a - b));
    }
  });
  it("leaves room between the vehicles", () => {
    for (const a of SHOWN) for (const b of SHOWN) if (a !== b) {
      const [half, long] = b.one.kind === "car" ? [1, 2.3] : [0.36, 1.02];
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
        const [c, s] = [Math.cos(b.stand.turn), Math.sin(b.stand.turn)];
        expect(gapTo(a.stand, a.one.kind, { x: b.stand.x + c * i * half + s * j * long, z: b.stand.z - s * i * half + c * j * long })).toBeGreaterThan(0.25);
      }
    }
  });
  it("finds room for up to ten cars, clear of the door and the road", () => {
    for (let count = 1; count <= 10; count++) {
      const stands = carStands(count);
      expect(stands.length).toBe(count);
      for (const a of stands) for (const b of stands) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2.7);
      for (const stand of stands) for (let x = -HALL.door; x <= HALL.door; x += 0.2) expect(gapTo(stand, "car", { x, z: 1 })).toBeGreaterThan(1.5);
    }
  });
  it("is entered through the door only", () => {
    expect(inShowroom(walk([0, 3], [0, -6]))).toBe(true);
    for (const x of [-7, 7]) expect(inShowroom(walk([x, 3], [x, -6]))).toBe(false);
    for (const to of [[-16, -6.6], [16, -6.6], [0, -18]] as [number, number][]) expect(inShowroom(walk([0, 3], [0, -6.6], to))).toBe(true);
  });
  it("offers each vehicle to whoever walks up to it, and nothing on the street", () => {
    for (const { one, stand } of SHOWN) {
      const me = stand.z > 0 ? walk([0, 3.8], [stand.x, 3.8], [stand.x, stand.z]) : walk([0, 3], [0, -6.6], [stand.x, -6.6], [stand.x, stand.z]);
      expect(atSale(me)?.id).toBe(`sale-${one.id}`);
    }
    expect(atSale(showroomDoor())).toBeNull();
    const at = toShowroom(fromShowroom(3, -4));
    expect([at.x, at.z].map((v) => Math.round(v * 1000) / 1000)).toEqual([3, -4]);
    expect(HALL.door).toBeGreaterThan(1.2);
  });
  it("goes round the hall in the panel", () => {
    openSale(SHOWN[0]!.one.id);
    turnTo(-1);
    expect(useSale.getState().id).toBe(SHOWN.at(-1)!.one.id);
    turnTo(1);
    expect(useSale.getState().id).toBe(SHOWN[0]!.one.id);
  });
  it("gives the sports cars the places that show best", () => {
    const of = (id: string) => SHOWN.find(({ one }) => one.id === id)!.stand;
    for (const id of ["kelud", "volt"]) expect(of(id).z).toBeGreaterThan(0);
    // Through the open door, from the street, past the motorbikes.
    for (const id of ["coupe", "brantas", "kutilang"]) expect(Math.abs(of(id).x)).toBeLessThan(4.3);
    expect(new Set(SHOWN.map(({ stand }) => `${stand.x} ${stand.z}`)).size).toBe(SHOWN.length);
  });
  it("tells the three sports cars apart", () => {
    const [light, drifter, fastest] = [figuresOf("kutilang"), figuresOf("brantas"), figuresOf("kelud")];
    expect([light.bends, drifter.bends, fastest.bends]).toEqual(["Holds on tight", "Slides on purpose", "Wants room"]);
    for (const { id } of SALE) if (!isBike(id)) expect(figuresOf(id).top).toBeLessThanOrEqual(fastest.top);
    // The same time as the car itself needs.
    for (const id of ["kutilang", "brantas", "kelud", "volt", "hatch"] as const) {
      const car = createCar({ x: 0, z: 0, heading: 0 });
      car.spec = CARS[id];
      let time = 0;
      while (car.speed < 60 / 3.6 && time < 20) { rollCar(car, KEYS, 1 / 120); time += 1 / 120; }
      expect(Math.abs(time - figuresOf(id).sprint)).toBeLessThan(0.5);
    }
  });
  it("brings out only what is theirs, to the edge of the road before the door", () => {
    expect(bringOut("kelud")).toBe(false);
    changeTuning({ owned: withPart(0, saleOf("kelud").part) });
    expect(bringOut("kelud")).toBe(true);
    expect(Math.hypot(live.car.x - showroomDoor().x, live.car.z - showroomDoor().z)).toBeLessThan(12);
    const [car, bike] = [pickUp("car"), pickUp("bike")];
    for (const spot of [car, bike]) expect(roadDistance(spot.x, spot.z)).toBeLessThan(0.1);
    expect(Math.hypot(car.x - bike.x, car.z - bike.z)).toBeGreaterThan(3);
  });
  it("tells the power that really moves them", () => {
    // What car.ts and ride.ts give at every speed, tried out one by one.
    for (const { id } of SALE) {
      let best = 0;
      const { top } = isBike(id) ? BIKES[id] : CARS[id];
      for (let v = 0; v <= top; v += 0.05) best = Math.max(best, v * (isBike(id) ? BIKES[id].mass * (BIKES[id].pull - v * 0.27) : CARS[id].pull * (1 - (v / top) ** CARS[id].fade)));
      expect(Math.abs(figuresOf(id).power - best / 745.7)).toBeLessThan(1);
    }
    expect(createCar({ x: 0, z: 0, heading: 0 }).spec).toBeTruthy();
  });
});
