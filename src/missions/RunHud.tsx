// The signs of the mission that is being played, and how it ended. Reads play.ts.
import { useEffect, useRef } from "react";
import { isLowPower, live } from "../game/world.ts";
import { backOnTrack, closeCard, giveUp, play, pull, usePlay } from "./play.ts";
import { offBeat, SHUTTER } from "./run.ts";

/** A ring that closes on every beat. Moved by hand, so that nothing is drawn anew for it. */
function Beat() {
  const ring = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let frame = 0;
    const step = () => {
      frame = requestAnimationFrame(step);
      if (play.now?.kind !== "shutter" || !ring.current) return;
      const off = offBeat(play.now.shutter.clock);
      const far = off < 0 ? -off / (SHUTTER.beat / 2) : 1 - off / (SHUTTER.beat / 2);
      ring.current.style.transform = `scale(${off < 0 ? 1 + far * 1.1 : 1 + (1 - far) * 1.1})`;
      ring.current.style.opacity = String(off < 0 ? 1 - far * 0.55 : 0.25);
      ring.current.toggleAttribute("data-now", Math.abs(off) <= SHUTTER.good);
    };
    step();
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <button type="button" className="ms-beat" onPointerDown={(event) => { event.preventDefault(); pull(); }}>
      <span ref={ring} className="ms-beat-ring" />
      <b>Pull</b>
      {!isLowPower && <kbd>G</kbd>}
    </button>
  );
}

export function RunHud() {
  const { kind, sign, pop, card } = usePlay();
  useEffect(() => {
    if (!pop) return;
    const t = setTimeout(() => usePlay.getState().pop?.id === pop.id && usePlay.setState({ pop: null }), 1300);
    return () => clearTimeout(t);
  }, [pop]);
  return (
    <>
      {sign && (
        <section className="ms-run" data-kind={kind ?? undefined} data-tone={sign.tone || undefined} aria-label={sign.title}>
          <p>{sign.title}</p>
          <b>{sign.big}</b>
          <span>{sign.small}</span>
          {sign.bar !== null && <i><u style={{ transform: `scaleX(${Math.max(0, Math.min(1, sign.bar))})` }} /></i>}
        </section>
      )}
      {pop && <p key={pop.id} className="ms-pop" data-tone={pop.tone || undefined} role="status">{pop.text}</p>}
      {kind === "shutter" && <Beat />}
      {kind && kind !== "shutter" && (
        <div className="ms-run-ways">
          {kind === "race" && <button type="button" className="ms-btn" onClick={backOnTrack}>Back to track {!isLowPower && <kbd>R</kbd>}</button>}
          <button type="button" className="ms-btn" onClick={giveUp}>Give up</button>
        </div>
      )}
      {card && (
        <section className="ms-dialog ms-result" role="dialog" aria-label={card.title} data-won={card.won || undefined}>
          <h3>{card.title}</h3>
          {card.lines.map((line) => <p key={line}>{line}</p>)}
          <div className="ms-tracker-bar">
            {card.again && <button type="button" autoFocus className="ms-btn ms-btn-main" onClick={() => { closeCard(); card.again?.(); }}>Try again</button>}
            <button type="button" className={`ms-btn ${card.again ? "" : "ms-btn-main"}`} onClick={closeCard}>{card.again ? "Later" : "Go on"}</button>
          </div>
        </section>
      )}
    </>
  );
}
/** Whether G belongs to the mission right now. */
export const pulls = () => play.now?.kind === "shutter";
export const races = () => play.now?.kind === "race" && live.film === null;
