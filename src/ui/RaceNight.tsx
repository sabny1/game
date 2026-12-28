// Race nights on the screen: the stake to put aside, the turn in the line, and for everybody else
// that the streets are about to close, with a way to go and watch.
import { useEffect, useState } from "react";
import { watchRace } from "../online/arena.ts";
import { putAside, usePurse } from "../online/purse.ts";
import { useRace } from "../online/race.ts";
import { myId, nameOfPlayer, quitRace, sayPaid, tell, useOnline } from "../online/town.ts";
import { Outcome } from "./Phone.tsx";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
function useSecond(on: boolean) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(timer);
  }, [on]);
}

/** Their part of the stake. Nothing is taken before this yes. */
function StakeCard() {
  const stake = useRace((s) => s.stake);
  const busy = usePurse((s) => s.busy);
  const [done, setDone] = useState("");
  useSecond(stake !== null);
  if (!stake) return null;
  const left = Math.max(0, (stake.until - performance.now()) / 1000);
  const pay = async () => {
    if (!(await putAside(stake))) return;
    setDone(stake.deal);
    sayPaid(stake.deal);
  };
  const paid = done === stake.deal;
  return (
    <section className="invite stake" role="alertdialog" aria-label="Your stake">
      {paid ? (
        <p>Your <b>{stake.coins} OJIR</b> are put aside. Waiting for {stake.name}.</p>
      ) : (
        <p>Put <b>{stake.coins} OJIR</b> aside to race {stake.name}? The winner gets both stakes, less 1 percent. Leaving after the start counts as losing. <b>{clock(left)}</b></p>
      )}
      {!paid && <Outcome />}
      <div>
        {!paid && <button type="button" className="go" disabled={busy !== null} onClick={() => void pay()}>Put it aside</button>}
        <button type="button" disabled={busy !== null} onClick={quitRace}>Call it off</button>
      </div>
    </section>
  );
}

/** How long a card about the night stays before it shrinks. */
const LONG = 14_000;
export function RaceNight() {
  const arena = useOnline((s) => s.arena);
  const asked = useOnline((s) => s.asked);
  const { sign, before, stake, result } = useRace();
  const [away, setAway] = useState(0);
  const [since, setSince] = useState(0);
  useSecond(arena !== null);
  useEffect(() => setSince(performance.now()), [arena?.start]);
  if (stake) return <StakeCard />;
  if (sign || result || asked) return null;
  if (!arena) return null;
  const mine = arena.a === myId() || arena.b === myId();
  const wait = (arena.start - performance.now()) / 1000;
  const [a, b] = [nameOfPlayer(arena.a), nameOfPlayer(arena.b)];
  if (before !== null && !mine) return <section className="night small" role="status"><p>You are number {before} in line for the streets. <b>{a}</b> and <b>{b}</b> race {wait > 0 ? `in ${clock(wait)}` : "now"}.</p></section>;
  if (mine)
    return wait > 0 ? (
      <section className="night" role="status">
        <p>You race <b>{arena.a === myId() ? b : a}</b> in <b className="count">{clock(wait)}</b>. Stay out of shops and missions: you are brought to the line, in your own car.</p>
        <div><button type="button" onClick={quitRace}>Call it off</button></div>
      </section>
    ) : null;
  if (away === arena.start || (wait <= 0 && performance.now() - since > LONG && performance.now() - arena.start > LONG)) return null;
  return (
    <section className="night" role="status" data-on={wait <= 0 || undefined}>
      {wait > 0 ? (
        <p>Night race in <b className="count">{clock(wait)}</b><span><b>{a}</b> against <b>{b}</b>{arena.stake > 0 && ` for ${arena.stake * 2} OJIR`}. Kayutangan, Kahuripan, Tugu and Majapahit close.</span></p>
      ) : (
        <p>The streets are in use<span><b>{a}</b> against <b>{b}</b>. They open again after the race.</span></p>
      )}
      <div>
        <button type="button" className="go" onClick={() => (watchRace(), setAway(arena.start))}>Watch</button>
        <button type="button" onClick={() => (setAway(arena.start), tell("Go round by another street until the race is over"))}>Not now</button>
      </div>
    </section>
  );
}
