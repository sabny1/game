// The taxi on top of the picture: an order that comes in, the ride that is on, what they say, what it paid.
import { useEffect } from "react";
import { rupiah } from "../game/fuel.ts";
import { isLowPower, useWorld } from "../game/world.ts";
import { useMissions } from "../missions/store.ts";
import { cancelRide, climb, dropOffer, skipRide, stopDriving, takeOffer, useOjek } from "./play.ts";
import { RIDE_PAY, RIDES_A_DAY } from "./link.ts";
import { NAME, openToday, WISHES } from "./rules.ts";
import { callOff, useHail } from "../online/hail.ts";
import { createBehindFilm } from "./Pillions.tsx";
import { reply, SharedCards } from "./Shared.tsx";
import { board, canBoard, isAsked } from "./shared.ts";
import { createRideFilm } from "./World.tsx";
import "./ojek.css";

export const kilometres = (far: number) => (far < 1000 ? `${Math.round(far / 10) * 10} m` : `${(far / 1000).toFixed(1)} km`);
export const Stars = ({ count }: { count: number }) => (
  <span className="ojek-stars" role="img" aria-label={`${count} of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <svg key={n} viewBox="0 0 24 24" width="20" height="20" data-on={n <= Math.round(count) || undefined} aria-hidden="true"><path d="m12 2.6 2.900 6 6.500.9-4.700 4.600 1.100 6.500L12 17.500l-5.800 3.100 1.100-6.500L2.600 9.500l6.500-.9Z" /></svg>
    ))}
  </span>
);
const getOn = () => (canBoard() ? board(createBehindFilm()) : climb(createRideFilm()));
/** Whatever is on right now, with or without another player. */
const cancel = () => (useHail.getState().ride ? callOff() : useOjek.getState().hire ? cancelRide() : stopDriving());

/** G and X, for whatever is asked right now. Says whether the key was ours. */
function press(code: string): boolean {
  const { offer, act } = useOjek.getState();
  const { filming } = useWorld.getState();
  if (filming) {
    if (code === "KeyX" && useOjek.getState().behind) {
      callOff();
      return true;
    }
    if (code !== "KeyG" || useOjek.getState().hire !== "rides") return false;
    skipRide();
    return true;
  }
  if (useMissions.getState().dialog) return false;
  if (code === "KeyG" || code === "KeyX") if (reply(code === "KeyG")) return true;
  if (offer && code === "KeyG") takeOffer();
  else if (offer && code === "KeyX") dropOffer();
  else if (act && code === "KeyG") getOn();
  else return false;
  return true;
}

export function OjekHud() {
  const { offer, left, sign, line, receipt, hire, act, card, behind } = useOjek();
  useHail();
  const asked = isAsked();
  const aboard = useHail((s) => s.ride?.step === "aboard");
  const talking = useMissions((s) => s.dialog !== null);
  const filming = useWorld((s) => s.filming);
  const walking = useWorld((s) => s.mode === "walking");
  const hidden = useWorld((s) => s.mapOpen || s.settingsOpen || s.travelling || s.away || (s.mode !== "walking" && s.mode !== "riding" && s.mode !== "driving"));
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || (event.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(event.target.tagName))) return;
      const { mapOpen, travelling, away } = useWorld.getState();
      if (mapOpen || travelling || away || !press(event.code)) return;
      event.stopImmediatePropagation();
      event.preventDefault();
    };
    addEventListener("keydown", down, true);
    return () => removeEventListener("keydown", down, true);
  }, []);
  useEffect(() => {
    if (!line) return;
    const timer = setTimeout(() => useOjek.getState().line?.id === line.id && useOjek.setState({ line: null }), 4200);
    return () => clearTimeout(timer);
  }, [line]);
  useEffect(() => {
    if (!receipt) return;
    const timer = setTimeout(() => useOjek.getState().receipt === receipt && useOjek.setState({ receipt: null }), 9000);
    return () => clearTimeout(timer);
  }, [receipt]);

  const coming = receipt?.paid && card && card.owed > 0 && openToday(card, RIDES_A_DAY) > 0;
  const scene = filming && (hire === "climbs" || hire === "rides" || hire === "down" || behind);
  if (hidden || (filming && !scene)) return null;
  return (
    <div className="ms-root ojek">
      <SharedCards />
      {offer && !asked && (
        <section className="ms-run ojek-offer" aria-label="New order">
          <p>{NAME}: new order</p>
          <b>{offer.who.name}</b>
          <span>{WISHES[offer.who.mood]}. To {offer.to.name}</span>
          <span className="ojek-fare">{rupiah(offer.fare)} for {kilometres(offer.metres)}</span>
          <div>
            <button type="button" className="ms-btn ms-btn-main" onClick={takeOffer}>Take it ({left}) {!isLowPower && <kbd>G</kbd>}</button>
            <button type="button" className="ms-btn" onClick={dropOffer}>Skip {!isLowPower && <kbd>X</kbd>}</button>
          </div>
        </section>
      )}
      {sign && !offer && !asked && (
        <section className="ms-run" data-kind="taxi" data-tone={sign.tone || undefined} aria-label={sign.title}>
          <p>{sign.title}</p>
          <b>{sign.big}</b>
          <span>{sign.small}</span>
          {sign.bar !== null && <i><u style={{ transform: `scaleX(${Math.max(0, Math.min(1, sign.bar))})` }} /></i>}
        </section>
      )}
      {receipt && !offer && !sign && !asked && (
        <section className="ms-run ojek-receipt" role="status">
          <p>{receipt.paid ? `${receipt.who} got to ${receipt.to}` : `You are at ${receipt.to}`}</p>
          <b>{receipt.paid ? "+" : "-"}{rupiah(receipt.fare + receipt.tip)}</b>
          {receipt.paid && <Stars count={receipt.stars} />}
          <span>{receipt.tip > 0 && `${rupiah(receipt.tip)} of it is a tip. `}{receipt.words}</span>
          <small>Play money{coming ? `, and ${RIDE_PAY} OJIR to collect` : ""}</small>
        </section>
      )}
      {line && <p key={line.id} className="ojek-line" role="status"><b>{line.who}</b> {line.text}</p>}
      {act && !talking && !filming && (
        <button type="button" className="ms-action" onClick={getOn}>
          <span>{act}</span>
          {!isLowPower && <kbd>G</kbd>}
        </button>
      )}
      {scene && hire === "rides" && (
        <button type="button" className="ms-btn ojek-skip" onClick={skipRide}>Skip the ride {!isLowPower && <kbd>G</kbd>}</button>
      )}
      {scene && behind && aboard && (
        <button type="button" className="ms-btn ojek-skip" onClick={callOff}>Get off here {!isLowPower && <kbd>X</kbd>}</button>
      )}
      {sign && !asked && !filming && (
        <div className="ms-run-ways" data-walking={walking || undefined}>
          <button type="button" className="ms-btn" onClick={cancel}>Cancel ride</button>
        </div>
      )}
    </div>
  );
}
