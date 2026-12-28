import { type ReactNode, useEffect, useState } from "react";
import { PLACES, RIDING, SHOP } from "./scenes.ts";
import "./loading.css";

const STAY = 6500;
const SLIDES = [PLACES[0]!, PLACES[1]!, SHOP, PLACES[4]!, RIDING, PLACES[3]!, PLACES[2]!];

const TIPS = {
  keys: [
    "Press Space once to jump, again and again to run.",
    "Press F next to your motorbike or car to get in.",
    "Press M for the whole city, and V to change the view.",
    "Hold Space in a corner to drift your car.",
    "Follow the green sign to the coffee shop.",
    "Changed your mind? Cancel before the shop accepts and you get everything back.",
  ],
  touch: [
    "Push the ring to walk, all the way to run. Drag the picture to look around.",
    "Stand next to your motorbike or car to get in.",
    "Tap the round map to see the whole city.",
    "Hold Drift in a corner to slide your car.",
    "Follow the green sign to the coffee shop.",
    "Changed your mind? Cancel before the shop accepts and you get everything back.",
  ],
};

/**
 * Pictures of the town while the game gets ready, with a tip for each. `progress` runs
 * from 0 to 100. What is passed as `children` stands on top, and the pictures stay for
 * as long as it does, also when the city is `ready`.
 */
export function Loading({ progress, touch = false, ready = false, children }: { progress: number; touch?: boolean; ready?: boolean; children?: ReactNode }) {
  const [turn, setTurn] = useState(0);
  // A graphics card that gives up leaves the game waiting for ever, so say it.
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => setTurn((t) => t + 1), STAY);
    const lost = () => setStuck(true);
    // This event does not bubble, but it can be caught on its way down.
    addEventListener("webglcontextlost", lost, true);
    return () => {
      clearInterval(timer);
      removeEventListener("webglcontextlost", lost, true);
    };
  }, []);

  const at = turn % SLIDES.length;
  const tips = touch ? TIPS.touch : TIPS.keys;
  return (
    <section className="loading-screen" aria-label="Loading Ngalamverse" data-card={children ? true : undefined}>
      {SLIDES.map(({ image, focus }, index) =>
        // This one, the one before it that fades, and the next. Each takes 8 MB once unpacked, which a phone needs for the game.
        (index - at + 1 + SLIDES.length) % SLIDES.length < 3 && (turn > 0 || index < 2) ? (
          <img key={image} src={image} alt="" data-on={index === at || undefined} data-way={index % 2 ? "in" : "out"} style={{ objectPosition: focus }} fetchPriority={index ? "low" : "high"} />
        ) : null,
      )}
      <h1>Ngalamverse</h1>
      {!stuck && children}
      <div className="foot">
        {stuck ? (
          <div role="alert">
            <p>The graphics card stopped answering, so the city cannot open.</p>
            <button type="button" className="main" onClick={() => location.reload()}>
              Load again
            </button>
          </div>
        ) : (
          <p key={turn} className="tip">
            {tips[turn % tips.length]}
          </p>
        )}
        <p className="where">
          <strong>{SLIDES[at]!.name}</strong>
        </p>
      </div>
      {!stuck && (
        <div className="bar">
          <progress max={100} value={ready ? 100 : Math.min(progress, 96)} aria-label="Loading" />
          <span role="status">{ready ? "The city is ready" : progress < 100 ? "Loading the city" : "Opening the streets"}</span>
          <span>Stellar testnet, no real money. Map © OpenStreetMap contributors</span>
        </div>
      )}
    </section>
  );
}
