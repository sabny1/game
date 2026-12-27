import { useProgress } from "@react-three/drei";
import { useEffect, useRef } from "react";
import { useAccount } from "../account/account.ts";
import { Gate, useStep } from "../account/Gate.tsx";
import { Loading } from "../landing/Loading.tsx";
import { goWide } from "./Upright.tsx";
import { holdMouse } from "../game/input.ts";
import type { Spot } from "../game/left.ts";
import { goToCounter, isLowPower, startOut, useWorld } from "../game/world.ts";
import { homeOf } from "../online/homes.ts";
import { homesOf, refreshTown, usePurse } from "../online/purse.ts";

/** So many of their own houses are offered as a place to begin. */
const MOST_HOMES = 3;

const begin = (gate?: Spot) => {
  startOut("town", gate);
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
  // Without an answer from the chain there is still the last place.
  useEffect(() => {
    if (owner) void refreshTown().catch(() => {});
  }, [owner]);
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
        <button type="button" className="main" onClick={() => begin()} autoFocus>
          {homes.length > 0 ? "Start where I left off" : "Start"}
        </button>
        {homes.map(({ id, title, x, z, heading }) => (
          <button key={id} type="button" onClick={() => begin({ x, z, heading })}>
            Start at my house, {title}
          </button>
        ))}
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
