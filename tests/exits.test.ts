// Every place where a car can stand has to let it out again, as wide as it is.
import { expect, it } from "vitest";
import { carBay, YARD_BOXES } from "../src/game/cafe.ts";
import { CAR, createCar, stepCar } from "../src/game/car.ts";
import { garageBay } from "../src/game/home.ts";
import { type Point, roadDistance } from "../src/game/layout.ts";
import { keepOnTrack, pushOut } from "../src/game/ride.ts";
import { fromStation, STATION_BOXES, STATIONS } from "../src/game/stations.ts";
import { fromSite } from "../src/workshop/place.ts";

const STEP = 0.2;
const free = (p: Point) => !keepOnTrack(p, CAR.halfWidth).hit && ![...YARD_BOXES, ...STATION_BOXES].some((box) => pushOut(p, CAR.halfWidth, box));
function getsOut(from: Point): boolean {
  const seen = new Set<string>();
  const todo: [number, number][] = [[0, 0]];
  while (todo.length && seen.size < 40_000) {
    const [i, j] = todo.pop()!;
    const p = { x: from.x + i * STEP, z: from.z + j * STEP };
    if (seen.has(`${i},${j}`)) continue;
    seen.add(`${i},${j}`);
    if (!free(p)) continue;
    if (roadDistance(p.x, p.z) < -3) return true;
    todo.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  return false;
}
it("lets a car out of the coffee shop's yard, the garage, the workshop and every station", () => {
  expect(getsOut(carBay())).toBe(true);
  expect(getsOut(garageBay())).toBe(true);
  expect(getsOut(fromSite(-1, 8))).toBe(true);
  for (const station of STATIONS) expect([-9, -3.4, 3.4, 9].map((x) => fromStation(station, x, 1)).filter(free).some(getsOut), String(station.kind)).toBe(true);
});
it("drives from the bay at Kedai Mampir onto the street", () => {
  const bay = carBay();
  const car = createCar({ x: bay.x + 5, z: bay.z + 8, heading: Math.PI });
  for (let t = 0; t < 6 && roadDistance(car.x, car.z) > -3; t += 0.008) stepCar(car, { gas: car.speed < 5, brake: false, steer: 0, stick: null, sprint: false, jump: false } as never, [], 0.008);
  expect(roadDistance(car.x, car.z)).toBeLessThan(-3);
});
