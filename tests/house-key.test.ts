// The deed is the key: nobody gets into the yard of a house except through its gate.
import { beforeEach, expect, it } from "vitest";
import { useAccount } from "../src/account/account.ts";
import type { Point } from "../src/game/layout.ts";
import { clearWay, planWalls } from "../src/game/walk.ts";
import { live } from "../src/game/world.ts";
import { atGateOf, holdsKey } from "../src/online/gates.ts";
import { HOMES } from "../src/online/homes.ts";
import { usePurse } from "../src/online/purse.ts";

const [ME, OTHER] = ["GME", "GOTHER"];
const house = HOMES[0]!;
beforeEach(() => {
  usePurse.setState({ deeds: new Map() });
  useAccount.setState({ address: ME, kind: "wallet" });
  Object.assign(live.walker, { x: house.x, z: house.z });
});

const yardOf = ({ x, z, heading }: (typeof HOMES)[number]): Point => ({ x: x - Math.sin(heading) * 3.1, z: z - Math.cos(heading) * 3.1 });
const STEP = 0.33;
/** Start inside: a closed yard is searched in no time. Walks everywhere from `from`, a third of a metre at a time, up to 70 metres away: the way to `to`, or null if there is none. */
function wayTo(from: Point, to: Point): Point[] | null {
  const walls = planWalls();
  const spot = (i: number, k: number) => ({ x: from.x + i * STEP, z: from.z + k * STEP });
  const came = new Map([["0,0", ""]]);
  const open: [number, number][] = [[0, 0]];
  for (const [i, k] of open) {
    const a = spot(i, k);
    if (Math.hypot(a.x - to.x, a.z - to.z) < 1 && clearWay(a, to, walls, 0.2) === 1) {
      const way: Point[] = [];
      for (let key = `${i},${k}`; key; key = came.get(key)!) way.unshift(spot(...(key.split(",").map(Number) as [number, number])));
      return way;
    }
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const key = `${i + di},${k + dk}`;
      if (came.has(key) || Math.hypot(i + di, k + dk) * STEP > 70 || clearWay(a, spot(i + di, k + dk), walls, 0.2) < 1) continue;
      came.set(key, `${i},${k}`);
      open.push([i + di, k + dk]);
    }
  }
  return null;
}

it("has no way around the gate of any house that is for sale", () => {
  const ways = HOMES.map((home) => ({ home, way: wayTo(yardOf(home), home) })).filter(({ way }) => way);
  expect(ways.map(({ home, way }) => `${home.id} ${Math.round(way!.length * STEP)}m`)).toEqual([]);
}, 60_000);

it("opens a gate for the wallet with the deed, and for nobody else", () => {
  expect(holdsKey(house.id)).toBeNull();
  expect(atGateOf()).toBeNull();
  usePurse.setState({ deeds: new Map([[house.id, { owner: OTHER, name: "Other" } as never]]) });
  expect(atGateOf()).toEqual({ id: "private", text: "This house is private" });
  usePurse.setState({ deeds: new Map([[house.id, { owner: ME, name: "Me" } as never]]) });
  expect(atGateOf()?.id).toBe("gate");
  useAccount.setState({ kind: "guest" });
  expect(atGateOf()?.id).toBe("private");
});
