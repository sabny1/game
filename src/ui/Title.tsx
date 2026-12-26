import { useProgress } from "@react-three/drei";
import { useRef } from "react";
import { Gate, useStep } from "../account/Gate.tsx";
import { Loading } from "../landing/Loading.tsx";
import { goWide } from "./Upright.tsx";
import { holdMouse } from "../game/input.ts";
import { goToCounter, isLowPower, startOut, useWorld } from "../game/world.ts";

const begin = () => {
  startOut();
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
  if (!ready || step !== "done")
    return (
      <Loading progress={progress} touch={isLowPower} ready={ready}>
        {step !== "done" && <Gate />}
      </Loading>
    );
  return (
    <section className="title" data-ready>
      <h1>Mampir</h1>
      <p>Ride or walk through Malang, stop at the coffee shop, and order at the counter.</p>
      <div className="actions">
        <button type="button" className="main" onClick={begin} autoFocus>
          Start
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
