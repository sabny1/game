// Small things to do with E besides the two shops that sell for real: filling up, snacks from the
// petrol station, eating at a stall, a night's
// sleep, and picking the other car at home. Play money only; nothing here goes to Stellar.
import { eat, sleep, snack } from "./condition.ts";
import { feel } from "./feel.ts";
import { isDeveloper } from "./perks.ts";
import { keepStock, type Owned, PRICE, rupiah, stock, tankOf } from "./fuel.ts";
import { paysFor } from "./paying.ts";
import { GOODS } from "./goods.ts";
import { consume, fillerOf, hands, hangNozzle, HOSE, HUNG, nearestHung, type Nozzle, plug, showGood, SLOTS, slotSpot, type Taken, takeGood, takeNozzle, type V3 } from "./hands.ts";
import { indoors, onDrive } from "./home.ts";
import { fromStation, martAt, nearestStation, STATION_NAMES, stationNear, STATIONS, toStation } from "./stations.ts";
import { atGateOf } from "../online/gates.ts";
import { insideOffer } from "../online/doors.ts";
import { atBase } from "./bases.ts";
import { mine, takeOut } from "./fleet.ts";
import { atSale } from "../showroom/sale.ts";
import { isBike } from "./vehicles.ts";
import { groundAt } from "./walk.ts";
import { atOffice, OFFICE, openGaragePanel, openOffice } from "../online/open.ts";
import { onApron, SITE } from "../workshop/place.ts";
import { canEnter, getOff, live, setPin, useWorld } from "./world.ts";

const MEAL = 20_000;
/** What the player drives or rides. */
export const ownedNow = (): Owned => (useWorld.getState().mode === "riding" ? live.ride.spec.id : live.car.spec.id);
const vehicleOf = (id: Owned) => (isBike(id) ? live.ride : live.car);

/** What E would do here: what it is called on screen, and the deed. Without a deed it only says how things are. */
export interface Offered { id: string; text: string; run?: () => unknown }
/** A line on screen for a few seconds. */
let hush = 0;
export function say(tip: string) {
  useWorld.setState({ tip });
  clearTimeout(hush);
  hush = window.setTimeout(() => useWorld.setState({ tip: null }), 3500);
}

/** Which of the player's own vehicles a nozzle of this kind fits and reaches. */
function thirsty(kind: "petrol" | "battery", from: V3): Owned | null {
  const near = [live.ride.spec.id, live.car.spec.id].filter((id) => tankOf(id).kind === kind).map((id: Owned) => {
    const { spot } = fillerOf(id, vehicleOf(id), 0);
    return { id, far: Math.hypot(spot[0] - from[0], spot[2] - from[2]) };
  });
  return near.filter(({ far }) => far < HOSE[kind] - 0.9).sort((a, b) => a.far - b.far)[0]?.id ?? null;
}
const FULL = 0.985;

function onWheels(): Offered | null {
  const id = ownedNow();
  const at = vehicleOf(id);
  if (Math.abs(at.speed) > 0.8) return null;
  if (!isBike(id) && onApron(at, 1) && !live.duty) return { id: "tune", text: "Work on the car", run: openGaragePanel };
  if (!stationNear(at, 14)) return null;
  const { kind } = tankOf(id);
  const near = nearestHung({ x: fillerOf(id, at, 0).spot[0], z: fillerOf(id, at, 0).spot[2] }, kind);
  if (near && near.far < HOSE[kind] - 0.9) return stock.left[id] < FULL ? { id: "get-out", text: kind === "petrol" ? "Get out and fill up" : "Get out and charge", run: getOff } : null;
  const other = nearestHung(at, kind === "petrol" ? "battery" : "petrol");
  if (other && other.far < 5) return { id: "wrong", text: kind === "petrol" ? "Only plugs here, no petrol" : "Only petrol here, no plugs" };
  return near && near.far < 16 && stock.left[id] < FULL ? { id: "closer", text: kind === "petrol" ? "Stop beside a pump" : "Park closer to a charger" } : null;
}

