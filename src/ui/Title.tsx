import { useProgress } from "@react-three/drei";
import { useEffect, useRef, useState } from "react";
import { useAccount } from "../account/account.ts";
import { Gate, useStep } from "../account/Gate.tsx";
import { Loading } from "../landing/Loading.tsx";
import { goWide } from "./Upright.tsx";
import { holdMouse } from "../game/input.ts";
import type { Spot } from "../game/left.ts";
import { goToCounter, isLowPower, startOut, useWorld } from "../game/world.ts";
import { homeOf, VILLA } from "../online/homes.ts";
import { homesOf, refreshTown, usePurse } from "../online/purse.ts";

/** So many of their own houses are offered as a place to begin. */
const MOST_HOMES = 3;
/** Milliseconds that the start waits to hear from the chain which houses are theirs. */
const PATIENCE = 6000;

const begin = (gate?: Spot, villa = false) => {
  startOut(villa ? "villa" : "town", gate);
  holdMouse();
  goWide();
};

/** Opening screen over the live city. */
export function Title() {
  const ready = useWorld((s) => s.ready);
  // The loader starts over for each batch of files; the bar should not.
  const furthest = useRef(0);
  furthest.current = Math.max(furthest.current, useProgress((s) => s.progress));
  const progress = furthest.current;
  const step = useStep();
  const owner = useAccount((s) => (s.kind === "guest" ? null : s.address));
  const deeds = usePurse((s) => s.deeds);
  const asked = usePurse((s) => s.town);
  const [waited, setWaited] = useState(false);
  // Without an answer from the chain there is still the last place.
  useEffect(() => {
    if (!owner) return;
    void refreshTown().catch(() => {});
    const enough = setTimeout(setWaited, PATIENCE, true);
    return () => clearTimeout(enough);
  }, [owner]);
  const looking = owner !== null && !asked && !waited;
  const homes = homesOf(deeds, owner).slice(0, MOST_HOMES).map((id) => homeOf(id)).filter((home) => home !== undefined);
  if (!ready || step !== "done")
    return (
      <Loading progress={progress} touch={isLowPower} ready={ready}>
        {step !== "done" && <Gate />}
      </Loading>
    );
  return (
    <section className="title" data-ready>
      <h1>Ngalamverse</h1>
      <p>Ride or walk through Malang, stop at the coffee shop, and order at the counter.</p>
      <div className="actions">
        {homes.map(({ id, title, x, z, heading }, i) => (
          <button key={id} type="button" className={i ? undefined : "main"} onClick={() => begin({ x, z, heading }, id === VILLA)} autoFocus={!i}>
            Start at my house, {title}
          </button>
        ))}
        <button type="button" className={homes.length ? undefined : "main"} onClick={() => begin()} disabled={looking} autoFocus={!homes.length}>
          {looking ? "Looking up your house…" : homes.length > 0 ? "Start where I left off" : "Start"}
        </button>
        <button type="button" onClick={goToCounter}>
          Go straight to the shop
        </button>
      </div>
      <p className="fine">
        Runs on the Stellar testnet. No real money moves.
        <br />
        Streets and building outlines ©{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OpenStreetMap contributors
        </a>
      </p>
    </section>
  );
}
