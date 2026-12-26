import { describe, expect, it } from "vitest";
import { type Car, createCar, rollCar, stepCar } from "../src/game/car.ts";
import type { Obstacle } from "../src/game/ride.ts";

const idle = { steer: 0, gas: false, brake: false, jump: false };
const roll = (car: Car, controls: Partial<typeof idle>, seconds: number, each?: () => void) => {
  for (let t = 0; t < seconds; t += 0.008) {
    rollCar(car, { ...idle, ...controls }, 0.008);
    each?.();
  }
  return car;
};
const drift = (car: Car) => Math.abs(Math.atan2(car.slide, Math.abs(car.speed)));

describe("the player's car", () => {
  it("pulls away, holds a top speed and brakes to a stop", () => {
    const car = roll(createCar({ x: 0, z: 0, heading: 0 }), { gas: true }, 5);
    expect(car.speed).toBeGreaterThan(22);
    expect(Math.abs(car.x)).toBeLessThan(0.01);
    roll(car, { gas: true }, 60);
    expect(car.speed).toBeLessThan(58);
    const fast = car.speed;
    roll(car, {}, 0.5);
    expect(car.speed).toBeLessThan(fast);
    roll(car, { brake: true }, 5.7);
    expect(car.speed).toBeLessThan(1);
  });

  it("grips in a gentle bend and slides on the handbrake", () => {
    const calm = roll(createCar({ x: 0, z: 0, heading: 0 }), { gas: true }, 3);
    let worst = 0;
    roll(calm, { steer: 0.25 }, 1.5, () => (worst = Math.max(worst, drift(calm))));
    expect(worst).toBeLessThan(0.15);
    // Steering is positive to the right, headings to the left.
    expect(calm.heading).toBeLessThan(-0.1);

    const wild = roll(createCar({ x: 0, z: 0, heading: 0 }), { gas: true }, 3);
    worst = 0;
    roll(wild, { steer: 1, jump: true }, 1, () => (worst = Math.max(worst, drift(wild))));
    expect(worst).toBeGreaterThan(0.3);
    expect(wild.scrub).toBeGreaterThan(0.4);
  });

  it("comes out of a slide by itself, with every number still a number", () => {
    const car = roll(createCar({ x: 0, z: 0, heading: 0 }), { gas: true }, 3);
    roll(car, { steer: 1, jump: true }, 0.8);
    roll(car, {}, 3);
    expect(drift(car)).toBeLessThan(0.1);
    expect(JSON.stringify(car)).not.toContain("null");
  });

  it("does not pass through a wall at full speed", () => {
    // Basuki Rahmat is straight here.
    const car = createCar({ x: 140, z: 517, heading: 1.62 });
    car.speed = 45;
    const wall: Obstacle = { x: 100, z: 518.5, heading: 1.62, halfWidth: 8, halfLength: 0.5 };
    for (let i = 0; i < 180; i++) stepCar(car, { ...idle, gas: true }, [wall], 1 / 60);
    expect(car.x).toBeGreaterThan(100);
    expect(car.hit).toBeGreaterThan(0.3);
  });
});