function withNozzle(nozzle: Nozzle): Offered | null {
  const { walker } = live;
  const { vehicle } = nozzle;
  const at = vehicleOf(vehicle);
  const floor = groundAt(at);
  const { fist } = fillerOf(vehicle, at, floor);
  const petrol = tankOf(vehicle).kind === "petrol";
  const beside = Math.hypot(fist[0] - walker.x, fist[2] - walker.z) < 1.35;
  if (nozzle.plugged) return beside ? { id: "unplug", text: live.filling ? "Stop, that is enough" : petrol ? "Take the nozzle out" : "Pull out the plug", run: () => ((live.filling = false), plug(nozzle, at, floor, walker, () => {})) } : null;
  if (beside && stock.left[vehicle] < FULL)
    return { id: "plug", text: isDeveloper() ? `${petrol ? "Fill up" : "Charge"}, free` : petrol ? `Fill up, ${rupiah(PRICE.petrol)} a litre` : `Charge, ${rupiah(PRICE.battery)} a kWh`, run: () => paysFor(petrol ? "fill up" : "charge") && plug(nozzle, at, floor, walker, () => void (live.filling = true)) };
  const hung = HUNG.find((h) => h.station === nozzle.station && h.holder === nozzle.holder)!;
  return Math.hypot(hung.at[0] - walker.x, hung.at[2] - walker.z) < 1.4 ? { id: "hang", text: petrol ? "Hang the nozzle up" : "Hang the plug up", run: () => hangNozzle(hung) } : { id: "carry", text: stock.left[vehicle] < FULL ? (petrol ? "Now to the tank" : "Now to the socket") : "Bring it back" };
}

function withGood(good: Taken): Offered | null {
  const { walker } = live;
  const { name, price, drink } = GOODS[good.id];
  const shop = martAt(walker);
  if (good.paid) return { id: "consume", text: drink ? "Drink" : "Eat", run: () => consume(good, (part) => enjoy(good, part)) };
  if (!shop) return null;
  const { x, z } = toStation(shop, walker);
  if (z < -6.7 && z > -8.1 && x > -0.7) {
    const text = `Pay ${rupiah(price)}`;
    if (stock.cash < price) return { id: "poor", text: "Not enough play money" };
    return { id: "pay", text, run: () => paysFor(`buy ${name}`) && showGood(good.id, shop.facing + Math.PI, () => ((good.paid = true), (stock.cash -= price), keepStock(), say(`${name}, paid`))) };
  }
  const slot = SLOTS[good.slot]!;
  const at = fromStation(shop, slot.x, slot.z);
  return Math.hypot(at.x - walker.x, at.z - walker.z) < 1.3 ? { id: "back", text: "Put it back", run: () => takeGood(good.station, good.slot, true) } : { id: "carry", text: "Pay at the till" };
}
/** Half a pack does half its good. */
function enjoy({ id }: Taken, part: number) {
  const { food = 0, drink = 0 } = GOODS[id];
  snack(feel, food * part, drink * part);
}

