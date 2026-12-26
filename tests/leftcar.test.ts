// The player's car stays where it was left, also in the middle of a lane, and the town drives on.
import { expect, it } from "vitest";
import { bodyOf, createCar } from "../src/game/car.ts";
import { overlap, planCars, stepTraffic } from "../src/game/drive.ts";

it("drives round a car that was left in the lane", () => {
  const base = planCars(120);
  const routes = [...new Set(base.map(({ route }) => route))];
  let [passed, stood, touched, steps] = [0, 0, 0, 0];
  for (let n = 0; n < 4; n++) {
    const cars = planCars(120);
    const route = routes[(n * 5) % routes.length]!;
    const at = cars.find((c) => c.route.path.length === route.path.length)!.route.path.at(route.path.length * (0.15 + n * 0.17));
    const box = bodyOf(createCar(at));
    const near = new Set<number>();
    const waits = new Map<number, number>();
    for (let i = 0; i < 20 * 150; i++) {
      stepTraffic(cars, [], i / 20, 1 / 20, { detours: [box] });
      cars.forEach((car, k) => {
        const far = Math.hypot(car.body.x - box.x, car.body.z - box.z);
        if (far < 9) {
          near.add(k);
          steps++;
          if (overlap(car.body, box)) touched++;
          waits.set(k, car.speed < 0.2 && car.held > 3 ? (waits.get(k) ?? 0) + 1 / 20 : 0);
          stood = Math.max(stood, waits.get(k)!);
        } else if (near.delete(k)) passed++;
      });
    }
  }
  expect(passed).toBeGreaterThan(5);
  expect(stood).toBeLessThan(25);
  expect(touched / Math.max(1, steps)).toBeLessThan(0.01);
}, 60000);
