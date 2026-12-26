import { useEffect, useState } from "react";
import { isLowPower } from "../game/world.ts";

type Lockable = ScreenOrientation & { lock?(to: "landscape"): Promise<void> };

/** Fills the phone's screen, lying on its side. Phones that do not allow it keep their page as it is. */
export function goWide() {
  if (!isLowPower) return;
  document.documentElement
    .requestFullscreen?.({ navigationUI: "hide" })
    .then(() => (screen.orientation as Lockable).lock?.("landscape"))
    .catch(() => undefined);
}

const upright = "(orientation: portrait) and (max-width: 760px)";

/** Asks for the phone to be turned, once, without insisting. */
export function Upright() {
  const [shown, setShown] = useState(() => isLowPower && matchMedia(upright).matches);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const query = matchMedia(upright);
    const change = () => setShown(isLowPower && query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  if (!shown || settled) return null;
  return (
    <section className="turn" aria-labelledby="turn">
      <svg viewBox="0 0 120 120" width="112" height="112" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <rect x="42" y="14" width="36" height="64" rx="6" opacity="0.4" />
        <rect x="26" y="66" width="68" height="38" rx="6" />
        <path d="M92 22c10 6 14 17 12 29m0 0-8-7m8 7 7-9" />
      </svg>
      <h2 id="turn">Turn your phone sideways</h2>
      <p>You see more of the street, and the controls sit under your thumbs.</p>
      <button type="button" onClick={() => setSettled(true)}>
        Play upright
      </button>
    </section>
  );
}
