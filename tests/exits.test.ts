// Every place where a car can stand has to let it out again, as wide as it is.
import { expect, it } from "vitest";
import { carBay, YARD_BOXES } from "../src/game/cafe.ts";
import { CAR, createCar, stepCar } from "../src/game/car.ts";
import { fromHome, garageBay } from "../src/game/home.ts";
import { type Point, roadDistance } from "../src/game/layout.ts";
import { keepOnTrack, pushOut } from "../src/game/ride.ts";
import { fromStation, STATION_BOXES, STATIONS } from "../src/game/stations.ts";
import { APRON, fromSite, toObstacles } from "../src/workshop/place.ts";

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

it("leaves no gap between the street and a yard, for anything on wheels", () => {
  const stuck: string[] = [];
  for (const radius of [0.55, CAR.halfWidth]) {
    const cross = (name: string, place: (x: number, z: number) => Point, [x0, x1]: readonly [number, number], z0: number) => {
      for (let x = x0 + radius + 0.05; x < x1 - radius; x += 0.5) {
        for (let z = z0, inside = false; z < 40; z += 0.05) {
          const p = place(x, z);
          if (roadDistance(p.x, p.z) < -2) break;
          if (keepOnTrack(p, radius).hit) { if (inside) { stuck.push(`${name} ${radius} at ${x.toFixed(1)}, ${z.toFixed(1)}`); break; } }
          else inside = true;
        }
      }
    };
    cross("workshop", fromSite, [APRON.x0, APRON.x1], 6);
    cross("home", fromHome, [5.55, 11.45], 12);
    for (const station of STATIONS) cross(station.kind, (x, z) => fromStation(station, x, z), [-6, 6], 6);
  }
  expect(stuck).toEqual([]);
});
it("drives from Jl. Kawi into the workshop's yard at any sensible slant without being held at the kerb", () => {
  const boxes = toObstacles([0, 0]);
  const held: string[] = [];
  for (const pace of [2, 5, 9]) {
    for (let slant = -40; slant <= 40; slant += 10) {
      for (const x of [-5, -3, -1, 1, 3]) {
        const from = fromSite(x + Math.tan((slant * Math.PI) / 180) * 5, 20.4);
        const to = fromSite(x, 15.4);
        const car = createCar({ ...from, heading: Math.atan2(from.x - to.x, from.z - to.z) });
        car.speed = pace;
        let least = pace;
        const inside = () => Math.hypot(car.x - to.x, car.z - to.z) > 3 && roadDistance(car.x, car.z) > 1.5;
        for (let t = 0; t < 6 && !inside(); t += 1 / 60) {
          stepCar(car, { steer: 0, gas: car.speed < pace, brake: false }, boxes, 1 / 60);
          least = Math.min(least, car.speed);
        }
        if (!inside() || least < pace / 2) held.push(`${pace} m/s, ${slant} degrees, at ${x}`);
      }
    }
  }
  expect(held).toEqual([]);
});
