// Keeps the books on the player and their vehicles, once in every frame: breath, sweat, fuel,
// the ground underfoot, and what E would do here. Shows nothing by itself.
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { Vector3 } from "three";
import { KIND } from "../chain/toko.ts";
import { STATUS } from "../chain/kedai.ts";
import { useShop } from "../shop/store.ts";
import { inHall } from "./cafe.ts";
import { dayNow } from "./clock.ts";
import { bruise, eat, stepCondition } from "./condition.ts";
import { inDistro } from "./distro.ts";
import { lookAtShelves, offerNow, ownedNow, say } from "./errands.ts";
import { feel } from "./feel.ts";
import { burn, fill, keepStock, POCKET, stock, tankOf } from "./fuel.ts";
import { isDeveloper, neverTired } from "./perks.ts";
import { drop, fillerOf, hands, HOSE, HUNG } from "./hands.ts";
import { indoors, onDrive } from "./home.ts";
import { martAt } from "./stations.ts";
import { roadDistance } from "./layout.ts";
import { inPark } from "./parks.ts";
import { useWardrobe } from "../shop/wardrobe.ts";
import { isBike } from "./vehicles.ts";
import { paceOf } from "./walk.ts";
import { live, useWorld, whereabouts } from "./world.ts";
import { useEffect } from "react";

const WARM: Record<number, number> = { [KIND.Tee]: 1, [KIND.Shirt]: 1.08, [KIND.Sweater]: 1.35 };

const ahead = new Vector3();
/** Hoses only reach so far, and what is not paid for stays in the shop. */
function mindThings() {
  const { held } = hands;
  if (!held) return;
  const { mode } = useWorld.getState();
  if (held.what === "good") {
    if (held.paid || hands.act || (mode === "walking" && martAt(live.walker))) return;
    drop();
    return say("Not paid for, so it stayed in the shop");
  }
  const { at } = HUNG.find((h) => h.station === held.station && h.holder === held.holder)!;
  const end = held.plugged ? fillerOf(held.vehicle, isBike(held.vehicle) ? live.ride : live.car, 0).spot : [live.walker.x, 0, live.walker.z];
  if (Math.hypot(end[0]! - at[0], end[2]! - at[2]) < HOSE[tankOf(held.vehicle).kind] && (mode === "walking" || mode === "counter")) return;
  drop();
  say("The hose went back to its place");
}

export function Needs() {
  const last = useRef({ lift: 0, car: 9, ride: 9, x: 0, z: 0, since: 0, day: -1, look: 0 });
  // A real coffee, once it has been handed over, does as much good as a meal.
  useEffect(() => useShop.subscribe(({ order }, before) => void (order?.status === STATUS.Completed && before.order?.status !== STATUS.Completed && eat(feel))), []);
  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.1);
    const { mode, mapOpen, away, inside, errand } = useWorld.getState();
    if (mode === "title" || mapOpen) return;
    const { walker, controls, car, ride } = live;
    const s = last.current;
    const at = whereabouts();
    const wheels = mode === "riding" || mode === "driving";

    // ---- The ground, looked up a few times a second ----
    if ((s.look -= dt) < 0) {
      s.look = 0.15;
      const roof = !wheels && (indoors(walker) || inHall(walker) || inDistro(walker) || martAt(walker) || away);
      feel.surface = away || roadDistance(at.x, at.z) <= 0 ? "asphalt" : !roof && inPark(at.x, at.z) ? "grass" : "paving";
      feel.wet = roof ? 0 : live.wet;
      // Soaked grass turns to mud where people walk.
      if (feel.surface === "grass" && feel.wet > 0.75) feel.surface = "mud";
      if (!away) {
        const way = camera.getWorldDirection(ahead);
        lookAtShelves([camera.position.x, camera.position.y, camera.position.z], [way.x, way.y, way.z]);
      }
      const next = away && inside === null ? null : offerNow();
      if (next?.text !== errand?.text) useWorld.setState({ errand: next && { id: next.id, text: next.text, does: Boolean(next.run) } });
      mindThings();
    }

    // ---- The body ----
    const speed = mode === "walking" ? paceOf(walker) : 0;
    const quick = speed > 2.2;
    stepCondition(
      feel,
      {
        pace: quick && controls.sprint ? "sprint" : quick ? "run" : speed > 0.3 ? "walk" : "still",
        sitting: Boolean(live.sat), riding: wheels || mode === "counter" || Boolean(live.carried?.done && !live.sat),
        jumped: walker.lift > 0 && s.lift === 0 && walker.rise > 1.5,
        clothes: WARM[useWardrobe.getState().top?.kind ?? KIND.Tee] ?? 1, outside: feel.wet > 0 || live.rain === 0,
      },
      dt,
    );
    s.lift = walker.lift;
    if (mode === "driving" && car.sinceHit < s.car && !car.kerb) bruise(feel, car.hit * 0.8);
    if (mode === "riding" && ride.sinceHit < s.ride) bruise(feel, ride.hit * 1.2);
    [s.car, s.ride] = [car.sinceHit, ride.sinceHit];

    const free = isDeveloper();
    if (free) {
      neverTired(feel);
      stock.cash = Math.max(stock.cash, POCKET);
    }

    // ---- The tanks ----
    const today = dayNow();
    if (s.day !== today) {
      if (s.day >= 0) stock.cash = Math.max(stock.cash, POCKET);
      s.day = today;
    }
    if (wheels) {
      const id = ownedNow();
      const gone = Math.hypot(at.x - s.x, at.z - s.z);
      burn(stock, id, gone < 8 ? gone : 0, dt, live.duty ? 0.05 : 0, (isBike(id) ? live.ride : live.car).spec.tank);
      (mode === "driving" ? car : ride).spent = stock.left[id] <= 0;
    }
    const { held } = hands;
    if (live.filling) {
      if (held?.what !== "nozzle" || !held.plugged) live.filling = false;
      else if (!fill(stock, held.vehicle, dt, free)) {
        live.filling = false;
        keepStock();
        say(stock.left[held.vehicle] > 0.98 ? "Full" : "Your play money is gone");
      } else (isBike(held.vehicle) ? ride : car).spent = false;
    }
    // There is a socket in the garage at home, and it is slow.
    if (tankOf(car.spec.id).kind === "battery" && mode !== "driving" && onDrive(car)) fill(stock, car.spec.id, dt / 5, true);
    [s.x, s.z] = [at.x, at.z];
    if ((s.since += dt) > 5) {
      s.since = 0;
      keepStock();
    }
  });
  return null;
}
