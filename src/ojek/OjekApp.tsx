// The taxi app in the player's phone: order a ride, or sign up and drive others.
import { useCallback, useMemo, useReducer, useState } from "react";
import { rupiah } from "../game/fuel.ts";
import { closePhone } from "../online/open.ts";
import { useAccount } from "../account/account.ts";
import { useWorld, whereabouts } from "../game/world.ts";
import { kilometres, Stars } from "./Hud.tsx";
import { callOff, useHail } from "../online/hail.ts";
import { usePurse } from "../online/purse.ts";
import { fareOf } from "../online/rides.ts";
import { usePolling } from "../shop/polling.ts";
import { START_COINS } from "../online/rewards.ts";
import { canCollect, pocket, RIDE_PAY, RIDES_A_DAY } from "./link.ts";
import { PLACES, rideLength, standNear } from "./places.ts";
import { cancelRide, collect, order, register, setOnline, untilPaid, useOjek, whyNot } from "./play.ts";
import { fareFor, NAME, openToday, ratingOf } from "./rules.ts";

const Kera = () => (
  <svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true">
    <circle cx="8" cy="23" r="6" fill="#8a5a34" /><circle cx="40" cy="23" r="6" fill="#8a5a34" />
    <path d="M24 6c10 0 16 7 16 17S33 42 24 42 8 33 8 23 14 6 24 6Z" fill="#8a5a34" />
    <path d="M24 19c3-4 11-3 11 4 0 3-1 5-2 6 1 6-4 10-9 10s-10-4-9-10c-1-1-2-3-2-6 0-7 8-8 11-4Z" fill="#f0c99a" />
    <circle cx="19" cy="24" r="2" fill="#1c1814" /><circle cx="29" cy="24" r="2" fill="#1c1814" />
    <path d="M19 33c3 2.500 7 2.500 10 0" fill="none" stroke="#1c1814" strokeWidth="2" strokeLinecap="round" />
    <path d="M7 18C9 6 16 2 24 2s15 4 17 16c-10-4-24-4-34 0Z" fill="#ffb627" />
  </svg>
);

function Ride() {
  const hire = useOjek((s) => s.hire);
  const sign = useOjek((s) => s.sign);
  const ride = useHail((s) => s.ride);
  const [error, setError] = useState<string | null>(null);
  const choices = useMemo(() => {
    const me = whereabouts();
    const from = standNear(me);
    return !from ? [] : PLACES().map((to) => ({ to, metres: rideLength(from, to), fare: fareOf([from.x, from.z], [to.x, to.z]) })).filter(({ metres }) => metres > 150).sort((a, b) => a.metres - b.metres);
  }, []);
  if (ride)
    return (
      <>
        <p className="ojek-state"><b>{sign?.title ?? (ride.role === "rider" ? `${ride.name} can take you` : `A ride for ${ride.name}`)}</b><span>{sign ? `${sign.small}, ${sign.big}` : `${ride.fare} OJIR, close the phone to answer`}</span></p>
        <button type="button" className="quiet wide" onClick={callOff}>Cancel ride</button>
      </>
    );
  if (hire)
    return (
      <>
        <p className="ojek-state"><b>{hire === "searching" ? "Looking for a driver…" : (sign?.title ?? "Your driver")}</b>{hire !== "searching" && sign && <span>{sign.small}, {sign.big}</span>}</p>
        <button type="button" className="quiet wide" onClick={cancelRide}>Cancel ride</button>
      </>
    );
  const why = whyNot(null);
  return (
    <>
      <p className="mine">Where to? You have {rupiah(pocket())}.</p>
      {(error ?? why) && <p className="ojek-error" role="alert">{error ?? why}</p>}
      <ul>
        {choices.map(({ to, metres, fare }) => (
          <li key={to.name}>
            <div><b>{to.name}</b><span>{kilometres(metres)}, {rupiah(fareFor(metres))} or {fare} OJIR</span></div>
            <button type="button" className="go" disabled={why !== null} onClick={() => {
              const problem = order(to);
              setError(problem);
              if (!problem && useOjek.getState().hire) closePhone();
            }}>Order</button>
          </li>
        ))}
      </ul>
      <p className="small">Players who drive are asked first. They are paid in OJIR, which the contract keeps until you arrive, and you say yes before that. If no player comes, a driver of the town takes you for play money.</p>
    </>
  );
}

