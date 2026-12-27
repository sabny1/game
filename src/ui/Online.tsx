// What other players bring onto the screen: an invitation, news, and a race while it runs.
import { useEffect, useRef, useState } from "react";
import { useAccount } from "../account/account.ts";
import { isLowPower, useWorld } from "../game/world.ts";
import { nameOf } from "../online/names.ts";
import { openPhone, switchPhone, useOpen } from "../online/open.ts";
import { openGarage } from "../game/car-parts.ts";
import { accountSlot } from "../shop/store.ts";
import { collectPrize, refit, refreshPurse, refreshTown, usePurse, useWaiting } from "../online/purse.ts";
import { backOnTrack, closeResult, giveUpRace, race, useRace } from "../online/race.ts";
import { MOST } from "../online/protocol.ts";
import { answer, tryTown, useOnline } from "../online/town.ts";
import { openBook, useUnread } from "../online/phonebook.ts";
import { usePolling } from "../shop/polling.ts";
import { Garage } from "./Garage.tsx";
import { Office } from "./Office.tsx";
import { CallCard } from "./Contacts.tsx";
import { Outcome, Phone } from "./Phone.tsx";
import "./online.css";

const quiet = () => {};
const typing = (target: EventTarget | null) => target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

export function PhoneButton() {
  const open = useOpen((s) => s.phone !== null);
  const waiting = useWaiting() + useUnread();
  return (
    <button type="button" className="mount phone-key" onClick={switchPhone} aria-expanded={open}>
      Phone{waiting > 0 && <b>{waiting}</b>}
      {!isLowPower && <kbd>P</kbd>}
    </button>
  );
}

/** Before the closed door of a full town: no game until there is room. It asks again by itself. */
function Full() {
  const line = useOnline((s) => s.line);
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (line === "full") setWaiting(true);
    else if (line !== "joining") setWaiting(false);
  }, [line]);
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (waiting) box.current?.showModal();
  }, [waiting]);
  if (!waiting) return null;
  const asking = line === "joining";
  return (
    <dialog ref={box} className="full" aria-labelledby="full" onCancel={(event) => event.preventDefault()} onClose={() => box.current?.showModal()} onKeyDown={(event) => event.stopPropagation()}>
      <h2 id="full">The town is full right now</h2>
      <p><b>{MOST} of {MOST}</b> players are in. You get in as soon as somebody leaves.</p>
      <button type="button" className="go" disabled={asking} onClick={tryTown}>{asking ? "Asking…" : "Try again"}</button>
    </dialog>
  );
}

export function Online() {
  const { asked, news, people } = useOnline();
  const { sign, result } = useRace();
  const filming = useWorld((s) => s.filming);
  const mapOpen = useWorld((s) => s.mapOpen);
  const address = useAccount((s) => s.address);
  const busy = usePurse((s) => s.busy);
  const claimed = usePurse((s) => (result?.prize ? !s.prizes.some((p) => p.race === result.prize!.race) : false));
  usePolling(refreshTown, 20_000, quiet);
  useEffect(() => {
    openBook();
    openGarage(useAccount.getState().kind === "guest" || !address ? null : accountSlot("ngalamverse.garage"));
    refit();
    void refreshPurse().catch(quiet);
  }, [address]);
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || typing(event.target)) return;
      if (event.code === "KeyP") return switchPhone();
      if (event.code === "KeyR" && race.now) return backOnTrack();
      if (!useOnline.getState().asked) return;
      if (event.code === "KeyY") answer(true);
      if (event.code === "KeyN") answer(false);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  // Whoever is on the phone can still hang up during a scene or on the map.
  if (filming || mapOpen) return <div className="online"><CallCard /><Full /></div>;
  return (
    <div className="online">
      <CallCard />
      <Full />
      {asked && (
        <section className="invite" role="alertdialog" aria-label="An invitation">
          <p><b>{nameOf(people[asked.from]?.name ?? -1)}</b> wants to race you round Kayutangan</p>
          <div>
            <button type="button" className="go" onClick={() => answer(true)}>Race{!isLowPower && <kbd>Y</kbd>}</button>
            <button type="button" onClick={() => answer(false)}>Not now{!isLowPower && <kbd>N</kbd>}</button>
          </div>
        </section>
      )}
      {news && !asked && !sign && <p className="news" role="status">{news}</p>}
      {sign && (
        <>
          <section className="race-sign" aria-label={sign.title}>
            <p>{sign.title}</p>
            <b>{sign.big}</b>
            <span>{sign.small}</span>
            <i><u style={{ transform: `scaleX(${sign.bar})` }} /></i>
          </section>
          <div className="race-ways">
            <button type="button" onClick={backOnTrack}>Back to track{!isLowPower && <kbd>R</kbd>}</button>
            <button type="button" onClick={giveUpRace}>Give up</button>
          </div>
        </>
      )}
      {result && (
        <section className="race-result" role="dialog" aria-label={result.title} data-how={result.how}>
          <h3>{result.title}</h3>
          {result.lines.map((line) => <p key={line}>{line}</p>)}
          {result.prize && !claimed && <p>The prize: <b>{result.prize.coins} OJIR</b></p>}
          {result.prize && <Outcome />}
          <div>
            {result.prize && !claimed && <button type="button" className="go" disabled={busy !== null} onClick={() => (usePurse.getState().purse ? void collectPrize() : openPhone("coins"))}>Collect it</button>}
            <button type="button" onClick={closeResult}>{result.prize && !claimed ? "Later" : "Go on"}</button>
          </div>
        </section>
      )}
      <Phone />
      <Office />
      <Garage />
    </div>
  );
}