/** What is in reach right now. */
export function offerNow(): Offered | null {
  const { mode } = useWorld.getState();
  if (live.film || live.board || hands.act) return null;
  if (mode === "riding" || mode === "driving") return onWheels();
  if (mode !== "walking") return null;
  if (useWorld.getState().inside !== null) return insideOffer(goToBed);
  const { walker, sat } = live;
  const { held } = hands;
  if (held && !sat) {
    const offer = held.what === "nozzle" ? withNozzle(held) : withGood(held);
    if (offer) return offer;
  }
  if (sat) {
    const near = (kind: string, reach: number) => live.seats.some((s) => s.kind === kind && s.storey === walker.storey && Math.hypot(s.x - walker.x, s.z - walker.z) < reach);
    if (indoors(walker)) return near("bed", 0.9) ? { id: "sleep", text: "Sleep a while", run: goToBed } : null;
    // Only the stools at the stalls and tables in the street: at the coffee shop one orders for real.
    const hungry = feel.tired > 0.04 || feel.hurt > 0.02 || feel.stamina < 0.95;
    return hungry && Math.hypot(walker.x - SITE.x, walker.z - SITE.z) > 14 && near("stool", 0.9) ? { id: "eat", text: `Eat something, ${rupiah(MEAL)}`, run: haveMeal } : null;
  }
  if (held) return null;
  if (atOffice()) return { id: "office", text: `Go into the ${OFFICE.name}`, run: openOffice };
  const here = stationNear(walker, 16);
  if (here && hands.look >= 0) {
    const { good } = SLOTS[hands.look]!;
    const { name, price } = GOODS[good];
    return { id: "take", text: `Take ${name}, ${rupiah(price)}`, run: () => takeGood(STATIONS.indexOf(here), hands.look) };
  }
  const near = here && nearestHung(walker, here.kind);
  if (near && near.far < 1.4) {
    const id = thirsty(here.kind, near.hung.at);
    if (id && stock.left[id] < FULL) return { id: "nozzle", text: here.kind === "petrol" ? "Take the nozzle" : "Take the plug", run: () => takeNozzle(near.hung, id) };
  }
  const gate = atGateOf();
  if (gate) return gate;
  const sale = atSale();
  if (sale) return sale;
  const base = atBase();
  if (base) return base;
  const cars = mine("car");
  const next = cars[(cars.findIndex(({ id }) => id === live.car.spec.id) + 1) % cars.length];
  return cars.length > 1 && !live.duty && (onDrive(live.car) || isDeveloper()) && canEnter(walker) ? { id: "swap", text: `Take the ${next!.name} instead`, run: () => takeOut(next!.id, { x: live.car.x, z: live.car.z, heading: live.car.heading }) } : null;
}

function haveMeal() {
  if (!paysFor("eat here")) return;
  if (stock.cash < MEAL) return say("Not enough play money");
  stock.cash -= MEAL;
  eat(feel);
  keepStock();
}
function goToBed() {
  useWorld.setState({ sleeping: true });
  setTimeout(() => {
    sleep(feel);
    setTimeout(() => useWorld.setState({ sleeping: false }), 900);
  }, 600);
}
export const runErrand = () => offerNow()?.run?.();

/** What the player looks at on the shelves: the thing closest to the middle of the picture, within a step or two (takeGood walks the rest). */
export function lookAtShelves(eye: V3, way: V3) {
  const { walker } = live;
  const shop = useWorld.getState().mode === "walking" && !hands.held && !hands.act ? martAt(walker) : null;
  hands.look = -1;
  if (!shop) return;
  const station = STATIONS.indexOf(shop);
  const at = toStation(shop, walker);
  let best = Infinity;
  SLOTS.forEach((slot, i) => {
    const [dx, dz] = [slot.x - at.x, slot.z - at.z];
    // From the front only, and not through the shelf.
    const far = Math.hypot(dx, dz);
    if (far > 1.9 || dx * slot.outX + dz * slot.outZ > -0.25 || hands.gone[station]!.has(i)) return;
    const p = slotSpot(station, slot);
    const [x, y, z] = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
    const along = x * way[0] + y * way[1] + z * way[2];
    const off = Math.hypot(x - way[0] * along, y - way[1] * along, z - way[2] * along) + far * 0.12;
    if (along > 0 && off < best) [best, hands.look] = [off, i];
  });
  if (best > 0.75) hands.look = -1;
}

/** The green line leads to the nearest place that has what this vehicle needs. */
export function pinStation() {
  const { kind } = tankOf(ownedNow());
  const { x, z } = nearestStation(useWorld.getState().mode === "driving" ? live.car : live.ride, kind);
  setPin({ x, z, name: STATION_NAMES[kind] });
}
