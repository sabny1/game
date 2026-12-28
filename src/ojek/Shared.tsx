// Rides with other players on top of the picture: their order, the fare for the contract, what it came to.
import { useEffect, useMemo, useReducer } from "react";
import { isLowPower } from "../game/world.ts";
import { answerOffer, callOff, payRide, useHail } from "../online/hail.ts";
import { usePurse } from "../online/purse.ts";
import { byPart } from "../game/fleet.ts";
import { useOnline } from "../online/town.ts";
import { useOjek } from "./play.ts";
import { NAME } from "./rules.ts";
import { isAsked, placeAt } from "./shared.ts";

/** Yes and no to whatever is asked. False when nothing is. */
export function reply(yes: boolean): boolean {
  if (!isAsked()) return false;
  const { offer } = useHail.getState();
  if (offer) answerOffer(yes);
  else if (usePurse.getState().busy) return true;
  else if (yes) void payRide();
  else callOff();
  return true;
}
const Buttons = ({ yes, no, busy = false }: { yes: string; no: string; busy?: boolean }) => (
  <div>
    <button type="button" className="ms-btn ms-btn-main" disabled={busy} onClick={() => reply(true)}>{yes} {!isLowPower && <kbd>G</kbd>}</button>
    <button type="button" className="ms-btn" disabled={busy} onClick={() => reply(false)}>{no} {!isLowPower && <kbd>X</kbd>}</button>
  </div>
);

export function SharedCards() {
  const { offer, ride } = useHail();
  const { busy, error } = usePurse();
  const left = useOjek((s) => s.left);
  const bill = useOjek((s) => s.bill);
  const next = useOjek((s) => s.offer !== null);
  const bike = useOnline((s) => (ride ? s.people[ride.other]?.look.bike : undefined));
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const paying = ride?.step === "pays" && ride.pays === ride.role;
  const to = offer?.to ?? ride?.to;
  const goal = useMemo(() => (to ? placeAt(to) : ""), [to?.[0], to?.[1]]);
  useEffect(() => {
    if (!paying) return;
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [paying]);
  useEffect(() => {
    if (!bill) return;
    const timer = setTimeout(() => useOjek.getState().bill === bill && useOjek.setState({ bill: null }), 10000);
    return () => clearTimeout(timer);
  }, [bill]);
  if (offer)
    return (
      <section className="ms-run ojek-offer" aria-label="New order">
        <p>{NAME}: a player needs a ride</p>
        <b>{offer.name}</b>
        <span>To {goal}</span>
        <span className="ojek-fare">{offer.fare} OJIR from the contract on arrival</span>
        <Buttons yes={`Take it (${left})`} no="Skip" />
      </section>
    );
  if (ride && paying) {
    const seconds = Math.max(0, Math.ceil((ride.until - performance.now()) / 1000));
    const rider = ride.role === "rider";
    return (
      <section className="ms-run ojek-offer" aria-label="The fare">
        <p>{rider ? `${ride.name} can take you${bike ? ` on a ${byPart(bike)?.name}` : ""}` : `${ride.name} put the fare aside`}</p>
        <b>{ride.fare} OJIR</b>
        <span>To {goal}. {rider ? "The contract keeps the fare until you arrive. If the ride is called off, you get it back." : "The contract pays you when you arrive, less 1 percent."}</span>
        {error && !busy && <span className="ojek-bad" role="alert">{error}</span>}
        {busy ? <span role="status">Writing to Stellar testnet…</span> : <Buttons yes={rider ? `Pay (${seconds})` : `Start (${seconds})`} no={rider ? "No, thanks" : "Decline"} />}
      </section>
    );
  }
  // The town's next order takes the same place.
  if (bill && !ride && !next)
    return (
      <section className="ms-run ojek-receipt" role="status">
        <p>{bill.role === "driver" ? `${bill.name} got to ${bill.to}` : `You are at ${bill.to}`}</p>
        <b>{bill.role === "driver" ? "+" : "-"}{bill.fare} OJIR</b>
        <span>{bill.role === "driver" ? "Less 1 percent. Collect it under OJIR on your phone." : `${bill.name} gets the fare from the contract.`}</span>
      </section>
    );
  return null;
}
