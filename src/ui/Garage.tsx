// Bengkel Roda Teduh works on the player's car: pick a part, see what it does, buy it once.
import { useEffect, useState } from "react";
import { signOut, useAccount } from "../account/account.ts";
import { bikeOut, carOut } from "../game/fleet.ts";
import { fitPart, owns, type Part, PARTS, SLOTS, useTuning } from "../game/car-parts.ts";
import { usePerks } from "../game/perks.ts";
import { closeGarage, useOpen } from "../online/open.ts";
import { buyPart, join, refit, refreshPurse, usePurse } from "../online/purse.ts";
import { coins, coinText, START_COINS } from "../online/rewards.ts";
import { usePolling } from "../shop/polling.ts";
import { Outcome } from "./Phone.tsx";

const quiet = () => {};
export function Garage() {
  const open = useOpen((s) => s.garage);
  return open ? <Shelves /> : null;
}
function Shelves() {
  const { fit, owned } = useTuning();
  const free = usePerks((s) => s.developer);
  const guest = useAccount((s) => s.kind === "guest");
  const { purse, known, busy } = usePurse();
  const [wish, setWish] = useState<Part | null>(null);
  const [onBike, setOnBike] = useState(() => !carOut() && !!bikeOut());
  usePolling(refreshPurse, 12_000, quiet);
  useEffect(() => {
    const key = (event: KeyboardEvent) => event.code === "Escape" && closeGarage();
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  const pick = (part: Part) => {
    if (!owns(owned, part.id)) return setWish(part);
    setWish(null);
    fitPart(part.slot, part.id);
    refit();
  };
  const plain = (slot: Part["slot"]) => {
    setWish(null);
    fitPart(slot, null);
    refit();
  };
  const buying = wish && !owns(owned, wish.id) ? wish : null;
  const short = buying && purse && !free ? coins(buying.price) - purse.coins : 0n;
  return (
    <section className="garage" role="dialog" aria-label="Bengkel Roda Teduh">
      <header>
        <div>
          <h2>Bengkel Roda Teduh</h2>
          <p>{purse ? <><b>{coinText(purse.coins)}</b> OJIR</> : "Parts are paid with OJIR"}</p>
        </div>
        <button type="button" onClick={closeGarage}>Done</button>
      </header>
      <nav aria-label="What to work on">
        {([[false, "Car"], [true, "Motorbike"]] as const).map(([which, label]) => (
          <button key={label} type="button" aria-pressed={onBike === which} onClick={() => { setWish(null); setOnBike(which); }}>{label}</button>
        ))}
      </nav>
      <div className="shelves">
        {SLOTS.filter((s) => !!s.bike === onBike).map(({ slot, name, plain: usual }) => (
          <div key={slot}>
            <h3>{name}</h3>
            <ul>
              <li>
                <button type="button" aria-pressed={!buyingIn(buying, slot) && fit[slot] === undefined} onClick={() => plain(slot)}>
                  <div><b>{usual}</b></div>
                </button>
              </li>
              {PARTS.filter((part) => part.slot === slot).map((part) => (
                <li key={part.id}>
                  <button type="button" aria-pressed={buyingIn(buying, slot) ? buying === part : fit[slot] === part.id} onClick={() => pick(part)}>
                    {part.colour && <i style={{ background: part.colour[1] }} />}
                    <div><b>{part.name}</b>{part.does && <><br /><small>{part.does}</small></>}</div>
                    <span>{fit[slot] === part.id ? "Fitted" : owns(owned, part.id) ? "Yours" : free ? "Free for you" : `${part.price} OJIR`}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <footer>
        <Outcome />
        {buying && (guest ? (
          <button type="button" className="main" onClick={() => void signOut()}>Sign in to buy parts</button>
        ) : !known ? null : !purse ? (
          <button type="button" className="main" disabled={busy !== null} onClick={() => void join()}>Take your first {START_COINS} OJIR</button>
        ) : short > 0n ? (
          <p>You need {coinText(short)} more OJIR. Missions and street races pay.</p>
        ) : (
          <button type="button" className="main" disabled={busy !== null} onClick={() => void buyPart(buying)}>{busy ? "Writing to Stellar testnet…" : free ? `Fit ${buying.name}, free` : `Buy ${buying.name} for ${buying.price} OJIR`}</button>
        ))}
        <p className="fair">Parts stay yours and fit every {onBike ? "motorbike" : "car"} you own. What is borrowed stays as it is.{!onBike && " An electric car has nothing to bore out."}</p>
      </footer>
    </section>
  );
}
const buyingIn = (part: Part | null, slot: Part["slot"]) => part?.slot === slot;
