import { describe, expect, it } from "vitest";
import { bruise, eat, sleep, snack, stepCondition, vigour, type Doing } from "../src/game/condition.ts";
import { createFeel } from "../src/game/feel.ts";
import { burn, createStock, fill, POCKET, PRICE, range, readStock, rupiah, tankOf } from "../src/game/fuel.ts";
import { heatAt, planShowers, WEEK } from "../src/game/weather.ts";

const doing: Doing = { pace: "still", sitting: false, riding: false, jumped: false, clothes: 1, outside: true };
const live = (feel: ReturnType<typeof createFeel>, how: Partial<Doing>, seconds: number, dt = 0.1) => {
  for (let t = 0; t < seconds; t += dt) stepCondition(feel, { ...doing, ...how }, dt);
};

describe("fuel", () => {
  it("runs out by driving, never below what a mission keeps", () => {
    const stock = createStock();
    const far = range(stock, "coupe");
    expect(far).toBeGreaterThan(5);
    burn(stock, "coupe", far * 1000, 0);
    expect(stock.left.coupe).toBeCloseTo(0);
    stock.left.coupe = 0.06;
    burn(stock, "coupe", 50_000, 60, 0.05);
    expect(stock.left.coupe).toBe(0.05);
    // What was already lower stays there.
    stock.left.coupe = 0.02;
    burn(stock, "coupe", 1000, 0, 0.05);
    expect(stock.left.coupe).toBe(0.02);
  });
  it("costs what the board says, stops when full or when the money is gone", () => {
    const stock = createStock();
    stock.left.twin = 0;
    let paid = 0;
    for (let k = 0; k < 6000; k++) paid += fill(stock, "twin", 0.05);
    expect(stock.left.twin).toBeCloseTo(1);
    expect(paid).toBeCloseTo(tankOf("twin").size * PRICE.petrol, -1);
    expect(stock.cash).toBeCloseTo(POCKET - paid, -1);
    expect(fill(stock, "twin", 1)).toBe(0);
    Object.assign(stock, { cash: 20_000 });
    stock.left.coupe = 0;
    for (let k = 0; k < 6000; k++) fill(stock, "coupe", 0.05);
    expect(stock.left.coupe * tankOf("coupe").size).toBeCloseTo(2, 1);
    expect(stock.cash).toBeCloseTo(0);
  });
  it("ignores a damaged memory", () => {
    for (const text of [null, "", "{", "[]", '{"left":{"coupe":7,"twin":"x"},"cash":-4,"car":"tank"}']) expect(readStock(text)).toEqual(createStock());
    expect(readStock('{"left":{"coupe":0.25},"cash":1000,"car":"volt"}')).toMatchObject({ left: { coupe: 0.25, volt: 0.8 }, cash: 1000, car: "volt" });
    expect(rupiah(1234567)).toBe("Rp 1.234.600");
  });
});

describe("the body", () => {
  it("gets out of breath slowly and never stops running", () => {
    const feel = createFeel();
    live(feel, { pace: "sprint" }, 40);
    expect(feel.stamina).toBeGreaterThan(0.35);
    expect(feel.stamina).toBeLessThan(0.65);
    live(feel, { pace: "sprint" }, 400);
    expect(feel.stamina).toBe(0);
    Object.assign(feel, { tired: 1, hurt: 1 });
    expect(vigour(feel)).toBeGreaterThanOrEqual(0.8);
    const sitting = createFeel();
    sitting.stamina = 0;
    live(sitting, { sitting: true }, 20);
    expect(sitting.stamina).toBeGreaterThan(0.9);
  });
  it("sweats with work and heat, and dries again", () => {
    const [day, night] = [createFeel(), createFeel()];
    Object.assign(day, { heat: 31 });
    Object.assign(night, { heat: 18 });
    live(day, { pace: "sprint" }, 90);
    live(night, { pace: "sprint" }, 90);
    expect(day.sweat).toBeGreaterThan(night.sweat + 0.2);
    const wet = day.sweat;
    live(day, {}, 10);
    expect(day.sweat).toBeGreaterThan(wet * 0.8);
    Object.assign(day, { heat: 20 });
    live(day, {}, 500);
    expect(day.sweat).toBeLessThan(0.05);
  });
  it("mends with food, drink and sleep, never past full", () => {
    const feel = Object.assign(createFeel(), { tired: 0.6, hurt: 0.6, stamina: 0.2, sweat: 0.6 });
    snack(feel, 0.3, 0);
    expect(feel.hurt).toBeLessThan(0.6);
    snack(feel, 0, 1);
    expect(feel.stamina).toBeGreaterThan(0.7);
    expect(feel.sweat).toBeLessThan(0.6);
    eat(feel);
    expect(feel.tired).toBeLessThan(0.3);
    sleep(feel);
    expect(feel).toMatchObject({ stamina: 1, tired: 0, hurt: 0, sweat: 0 });
    bruise(feel, 0.2);
    expect(feel.hurt).toBe(0);
    for (let k = 0; k < 20; k++) bruise(feel, 1);
    expect(feel.hurt).toBeLessThanOrEqual(0.8);
  });
});

describe("the weather", () => {
  it("rains at most twice in a week, in every kind", () => {
    const kinds = new Set<string>();
    for (let week = 0; week < 200; week++) {
      const showers = planShowers(week, 5);
      expect(showers.length).toBeLessThanOrEqual(2);
      for (const { from, long, hard, storm } of showers) {
        expect(from).toBeGreaterThanOrEqual(0);
        expect(from + long).toBeLessThan(WEEK + 1);
        kinds.add(storm ? "storm" : String(hard));
      }
    }
    expect(kinds.size).toBe(3);
  });
  it("is warmest after noon and cooler in the rain", () => {
    expect(heatAt(14)).toBeGreaterThan(heatAt(4) + 5);
    expect(heatAt(14, 1, 1)).toBeLessThan(heatAt(14) - 2);
  });
});
