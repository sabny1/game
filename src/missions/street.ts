// Streets without traffic, for a scene or a race: drivers take another way meanwhile, and
// come back later where nobody is looking.
import { dayNow, hourNow } from "../game/clock.ts";
import { type Car, park, unpark } from "../game/drive.ts";
import { planRoutes, type Point } from "../game/layout.ts";
import { closing, marketRoutes } from "../game/market.ts";
import { live } from "../game/world.ts";

const sent = new Set<Car>();
/** Whoever asks for quiet right now. */
const wishes = new Map<string, (car: Car) => boolean>();

export const askQuiet = (who: string, whom: (car: Car) => boolean) => void wishes.set(who, whom);
export const endQuiet = (who: string) => void wishes.delete(who);
/** Everyone who drives through a circle, now or soon. */
export const around = ({ x, z }: Point, radius: number) => (car: Car) => {
  if (Math.hypot(car.body.x - x, car.body.z - z) < radius) return true;
  for (let d = 0; d < 90; d += 15) {
    const p = car.route.path.spot(car.distance + d);
    if (Math.hypot(p.x - x, p.z - z) < radius) return true;
  }
  return false;
};

/** Call it a few times a second. `eyes` is the camera and where it looks. */
export function keepQuiet(eyes: Point, look: Point) {
  for (const whom of wishes.values())
    for (const car of live.traffic) if (!car.off && whom(car)) {
      park(car);
      sent.add(car);
    }
  if (!sent.size) return;
  const busy = closing(dayNow(), hourNow()) ? marketRoutes() : null;
  let back = 0;
  for (const car of sent) {
    if (!live.traffic.includes(car) || !car.off) {
      sent.delete(car);
      continue;
    }
    const wanted = [...wishes.values()].some((whom) => whom(car));
    const at = car.route.path.spot(car.distance);
    const [dx, dz] = [at.x - eyes.x, at.z - eyes.z];
    const far = Math.hypot(dx, dz);
    // The Sunday market has its own say about its streets.
    if (wanted || back > 3 || busy?.has(planRoutes().indexOf(car.route))) continue;
    if (far > 190 || (far > 35 && dx * look.x + dz * look.z < 0)) {
      if (unpark(car, live.traffic)) {
        sent.delete(car);
        back++;
      }
    }
  }
}

interface Passer extends Point {
  active: boolean;
  heading: number;
  job: { kind: string; way?: 1 | -1 };
}
/** When somebody was last sent back: it takes them a moment to face the other way. */
const turned = new WeakMap<Passer, number>();
/**
 * Keeps passers-by and snack carts out of a scene. `spots` are where its cameras stand. Whoever is near one goes
 * while nobody sees it: in the dark, on a cut (`unseen`), or behind the camera. Who comes closer in full view turns round.
 */
export function keepClear(people: readonly Passer[], release: (person: Passer) => void, spots: readonly Point[], eyes: Point, look: Point, unseen: boolean, reach = 11) {
  for (const person of people) {
    // Those of an event have their own director.
    if (!person.active || person.job.kind === "act") continue;
    if (!spots.some(({ x, z }) => Math.hypot(person.x - x, person.z - z) < reach)) continue;
    const [dx, dz] = [person.x - eyes.x, person.z - eyes.z];
    const far = Math.hypot(dx, dz);
    if (unseen || (dx * look.x + dz * look.z) / Math.max(0.01, far) < 0.45) release(person);
    else if (person.job.way && performance.now() - (turned.get(person) ?? -1e9) > 4000 && -Math.sin(person.heading) * dx - Math.cos(person.heading) * dz < 0) {
      person.job.way = person.job.way > 0 ? -1 : 1;
      turned.set(person, performance.now());
    }
  }
}
