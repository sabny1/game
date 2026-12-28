import { expect, it, vi } from "vitest";

it("gives everybody the same hour, whenever they come", async () => {
  vi.useFakeTimers({ toFake: ["Date", "performance"] });
  const { TOWN_BEGAN, HOUR_SECONDS, clockText, dayText, dayNow, followTown, hourNow, setBehind, setClock, startClock, townHour } = await import("../src/game/clock.ts");
  // The opening screen has its own afternoon.
  vi.setSystemTime(TOWN_BEGAN + 45 * HOUR_SECONDS * 1000);
  expect(clockText(hourNow())).toBe("16.00");
  startClock();
  // 45 hours after midnight of a Saturday: nine in the evening on Sunday.
  expect(clockText(hourNow())).toBe("21.00");
  expect(dayText(dayNow())).toBe("Sun");
  vi.advanceTimersByTime(HOUR_SECONDS * 500);
  expect(hourNow()).toBeCloseTo(21.5, 3);
  // A mission may have an evening of its own; afterwards the town's time goes on.
  setClock(6);
  expect(hourNow()).toBeCloseTo(6, 3);
  vi.advanceTimersByTime(HOUR_SECONDS * 500);
  expect(hourNow()).toBeCloseTo(6.5, 3);
  // The races of the server do not wait for it.
  expect(townHour()).toBeCloseTo(22, 3);
  followTown();
  expect(hourNow()).toBeCloseTo(22, 3);
  // A device whose clock is a quarter of an hour late.
  setBehind(HOUR_SECONDS * 1000);
  expect(hourNow()).toBeCloseTo(23, 3);
  vi.useRealTimers();
});
