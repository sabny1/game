// One vehicle of the showroom: what it can do, what it costs, and buying it with OJIR.
import { useEffect, useState } from "react";
import { signOut, useAccount } from "../account/account.ts";
import { useTuning } from "../game/car-parts.ts";
import { say } from "../game/errands.ts";
import { bikeOut, carOut, has, SALE, saleOf, useFleet } from "../game/fleet.ts";
import { usePerks } from "../game/perks.ts";
import type { VehicleId } from "../game/vehicles.ts";
import { buyVehicle, join, refreshPurse, usePurse } from "../online/purse.ts";
import { coins, coinText, START_COINS } from "../online/rewards.ts";
import { usePolling } from "../shop/polling.ts";
import { Outcome } from "../ui/Phone.tsx";
import { SHOWROOM_NAME } from "./place.ts";
import { atDoor, bringOut, closeSale, figuresOf, pickUp, SHOWN, turnTo, useSale } from "./sale.ts";
import "./showroom.css";

const quiet = () => {};
export function SalePanel() {
  const id = useSale((s) => s.id);
  return id && <Sheet id={id} />;
}

function Sheet({ id }: { id: VehicleId }) {
  const one = saleOf(id);
  const free = usePerks((s) => s.developer);
  const guest = useAccount((s) => s.kind === "guest");
  const { purse, known, busy } = usePurse();
  // What they own, and what is out on the street, may change while this is open.
  useTuning((s) => s.owned);
  useFleet();
  const [stuck, setStuck] = useState(false);
  usePolling(refreshPurse, 12_000, quiet);
  useEffect(() => {
    usePurse.setState({ error: null, done: null });
    setStuck(false);
  }, [id]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.target instanceof Element && event.target.closest("dialog, input")) return;
      if (event.code === "Escape") closeSale();
      else if (event.code === "ArrowLeft" || event.code === "KeyA") turnTo(-1);
      else if (event.code === "ArrowRight" || event.code === "KeyD") turnTo(1);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  const { power, top, range, rain, sprint, bends } = figuresOf(id);
  const kin = SALE.filter(({ kind }) => kind === one.kind).map((other) => figuresOf(other.id));
  const share = (of: "power" | "top") => figuresOf(id)[of] / Math.max(...kin.map((figures) => figures[of]));
  const yours = has(id);
  const out = (one.kind === "bike" ? bikeOut() : carOut()) === id;
  const short = purse && !free ? coins(one.price) - purse.coins : 0n;
  const place = SHOWN.findIndex((shown) => shown.one.id === id) + 1;
  const fetch = () => {
    if (!bringOut(id)) return setStuck(true);
    closeSale();
    say(`Your ${one.name} waits outside the door`);
  };

  return (
    <section className="sale" role="dialog" aria-label={`${one.name}, ${SHOWROOM_NAME}`}>
      <header>
        <p>{purse ? <><b>{coinText(purse.coins)}</b> OJIR in your wallet</> : SHOWROOM_NAME}</p>
        <button type="button" onClick={closeSale}>Close</button>
      </header>
      <div className="about">
        <h2>{one.name}</h2>
        <p>{one.does}.</p>
        <dl>
          <div><dt>Power</dt><dd>{power} hp</dd><i aria-hidden="true"><u style={{ transform: `scaleX(${share("power")})` }} /></i></div>
          <div><dt>Top speed</dt><dd>{top} km/h</dd><i aria-hidden="true"><u style={{ transform: `scaleX(${share("top")})` }} /></i></div>
          <div><dt>0 to 60 km/h</dt><dd>{sprint.toFixed(1)} s</dd></div>
          <div><dt>In bends</dt><dd>{bends}</dd></div>
          <div><dt>On wet roads</dt><dd>{rain}</dd></div>
          <div><dt>{id === "volt" ? "Full battery" : "Full tank"}</dt><dd>about {range} km</dd></div>
        </dl>
      </div>
      <nav aria-label="Other vehicles">
        <button type="button" aria-label="The one before" onClick={() => turnTo(-1)}>‹</button>
        <span>{place} of {SHOWN.length}</span>
        <button type="button" aria-label="The next one" onClick={() => turnTo(1)}>›</button>
      </nav>
      <footer>
        <p className="price"><b>{yours && !free ? "Yours" : free ? "Free for you" : `${one.price} OJIR`}</b></p>
        <Outcome />
        {stuck && <p role="alert">Not now. Finish your mission first.</p>}
        {yours ? (
          out ? <p>{atDoor(one.kind) ? "It waits at the kerb, right outside the door." : "It is out in town. Look for its dot on the round map."}</p> : <button type="button" className="main" onClick={fetch}>Bring it to the door</button>
        ) : guest ? (
          <>
            <p className="aside">You are playing as a guest. Look as long as you like.</p>
            <button type="button" className="main" onClick={() => void signOut()}>Sign in to buy</button>
          </>
        ) : !known ? (
          <p>Reading your wallet…</p>
        ) : !purse ? (
          <button type="button" className="main" disabled={busy !== null} onClick={() => void join()}>Take your first {START_COINS} OJIR</button>
        ) : short > 0n ? (
          <p>You need {coinText(short)} more OJIR. Missions, rides for passengers and street races pay.</p>
        ) : (
          <button type="button" className="main" disabled={busy !== null} onClick={() => void buyVehicle(id, pickUp(one.kind))}>{busy ? "Writing to Stellar testnet…" : `Buy for ${one.price} OJIR`}</button>
        )}
      </footer>
    </section>
  );
}
