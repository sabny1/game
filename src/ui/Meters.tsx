// How the player and their vehicle are doing: fuel or charge on wheels, breath and health on
// foot, and only when there is something to tell. Redrawn from the game without re-rendering React.
import { useEffect, useRef } from "react";
import { ownedNow, pinStation } from "../game/errands.ts";
import { feel } from "../game/feel.ts";
import { LOW, range, rupiah, stock, tankOf } from "../game/fuel.ts";
import { hands } from "../game/hands.ts";
import { isLowPower, live, useWorld } from "../game/world.ts";
import { stationNear } from "../game/stations.ts";

/** A bar, its name and what it says; hidden while there is nothing to say. */
function Bar({ name, at }: { name: string; at: (parts: HTMLElement | null) => void }) {
  return (
    <p ref={at} hidden>
      <span>{name}</span>
      <b />
      <i>
        <u />
      </i>
    </p>
  );
}
function show(row: HTMLElement | null, on: boolean, share = 0, text = "", state = "") {
  if (!row) return;
  if (row.hidden === on) row.hidden = !on;
  if (!on) return;
  const [name, value, bar] = row.children as unknown as [HTMLElement, HTMLElement, HTMLElement];
  if (value.textContent !== text) value.textContent = text;
  (bar.firstElementChild as HTMLElement).style.transform = `scaleX(${Math.max(0, Math.min(1, share)).toFixed(3)})`;
  if (row.dataset.state !== state) row.dataset.state = state;
  return name;
}

export function Meters() {
  const rows = useRef<Record<string, HTMLElement | null>>({});
  const cash = useRef<HTMLParagraphElement>(null);
  const find = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let frame = 0;
    let last = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < 120) return;
      last = now;
      const { mode } = useWorld.getState();
      const wheels = mode === "riding" || mode === "driving";
      const { held } = hands;
      const filling = held?.what === "nozzle" ? held.vehicle : null;
      const id = filling ?? ownedNow();
      const left = stock.left[id];
      const tank = tankOf(id);
      const on = wheels || Boolean(filling);
      const label = show(rows.current.fuel!, on, left, filling ? `${(left * tank.size).toFixed(1)} ${tank.kind === "petrol" ? "litres" : "kWh"}` : `${range(stock, id).toFixed(range(stock, id) < 10 ? 1 : 0)} km`, left <= LOW ? "low" : live.filling ? "filling" : "");
      const name = tank.kind === "petrol" ? "Petrol" : "Battery";
      if (label && label.textContent !== name) label.textContent = name;
      if (find.current) find.current.hidden = !(wheels && left <= LOW);
      show(rows.current.breath!, !wheels && feel.stamina < 0.97, feel.stamina, feel.stamina < 0.2 ? "Catch your breath" : "", feel.stamina < 0.2 ? "low" : "");
      show(rows.current.health!, feel.hurt > 0.04, 1 - feel.hurt, feel.hurt > 0.5 ? "Eat or rest" : "", feel.hurt > 0.5 ? "low" : "");
      show(rows.current.rest!, !wheels && feel.tired > 0.35, 1 - feel.tired, feel.tired > 0.7 ? "Eat, sit or sleep" : "", feel.tired > 0.7 ? "low" : "");
      if (!cash.current) return;
      cash.current.hidden = !(filling || held?.what === "good" || (!wheels && stationNear(live.walker, 14)));
      const text = `${rupiah(stock.cash)} play money`;
      if (!cash.current.hidden && cash.current.textContent !== text) cash.current.textContent = text;
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);
  const at = (name: string) => (row: HTMLElement | null) => void (rows.current[name] = row);
  return (
    <div className="meters">
      <Bar name="Petrol" at={at("fuel")} />
      <button ref={find} type="button" hidden onClick={pinStation}>
        Find a station{!isLowPower && <kbd>G</kbd>}
      </button>
      <Bar name="Stamina" at={at("breath")} />
      <Bar name="Health" at={at("health")} />
      <Bar name="Energy" at={at("rest")} />
      <p ref={cash} className="cash" hidden />
    </div>
  );
}
