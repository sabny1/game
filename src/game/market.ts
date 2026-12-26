// The Sunday market on Jalan Besar Ijen: from six to ten the road belongs to people on
// foot. Cars leave beforehand and come back afterwards, and stalls go up and down, all of
// it where the player is not looking. Plain data and maths; Life.tsx draws the stalls.
import { marketDay, MARKET_HOURS } from "./clock.ts";
import type { Around } from "./crowd.ts";
import { type Car, park, unpark } from "./drive.ts";
import { forward, planRoutes, type Point } from "./layout.ts";
import type { Obstacle } from "./ride.ts";
import { inMarket, type Market } from "./spots.ts";

/** Hours before the opening at which drivers begin to choose another way. */
const EARLY = 0.3;
let through: Set<number> | undefined;
/** Traffic routes that lead over the closed part. */
export const marketRoutes = () =>
  (through ??= new Set(
    planRoutes().flatMap(({ path }, k) => {
      for (let d = 0; d < path.length; d += 5) if (inMarket(path.spot(d))) return [k];
      return [];
    }),
  ));
/** Whether the road is closed to vehicles, and whether it is about to be. */
export const closing = (day: number, hour: number) => day === 0 && hour >= MARKET_HOURS[0] - EARLY && hour < MARKET_HOURS[1];

export function createMarket({ stalls, gates }: Pick<Market, "stalls" | "gates">) {
  const up = stalls.map(() => false);
  const shut = gates.map(() => false);
  /** What nobody walks through, and what only vehicles cannot pass. */
  const solids: Obstacle[] = [];
  const barriers: Obstacle[] = [];
  const tables: Obstacle[] = stalls.map(({ x, z, facing }) => ({ x: x - Math.sin(facing) * -0.25, z: z - Math.cos(facing) * -0.25, heading: facing, halfWidth: 1.12, halfLength: 0.42 }));
  const away = new Set<Car>();
  let changes = 0;
  return {
    up, shut, solids, barriers,
    /** Goes up when something was built or taken down. */
    get changes() {
      return changes;
    },
    get open() {
      return up.some(Boolean);
    },
    /** `sees` tells what the player looks at. `sudden`: they just got here, so nothing has to be hidden. */
    step(day: number, hour: number, cars: readonly Car[], around: Around, sees: (p: Point, reach: number) => boolean, sudden: boolean) {
      const closed = closing(day, hour);
      const on = marketDay(day, hour);
      const routes = marketRoutes();
      const list = planRoutes();
      for (const car of cars) {
        if (closed && !car.off && routes.has(list.indexOf(car.route)) && (sudden || !sees(car.body, 95) || (on && inMarket(car.body) && car.speed < 0.2 && Math.hypot(car.body.x - around.x, car.body.z - around.z) > 14))) {
          park(car);
          away.add(car);
        } else if (!closed && away.has(car)) {
          const at = car.route.path.at(car.distance);
          if (!car.off || ((sudden || !sees(at, 95)) && Math.hypot(at.x - around.x, at.z - around.z) > 25 && unpark(car, cars))) away.delete(car);
        }
      }
      // Nobody builds a stall while a car is still coming through.
      const empty = !cars.some(({ off, body }) => !off && inMarket(body));
      const change = (states: boolean[], at: readonly Point[], reach: number) =>
        states.forEach((state, k) => {
          const want = on && empty;
          if (state === want || (!sudden && sees(at[k]!, reach))) return;
          states[k] = want;
          changes++;
        });
      const before = changes;
      change(up, stalls, 150);
      change(shut, gates, 150);
      if (changes !== before) {
        barriers.length = solids.length = 0;
        gates.forEach(({ x, z, heading, width }, k) => shut[k] && barriers.push({ x, z, heading: heading + Math.PI / 2, halfWidth: 0.35, halfLength: width / 2 + 0.6 }));
        gates.forEach((gate, k) => shut[k] && barricadesAt(gate).forEach((at) => solids.push({ ...at, halfWidth: 0.8, halfLength: 0.25 })));
        tables.forEach((table, k) => up[k] && solids.push(table));
      }
    },
  };
}

/** Three barriers side by side close a carriageway, with a gap for people. */
export const barricadesAt = ({ x, z, heading, width }: Market["gates"][number]) => {
  const across = forward(heading + Math.PI / 2);
  return [-1, 0, 1].map((k) => ({ x: x + across.x * k * (width / 3), z: z + across.z * k * (width / 3), heading }));
};