const quiet = () => {};
/** What the contract still pays for. */
function Coins() {
  const card = useOjek((s) => s.card)!;
  const { purse, known, busy, error } = usePurse();
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const tock = useCallback(async () => tick(), []);
  usePolling(tock, 1000, quiet);
  const left = openToday(card, RIDES_A_DAY);
  const wait = Math.ceil(untilPaid());
  if (!card.owed) return null;
  if (left === 0) return <p className="mine">That was all the OJIR for today. {card.owed} {card.owed === 1 ? "ride waits" : "rides wait"} for tomorrow.</p>;
  if (known && !purse) return <p className="mine">Take your first {START_COINS} OJIR in the OJIR app, then your rides pay {RIDE_PAY} OJIR each.</p>;
  return (
    <>
      <button type="button" className="go wide" disabled={!canCollect() || wait > 0} onClick={() => void collect()}>{busy ? "Asking Stellar…" : wait > 0 ? `Next ${RIDE_PAY} OJIR in ${wait} s` : `Collect ${RIDE_PAY} OJIR`}</button>
      <p className="mine">{card.owed} {card.owed === 1 ? "ride" : "rides"} to collect for.</p>
      {error && <p className="ojek-error" role="alert">{error}</p>}
    </>
  );
}

function Driving() {
  const { card, online } = useOjek();
  const riding = useWorld((s) => s.mode === "riding");
  const joined = usePurse((s) => s.purse !== null);
  if (!card)
    return (
      <>
        <p className="mine">Take people through Malang on your motorbike. Drivers without one borrow it free at a pangkalan.</p>
        <ul className="ojek-rules">
          <li>Stop beside your passenger and wait until they sit.</li>
          <li>Knocks and late arrivals cost stars. Five stars bring a tip.</li>
          <li>Everybody wears a helmet.</li>
        </ul>
        <button type="button" className="go wide" onClick={() => { register(); if (!useOjek.getState().card) closePhone(); }}>Sign up as a driver</button>
        <p className="small">You need to be signed in. Your card stays with your account in this browser.</p>
      </>
    );
  const rating = ratingOf(card);
  return (
    <>
      <div className="ojek-card">
        <Kera />
        <div><b>{card.name}</b><span>{card.plate}</span></div>
        {rating === null ? <em>New driver</em> : <em><Stars count={rating} /> {rating.toFixed(1)}</em>}
        <dl><div><dt>Rides</dt><dd>{card.rides}</dd></div><div><dt>Earned</dt><dd>{rupiah(card.earned)}</dd></div></dl>
      </div>
      <button type="button" role="switch" aria-checked={online} className={`wide ${online ? "quiet" : "go"}`} onClick={() => { setOnline(!online); if (!online) closePhone(); }}>{online ? "Stop taking orders" : "Start taking orders"}</button>
      <p className="mine">{!online ? "You are off duty." : riding ? "Ride around. Orders come to you." : "Get on a motorbike, then orders come in."}</p>
      {!joined && <p className="mine">Players pay in OJIR. Take your first {START_COINS} in the OJIR app, then they can order you too.</p>}
      <Coins />
      <p className="small">Fares and tips of the people of the town are play money for fuel and food. Other players pay in OJIR. Besides that, OJIR comes from the game's contract on Stellar testnet, for up to {RIDES_A_DAY} rides a day.</p>
    </>
  );
}

export function OjekApp() {
  const driver = useOjek((s) => s.card !== null);
  const [tab, setTab] = useState<"ride" | "drive">(driver ? "drive" : "ride");
  const guest = useAccount((s) => s.kind === "guest");
  return (
    <div className="ojek-app">
      <div className="ojek-top"><Kera /><b>{NAME}</b></div>
      <div className="ojek-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "ride"} onClick={() => setTab("ride")}>Ride</button>
        <button type="button" role="tab" aria-selected={tab === "drive"} onClick={() => setTab("drive")}>Drive</button>
      </div>
      {tab === "ride" ? <Ride /> : <Driving />}
      {guest && <p className="small">As a guest you can look around. Ordering and driving need an account.</p>}
    </div>
  );
}
/** For the icon: 1 while a driver waits outside. */
export const useOjekBadge = () => useOjek((s) => (s.hire === "here" ? 1 : 0));
