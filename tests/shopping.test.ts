// A visit to the clothes shop, step by step, without drawing anything.
import { beforeEach, expect, test, vi } from "vitest";
// Guests may buy here too, so nothing in the shop may wait for this answer.
vi.mock("../src/game/paying.ts", () => ({ paysFor: () => false }));
import { describeError } from "../src/chain/calls.ts";
import { hangerAt, inDistro, PLACES, reachFor, toDistro } from "../src/game/distro.ts";
import { hands } from "../src/game/hands.ts";
import * as shopping from "../src/game/shopping.ts";
import { parseLook } from "../src/online/protocol.ts";
import { live, startOut, useWorld } from "../src/game/world.ts";
import { printOf } from "../src/shop/prints.ts";
import { SAMPLE_RACKS, SHOP_RACKS } from "../src/shop/samples.ts";
import { useToko } from "../src/shop/toko.ts";
import { useWardrobe } from "../src/shop/wardrobe.ts";

const { goFitting, props, useShopping } = shopping;
const step = () => useShopping.getState().step;
/** Lets time pass until nobody moves any more. */
function watch(most = 20) {
  for (let t = 0; t < most && useShopping.getState().acting; t += 1 / 30) shopping.stepShopping(1 / 30);
  expect(useShopping.getState().acting).toBe(false);
}
const worn = () => useWardrobe.getState().top;

beforeEach(() => {
  useToko.setState({ products: SHOP_RACKS });
  useWardrobe.setState({ owned: [], top: null, bottom: null });
  startOut();
  useWorld.setState({ mode: "walking" });
});

test("every print has its own colours, and only the prints have one", () => {
  const seen = new Set<string>();
  for (const [index, { kind, colours }] of SHOP_RACKS.entries())
    for (const { rgb } of colours) {
      expect(Boolean(printOf(kind, rgb))).toBe(index >= SAMPLE_RACKS.length);
      expect(seen.has(`${kind} ${rgb}`)).toBe(false);
      seen.add(`${kind} ${rgb}`);
    }
  expect(SHOP_RACKS.at(-1)!.colours.map(({ name }) => name)).toEqual(["White"]);
});

test("other players see the print as well: kind and colour are all that is sent", () => {
  for (const { kind, colours } of SHOP_RACKS.slice(SAMPLE_RACKS.length))
    for (const { rgb } of colours) {
      const look = parseLook(JSON.parse(JSON.stringify({ woman: true, bike: 23, car: 29, paint: null, top: [kind, rgb], bottom: null })));
      expect(look?.top).toEqual([kind, rgb]);
      expect(printOf(look!.top![0] as typeof kind, look!.top![1])).not.toBeNull();
    }
});

test("every product hangs inside the shop, within reach", () => {
  for (let product = 0; product < PLACES; product++) {
    const pieces = shopping.piecesOf(product);
    expect(pieces.length).toBeGreaterThan(0);
    for (let k = 0; k < pieces.length; k++) {
      const at = hangerAt(product, k, pieces.length)!;
      const from = reachFor(product, at);
      expect(Math.hypot(at.x - from.x, at.z - from.z)).toBeLessThan(1.15);
    }
  }
});

test("off the rail, on in front of the mirror, to the till: worn outside only when paid", () => {
  goFitting({ at: "rack", rack: 5 });
  expect(useWorld.getState().mode).toBe("fitting");
  watch();
  expect([step(), props.cloth, props.hanger?.product]).toEqual(["rail", "hand", 5]);
  expect(worn()).toBeNull();
  shopping.tryOn();
  watch();
  expect(step()).toBe("mirror");
  expect(worn()?.rgb).toBe(SHOP_RACKS[5]!.colours[0]!.rgb);
  shopping.choose({ colour: 1 });
  expect(worn()?.rgb).toBe(SHOP_RACKS[5]!.colours[1]!.rgb);
  shopping.toTill();
  expect(worn()).toBeNull();
  watch();
  expect([step(), props.cloth, props.sides, props.hem, props.over]).toEqual(["till", "counter", 1, 1, 1]);
  shopping.leave();
  expect([useWorld.getState().mode, worn(), props.cloth, hands.act]).toEqual(["walking", null, "none", null]);
  expect(inDistro(live.walker)).toBe(true);
});

test("paid for: packed, thanked, and kept on", () => {
  goFitting({ at: "rack", rack: 6 });
  shopping.skip();
  shopping.tryOn();
  shopping.skip();
  shopping.toTill();
  shopping.skip();
  useWardrobe.getState().wear(shopping.chosenGarment()!);
  shopping.sayThanks("done");
  let said = "";
  for (let i = 0; i < 400 && useShopping.getState().acting; i++) {
    shopping.stepShopping(1 / 30);
    said ||= useShopping.getState().says ?? "";
  }
  expect(said).toMatch(/^Thank you for shopping at /);
  expect([step(), props.bag.where, props.cloth]).toEqual(["done", "hand", "none"]);
  shopping.leave();
  expect(worn()?.rgb).toBe(SHOP_RACKS[6]!.colours[0]!.rgb);
  expect(props.bag.where).toBe("none");
});

test("put back, or walked away in the middle of it: the old clothes are on again", () => {
  goFitting({ at: "rack", rack: 0 });
  watch();
  shopping.tryOn();
  watch();
  shopping.putBack();
  expect(worn()).toBeNull();
  watch();
  expect([useWorld.getState().mode, props.hanger]).toEqual(["walking", null]);
  goFitting({ at: "rack", rack: 2 });
  shopping.skip();
  shopping.tryOn();
  shopping.stepShopping(0.1);
  shopping.leave();
  expect([useWorld.getState().mode, worn(), useShopping.getState().acting]).toEqual(["walking", null, false]);
});

test("no network while paying: a sentence people can use, and no wallet address in it", () => {
  const said = describeError(new Error("Account not found: GABC"));
  expect(said).toMatch(/Check the connection/);
  expect(said).not.toContain("GABC");
});

test("a shop with more or fewer products than hangers still works", () => {
  useToko.setState({ products: [...SHOP_RACKS, SAMPLE_RACKS[0]!] });
  goFitting({ at: "mirror" });
  expect(step()).toBe("browse");
  shopping.takeFrom(7);
  watch();
  expect(step()).toBe("mirror");
  shopping.leave();
  useToko.setState({ products: SAMPLE_RACKS });
  goFitting({ at: "rack", rack: 5 });
  expect([step(), useShopping.getState().chosen]).toEqual(["browse", null]);
  expect(Number.isFinite(toDistro(live.walker).x)).toBe(true);
});
