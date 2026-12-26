// "/play?tune": every number behind the movement, to change while the game runs. For the makers, not for players.
import { useEffect, useRef, useState } from "react";
import { ballOf } from "../game/body.ts";
import { FACTORY, type Tune, TUNE } from "../game/tuning.ts";
import { paceOf } from "../game/walk.ts";
import { live } from "../game/world.ts";

const NAMES = Object.keys(FACTORY) as (keyof Tune)[];
const near = (value: number) => (Math.abs(value) >= 10 ? 0.5 : Math.abs(value) >= 1 ? 0.05 : 0.005);

export default function Tuning() {
  const [, redraw] = useState(0);
  const [open, setOpen] = useState(true);
  const facts = useRef<HTMLPreElement>(null);
  useEffect(() => {
    let frame = 0;
    let worst = 0;
    let [last, ms] = [performance.now(), 16];
    const from: ({ x: number; z: number } | null)[] = [null, null];
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const now = performance.now();
      ms += (now - last - ms) * 0.05;
      last = now;
      const { body, motion, walker } = live;
      // How far the ball of a foot strays while it is on the ground.
      const slip = ([0, 1] as const).map((i) => {
        if (!body.feet[i].down) return void (from[i] = null), 0;
        const at = ballOf(body, i);
        from[i] ??= at;
        return Math.hypot(at.x - from[i].x, at.z - from[i].z) * 100;
      });
      worst = Math.max(worst * 0.999, ...slip);
      if (facts.current)
        facts.current.textContent = `${motion.state.padEnd(7)} ${paceOf(walker).toFixed(2)} m/s   ${(1000 / ms).toFixed(0)} fps\nfeet ${body.feet.map((f) => (f.down ? "down" : " up ")).join(" ")}   slip ${slip.map((s) => s!.toFixed(1)).join(" ")}  worst ${worst.toFixed(1)} cm`;
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <section className="tuning" aria-label="Movement numbers">
      <header>
        <pre ref={facts} />
        <button type="button" onClick={() => setOpen(!open)}>
          {open ? "Hide" : "Numbers"}
        </button>
      </header>
      {open && (
        <>
          <div>
            {NAMES.map((name) => (
              <label key={name} data-changed={TUNE[name] !== FACTORY[name] || undefined}>
                <span>{name}</span>
                <input
                  type="number"
                  step={near(FACTORY[name])}
                  value={TUNE[name]}
                  onChange={(e) => {
                    const value = Number(e.target.value);
                    if (Number.isFinite(value) && (value > 0 || name === "sway")) TUNE[name] = value;
                    redraw((n) => n + 1);
                  }}
                  onKeyDown={(e) => e.stopPropagation()}
                />
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              Object.assign(TUNE, FACTORY);
              redraw((n) => n + 1);
            }}
          >
            Put all back
          </button>
        </>
      )}
    </section>
  );
}
