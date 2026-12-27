import { expect, test, vi } from "vitest";
import { keepLeft, readLeft, takeLeft } from "../src/game/left.ts";

const spot = { x: 10, z: -20, heading: 1 };
test("a whole memory of where everything stood comes back", () => {
  expect(readLeft(JSON.stringify({ walker: spot, car: spot, ride: spot }))).toEqual({ walker: spot, car: spot, ride: spot });
});
test("a damaged one is left alone", () => {
  for (const text of [null, "", "{", "[]", JSON.stringify({ walker: spot, car: spot }), JSON.stringify({ walker: spot, car: spot, ride: { ...spot, x: null } }), JSON.stringify({ walker: spot, car: spot, ride: { ...spot, z: 1e9 } })]) expect(readLeft(text)).toBeNull();
});
test("every account has its own place", () => {
  const kept = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) });
  keepLeft("GA", { walker: spot, car: spot, ride: spot });
  expect(takeLeft("GA")?.walker).toEqual(spot);
  expect(takeLeft("GB")).toBeNull();
  vi.unstubAllGlobals();
});
