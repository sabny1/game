// The property office: every house for sale, what it costs, and who owns the rest. A deed is an
// NFT on Stellar testnet, paid with OJIR.
import { useEffect, useRef, useState } from "react";
import { signOut, useAccount } from "../account/account.ts";
import { contractUrl } from "../chain/network.ts";
import { akte, griyaDeployment } from "../config/griya.ts";
import { usePerks } from "../game/perks.ts";
import { setPin } from "../game/world.ts";
import { type Area, AREAS, type Home, homeOf, HOMES } from "../online/homes.ts";
import { nameOf } from "../online/names.ts";
import { closeOffice, useOpen } from "../online/open.ts";
import { buyHome, join, refreshPurse, usePurse } from "../online/purse.ts";
import { coins, coinText, START_COINS } from "../online/rewards.ts";
import { usePolling } from "../shop/polling.ts";
import { Outcome } from "./Phone.tsx";

const quiet = () => {};
/** The picture that the contract itself draws. */
function Deed({ id }: { id: number }) {
  const [picture, setPicture] = useState<string | null>(null);
  useEffect(() => {
    let here = true;
    setPicture(null);
    akte.tokenUri(id).then((uri) => {
      const text = uri.slice(uri.indexOf(",") + 1);
      const { image } = JSON.parse(uri.includes(";base64,") ? atob(text) : decodeURIComponent(text)) as { image?: string };
      // Only a picture that carries all of itself.
      if (here && image?.startsWith("data:image/svg+xml")) setPicture(image);
    }).catch(() => {});
    return () => void (here = false);
  }, [id]);
  return picture ? <img className="deed" src={picture} alt="The deed, as the contract draws it" /> : null;
}

function Details({ home }: { home: Home }) {
  const { address, kind } = useAccount();
  const { purse, known, deeds, prices, busy } = usePurse();
  const [sure, setSure] = useState(false);
  useEffect(() => setSure(false), [home.id]);
  const deed = deeds.get(home.id);
  const mine = deed && deed.owner === address && kind !== "guest";
  const free = usePerks((s) => s.developer);
  const price = free ? 0n : (prices?.get(home.id) ?? coins(home.price));
  const short = purse ? price - purse.coins : null;
  const waiting = busy !== null;
  return (
    <section className="details">
      {mine ? <Deed id={home.id} /> : <img src={`/homes/${home.id}.webp`} alt={`${home.title}, seen from the street`} width="480" height="300" />}
      <h3>{home.title}</h3>
      <dl>
        <div><dt>Land</dt><dd>{home.land} m²</dd></div>
        <div><dt>House</dt><dd>{home.built} m²</dd></div>
        <div><dt>Floors</dt><dd>{home.floors}</dd></div>
        <div><dt>Price</dt><dd>{free ? "Free for you" : `${coinText(price)} OJIR`}</dd></div>
      </dl>
      <Outcome />
      <div className="ways">
        <button type="button" onClick={() => { setPin({ x: home.x, z: home.z, name: home.title }); closeOffice(); }}>Show me the way</button>
        {mine ? null : deed ? (
          <p>Sold to {nameOf(deed.name)}</p>
        ) : kind === "guest" ? (
          <button type="button" className="main" onClick={() => void signOut()}>Sign in to buy</button>
        ) : !known ? null : !purse ? (
          <button type="button" className="main" disabled={waiting} onClick={() => void join()}>Take your first {START_COINS} OJIR</button>
        ) : short! > 0n ? (
          <p>You need {coinText(short!)} more OJIR</p>
        ) : sure ? (
          <button type="button" className="main" disabled={waiting} onClick={() => void buyHome(home)}>{free ? "Yes, take it" : `Yes, pay ${coinText(price)} OJIR`}</button>
        ) : (
          <button type="button" className="main" disabled={waiting} onClick={() => setSure(true)}>Buy this house</button>
        )}
      </div>
      {mine && <p className="small">This house is yours, and your name hangs at the gate. The deed is NFT number {home.id} of <a href={contractUrl(griyaDeployment.akteId)} target="_blank" rel="noreferrer">this contract</a>.</p>}
    </section>
  );
}

export function Office() {
  const open = useOpen((s) => s.office);
  return open ? <Desk /> : null;
}
function Desk() {
  const box = useRef<HTMLDialogElement>(null);
  const { purse, deeds, prices } = usePurse();
  const guest = useAccount((s) => s.kind === "guest");
  const [area, setArea] = useState<Area | "all" | "reach">("all");
  const [picked, setPicked] = useState(HOMES.at(-1)!.id);
  usePolling(refreshPurse, 12_000, quiet);
  useEffect(() => {
    box.current?.showModal();
  }, []);
  const free = usePerks((s) => s.developer);
  const priceOf = (home: Home) => (free ? 0n : (prices?.get(home.id) ?? coins(home.price)));
  const shown = HOMES.filter((home) => (area === "all" ? true : area === "reach" ? !deeds.has(home.id) && purse !== null && priceOf(home) <= purse.coins : home.area === area));
  return (
    <dialog ref={box} className="office" aria-labelledby="office" onClose={closeOffice} onKeyDown={(event) => event.stopPropagation()}>
      <header>
        <h2 id="office">Kantor Properti</h2>
        <p>{guest ? "Look around as you like. Buying needs an account." : purse ? <><b>{coinText(purse.coins)}</b> OJIR in your purse</> : "Houses in Malang, paid with OJIR"}</p>
        <button type="button" onClick={closeOffice}>Leave</button>
      </header>
      <nav aria-label="Streets">
        <button type="button" aria-pressed={area === "all"} onClick={() => setArea("all")}>All {HOMES.length}</button>
        {purse && <button type="button" aria-pressed={area === "reach"} onClick={() => setArea("reach")}>Within my reach</button>}
        {(Object.keys(AREAS) as Area[]).map((key) => <button key={key} type="button" aria-pressed={area === key} onClick={() => setArea(key)}>{AREAS[key].name}</button>)}
      </nav>
      <div className="desk">
        <ul>
          {shown.map((home) => (
            <li key={home.id}>
              <button type="button" aria-pressed={picked === home.id} onClick={() => setPicked(home.id)} data-sold={deeds.has(home.id) || undefined}>
                <img src={`/homes/${home.id}.webp`} alt="" width="160" height="100" loading="lazy" />
                <b>{home.title}</b>
                <span>{deeds.has(home.id) ? "Sold" : free ? "Free for you" : `${coinText(priceOf(home))} OJIR`}</span>
              </button>
            </li>
          ))}
          {shown.length === 0 && <li className="none">No house costs that little. Missions and street races pay OJIR.</li>}
        </ul>
        <Details home={homeOf(picked)!} />
      </div>
    </dialog>
  );
}
