// The phone that every player has: who is in town, coins, houses, and the way to the rest.
import { OjekApp, useOjekBadge } from "../ojek/OjekApp.tsx";
import { NAME as OJEK } from "../ojek/rules.ts";
import { SHOWROOM_NAME, showroomDoor } from "../showroom/place.ts";
import { has, SALE, takeOut, useFleet } from "../game/fleet.ts";
import { useTuning } from "../game/car-parts.ts";
import { say as tell } from "../game/errands.ts";
import { type ReactNode, useEffect, useState } from "react";
import { signOut, useAccount } from "../account/account.ts";
import { contractUrl, txUrl } from "../chain/network.ts";
import { griyaDeployment } from "../config/griya.ts";
import { clockText, dayNow, dayText, hourNow, townHour } from "../game/clock.ts";
import { usePerks } from "../game/perks.ts";
import { isLowPower, live, openMap, setPin, useWorld, whereabouts } from "../game/world.ts";
import { forgetMissions, useMemory } from "../memory/memory.ts";
import { useMissions } from "../missions/store.ts";
import { CHEAPEST, homeOf } from "../online/homes.ts";
import { myName, nameOf, rename } from "../online/names.ts";
import { type App, closePhone, OFFICE, useOpen } from "../online/open.ts";
import { LINES } from "../online/protocol.ts";
import { canTakeBack, collectMission, collectPrize, collectStake, homesOf, join, missionsToCollect, refreshPurse, takeExtra, usePurse, useWaiting } from "../online/purse.ts";
import { isRaceNight, STAKES, untilNight } from "../online/course.ts";
import { HEARS, hush, MOST_VOICES, switchMic, useMic } from "../online/openmic.ts";
import { canAsk } from "../online/race.ts";
import { coinText, EXTRA_COINS, REWARDS, START_COINS } from "../online/rewards.ts";
import { askToRace, nearest, others, say, useOnline } from "../online/town.ts";
import { useUnread } from "../online/phonebook.ts";
import { usePolling } from "../shop/polling.ts";
import { Chat, Contacts, Messages, openChat } from "./Contacts.tsx";
import { fromSite } from "../workshop/place.ts";
import { roundMetres } from "./way.ts";

const quiet = () => {};
/** Draws itself anew every so often, for what changes without anybody telling. */
function useTick(ms: number) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => tick((n) => n + 1), ms);
    return () => clearInterval(timer);
  }, [ms]);
}
const goTo = (spot: { x: number; z: number }, name: string) => {
  setPin({ x: spot.x, z: spot.z, name });
  closePhone();
};

const ICONS: Record<string, ReactNode> = {
  people: <path d="M8.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm7.5 0a3 3 0 1 0 0-6M2 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M17 14.2c2.9.4 5 2.6 5 5.8" />,
  coins: <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z" />,
  houses: <path d="M3 11.5 12 4l9 7.5M5.5 10v10h13V10M10 20v-6h4v6" />,
  missions: <path d="M6 21V4m0 1h11l-2.4 3.8L17 12.500H6" />,
  contacts: <path d="M6.6 3h3l1.600 4.200-2 1.500a12 12 0 0 0 6.100 6.100l1.500-2 4.200 1.600v3a2 2 0 0 1-2.200 2A17.500 17.500 0 0 1 4.600 5.200 2 2 0 0 1 6.600 3Z" />,
  messages: <path d="M4 5h16v11H10l-5 4v-4H4ZM8 9h8M8 12h5" />,
  ojek: <path d="M5 15a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1H5ZM8 10a4 4 0 0 1 8 0M3 16h18M9 20h6" />,
  vehicles: <path d="M3 16v-3.500l2.500-1L8 7h8l2.500 4.500 2.500 1V16M3 16h18M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm10 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM6 11.500h12" />,
  map: <path d="m3 6 6-2.500 6 2.500 6-2.500V18l-6 2.500L9 18l-6 2.500ZM9 3.500V18m6-12v14.500" />,
  workshop: <path d="M14.500 6.500a4.500 4.500 0 0 0 5.800 5.800l-1.800-1.800.8-2.400-2.400.8-1.800-1.800a4.500 4.500 0 0 0-.6-.6ZM14.800 12.200 7 20a2.100 2.100 0 0 1-3-3l7.800-7.800a4.500 4.500 0 0 1 5.700-5.800" />,
  office: <path d="M5 21V4h10v17M15 9h4v12M3 21h18M8 8h4M8 12h4M8 16h4" />,
};
const Icon = ({ name }: { name: string }) => (
  <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {ICONS[name]}
  </svg>
);

function Home() {
  const go = (phone: App) => useOpen.setState({ phone });
  const waiting = useWaiting();
  const unread = useUnread();
  const rides = useOjekBadge();
  const count = useOnline((s) => Object.keys(s.people).length);
  const apps: [string, string, () => void, number?][] = [
    ["people", "People", () => go("people"), count],
    ["contacts", "Phone", () => go("contacts")],
    ["messages", "Messages", () => go("messages"), unread],
    ["coins", "OJIR", () => go("coins"), waiting],
    ["houses", "My houses", () => go("houses")],
    ["ojek", OJEK, () => go("ojek"), rides],
    ["vehicles", "My vehicles", () => go("vehicles")],
    ["missions", "Missions", () => (closePhone(), useMissions.getState().setJournalOpen(true))],
    ["map", "Map", () => (closePhone(), openMap())],
    ["workshop", "Workshop", () => goTo(fromSite(-1, 8), "Bengkel Roda Teduh")],
    ["office", "To the office", () => goTo(OFFICE, OFFICE.name)],
  ];
  return (
    <div className="apps">
      {apps.map(([icon, label, open, mark]) => (
        <button key={icon} type="button" onClick={open} data-app={icon}>
          <i>
            <Icon name={icon} />
            {!!mark && <b>{mark}</b>}
          </i>
          {label}
        </button>
      ))}
    </div>
  );
}

const LINE_TEXT = { off: "Playing alone: no town server is set up", joining: "Connecting to the town", on: "", full: "The town is full right now.", lost: "The town cannot be reached. Trying again." } as const;
function People() {
  useTick(1000);
  const line = useOnline((s) => s.line);
  const waiting = useOnline((s) => s.waiting);
  const me = whereabouts();
  const all = nearest(me.x, me.z);
  const [name, setName] = useState(myName);
  const free = canAsk();
  const mic = useMic();
  const guest = useAccount((s) => s.kind === "guest");
  const [stake, setStake] = useState(0);
  const hour = townHour();
  const night = isRaceNight(hour);
  const coins = guest || !night ? 0 : stake;
  return (
    <>
      <p className="mine">
        You are <b>{nameOf(name)}</b>
        {line === "off" && <button type="button" onClick={() => setName(rename())}>Another name</button>}
      </p>
      {line !== "on" ? (
        <p className="empty">{LINE_TEXT[line]}</p>
      ) : all.length === 0 ? (
        <p className="empty">Nobody else is in town. Send a friend the link of this page and meet at Kedai Mampir.</p>
      ) : (
        <ul>
          {all.map(({ id, name, far, racing, phone, mic: open }) => (
            <li key={id}>
              <div>
                <b>{nameOf(name)}</b>
                <span>{racing ? "In a race" : far < 10 ? "Right beside you" : `${roundMetres(far)} away`}</span>
              </div>
              {open && mic.state === "on" && <button type="button" className="quiet" aria-pressed={mic.hushed.includes(id)} onClick={() => hush(id, !mic.hushed.includes(id))}>{mic.hushed.includes(id) ? "Unmute" : "Mute"}</button>}
              {phone && <button type="button" className="quiet" onClick={() => openChat(phone)}>Chat</button>}
              <button type="button" className="quiet" onClick={() => { const at = others.tracks.get(id)?.now; if (at) goTo(at, nameOf(name)); }}>Go</button>
              <button type="button" className="go" disabled={!free || racing || waiting !== null} onClick={() => askToRace(id, coins)}>
                {waiting === id ? "Asked" : "Race"}
              </button>
            </li>
          ))}
        </ul>
      )}
      {line === "on" && all.length > 0 && night && !guest && (
        <fieldset className="stakes">
          <legend>What each puts aside</legend>
          {STAKES.map((n) => <button key={n} type="button" aria-pressed={stake === n} onClick={() => setStake(n)}>{n === 0 ? "Nothing" : `${n} OJIR`}</button>)}
        </fieldset>
      )}
      {line === "on" && !guest && (
        <div className="mic">
          <button type="button" className={mic.state === "on" ? "go wide" : "quiet wide"} aria-pressed={mic.state === "on"} disabled={mic.state === "asking"} onClick={() => void switchMic(mic.state === "off")}>
            {mic.state === "on" ? "Close the microphone" : mic.state === "asking" ? "Allow the microphone in your browser" : "Open the microphone"}
          </button>
          <p className="small">Talk with everybody within {HEARS} metres who opened theirs too, {MOST_VOICES} people at most. Voices go straight from browser to browser, so those people could find out your internet address.</p>
        </div>
      )}
      {line === "on" && (
        <div className="words" aria-label="Say something">
          {LINES.map((text, i) => <button key={text} type="button" onClick={() => say(i)}>{text}</button>)}
        </div>
      )}
      <p className="small">
        {night
          ? "Race night, until 03.00: down Kayutangan, round the Tugu and home along Majapahit, 1.7 km, each in their own car. One race at a time, on closed streets."
          : `By day a race goes once round Kayutangan, 1.9 km, in the same coupe for both. Race night begins at 20.00, in ${Math.max(1, Math.round(untilNight(hour) * 15))} minutes, with closed streets and stakes.`}
        {" "}Signed in, the winner gets 20 OJIR and the other one 5.
      </p>
    </>
  );
}

const MISSION_NAMES = ["Meeting Pak Darmo", "The warehouse key", "The two guards", "Pak Darmo's engine", "Coffee for Raka", "The night race", "Workshop: racing", "Workshop: restoring", "Workshop: everyday", "First delivery"];
const missionName = (i: number) => MISSION_NAMES[i] ?? "A photo of a landmark";

/** What the chain said to the last step. */
export function Outcome() {
  const { busy, error, done } = usePurse();
  if (busy) return <p className="state" role="status">Writing to Stellar testnet…</p>;
  if (error) return <p className="state" data-bad role="alert">{error}</p>;
  if (done) return <p className="state" role="status">{done.text}: done. <a href={txUrl(done.hash)} target="_blank" rel="noreferrer">See it on Stellar</a></p>;
  return null;
}
function SignIn({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <p>{children}</p>
      <button type="button" className="go" onClick={() => void signOut()}>Sign in</button>
      <p className="small">This takes you back to the start screen.</p>
    </div>
  );
}
/** Only for whoever works on the game, as the Griya contract says. */
function Developer() {
  const developer = usePerks((s) => s.developer);
  const saving = useMemory((s) => s.saving);
  const [step, setStep] = useState<"ask" | "sure" | "done">("ask");
  if (!developer) return null;
  const reset = async () => {
    if (live.duty || live.film) return;
    setStep("done");
    // The saved game first: the missions take over whatever it still says is finished.
    const written = forgetMissions();
    useMissions.getState().reset();
    await written;
  };
  return (
    <section className="developer">
      <b>Developer</b>
      <p className="small">Houses, fuel and food are free, and breath and health stay full. The other car comes with E beside yours.</p>
      {step === "sure" ? (
        <button type="button" className="go wide" onClick={() => void reset()}>Yes, start all missions again</button>
      ) : (
        <button type="button" className="quiet wide" disabled={saving} onClick={() => setStep("sure")}>{saving ? "Saving…" : step === "done" ? "Missions are reset. Do it again" : "Reset missions"}</button>
      )}
    </section>
  );
}
function Coins() {
  const guest = useAccount((s) => s.kind === "guest");
  const { purse, extra, known, prizes, stakes, busy } = usePurse();
  const finished = useMemory((s) => s.missions);
  usePolling(refreshPurse, 12_000, quiet);
  if (guest) return <SignIn>Guests have no purse. Sign in with Google or a Stellar wallet and start with {START_COINS} OJIR.</SignIn>;
  if (!known) return <p className="empty">Asking Stellar testnet…</p>;
  const missions = missionsToCollect(finished, purse);
  return (
    <>
      <p className="balance"><b>{purse ? coinText(purse.coins) : "0"}</b> OJIR</p>
      <Outcome />
      {!purse ? (
        <button type="button" className="go wide" disabled={busy !== null} onClick={() => void join()}>Take your first {START_COINS} OJIR</button>
      ) : !extra && missions.length + prizes.length + stakes.length === 0 ? (
        <p className="empty">Nothing to collect right now. Missions and street races pay OJIR.</p>
      ) : (
        <ul>
          {extra && <li><div><b>A bigger start</b><span>New players begin with {START_COINS} OJIR now, so {EXTRA_COINS} more are yours</span></div><button type="button" className="go" disabled={busy !== null} onClick={() => void takeExtra()}>Collect</button></li>}
          {stakes.map((one) => (
            <li key={one.deal}><div><b>{one.ride ? "Kera Ride" : "Race stake"}</b><span>{one.ride && one.verdict?.to ? `Fare of ${one.coins} OJIR, less 1 percent` : one.verdict?.to ? `You won ${one.coins * 2} OJIR, less 1 percent` : one.verdict || canTakeBack(one) ? `${one.coins} OJIR come back` : `${one.coins} OJIR with the contract`}</span></div>{(one.verdict || canTakeBack(one)) && <button type="button" className="go" disabled={busy !== null} onClick={() => void collectStake(one)}>Collect</button>}</li>
          ))}
          {prizes.map(({ race, coins }, i) => (
            <li key={race}><div><b>Street race</b><span>{coins} OJIR</span></div><button type="button" className="go" disabled={busy !== null || i > 0} onClick={() => void collectPrize()}>Collect</button></li>
          ))}
          {missions.map((i) => (
            <li key={i}><div><b>{missionName(i)}</b><span>{REWARDS[i]} OJIR</span></div><button type="button" className="go" disabled={busy !== null} onClick={() => void collectMission(i)}>Collect</button></li>
          ))}
        </ul>
      )}
      <Developer />
      <p className="small">OJIR is the coin of this game on <a href={contractUrl(griyaDeployment.contractId)} target="_blank" rel="noreferrer">Stellar testnet</a>. It buys houses, has no value outside the game and cannot be sent to others. Clothes and coffee are paid with test USDC.</p>
    </>
  );
}

function Houses() {
  const address = useAccount((s) => s.address);
  const guest = useAccount((s) => s.kind === "guest");
  const { deeds } = usePurse();
  const mine = guest ? [] : homesOf(deeds, address);
  return (
    <>
      {mine.length === 0 ? (
        <p className="empty">You own no house yet. The office beside Kedai Mampir sells them, from {CHEAPEST} OJIR.</p>
      ) : (
        <ul>
          {mine.map((id) => {
            const home = homeOf(id);
            return home && (
              <li key={id}>
                <img src={`/homes/${id}.webp`} alt="" width="72" height="48" loading="lazy" />
                <div><b>{home.title}</b><span>{home.land} m² of land</span></div>
                <button type="button" className="quiet" onClick={() => goTo(home, home.title)}>Go there</button>
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" className="go wide" onClick={() => goTo(OFFICE, OFFICE.name)}>Show the way to the office</button>
      <p className="small">Each deed is an NFT on <a href={contractUrl(griyaDeployment.akteId)} target="_blank" rel="noreferrer">Stellar testnet</a>.</p>
    </>
  );
}

/** What they own, and a way to have it brought: nobody walks across town for their own car. */
function Vehicles() {
  const fleet = useFleet();
  const [note, setNote] = useState<string | null>(null);
  useTuning((s) => s.owned);
  usePerks((s) => s.developer);
  const own = SALE.filter(({ id }) => has(id));
  const papers = usePurse((s) => s.papers);
  const paperOf = new Map([...papers].map(([paper, part]) => [part, paper]));
  const out = [fleet.lentBike ?? fleet.bike, fleet.lentCar ?? fleet.car];
  return (
    <>
      {own.length === 0 ? <p className="empty">You own nothing on wheels yet. Order a ride with Kera Ride, or buy one at {SHOWROOM_NAME}.</p> : (
        <ul>
          {own.map(({ id, part, name, kind, does }) => (
            <li key={id}>
              <div><b>{name}</b><small>{out.includes(id) ? "Out in town" : does}{paperOf.has(part) && `. Paper no. ${paperOf.get(part)}`}</small></div>
              <button type="button" onClick={() => (takeOut(id) ? (closePhone(), tell(`${name} waits at the kerb`)) : setNote(useWorld.getState().mode === "walking" ? "Not during a mission or a race." : `Get off or out first, then call the ${kind === "bike" ? "motorbike" : "car"}.`))}>Bring it here</button>
            </li>
          ))}
        </ul>
      )}
      {note && <p className="empty">{note}</p>}
      <button type="button" className="quiet wide" onClick={() => goTo(showroomDoor(), SHOWROOM_NAME)}>Way to the showroom</button>
      <p className="small">Each paper is an NFT on <a href={contractUrl(griyaDeployment.bpkbId)} target="_blank" rel="noreferrer">Stellar testnet</a>. Whoever holds it owns the vehicle.</p>
    </>
  );
}

const TITLES: Record<Exclude<App, "home">, string> = { people: "People", coins: "OJIR", houses: "My houses", contacts: "Phone", messages: "Messages", chat: "Messages", ojek: OJEK, vehicles: "My vehicles" };
export function Phone() {
  const app = useOpen((s) => s.phone);
  useTick(app ? 5000 : 60_000);
  useEffect(() => {
    if (!app) return;
    const key = (event: KeyboardEvent) => event.code === "Escape" && closePhone();
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [app]);
  if (!app) return null;
  return (
    <aside className="phone" role="dialog" aria-label="Phone">
      <header>
        {app === "home" ? <span>{dayText(dayNow())}</span> : <button type="button" onClick={() => useOpen.setState({ phone: app === "chat" ? "messages" : "home" })} aria-label="Back">‹</button>}
        <b>{app === "home" ? clockText(hourNow()) : TITLES[app]}</b>
        <button type="button" onClick={closePhone} aria-label="Put the phone away">{isLowPower ? "×" : <kbd>P</kbd>}</button>
      </header>
      <div className="screen">{app === "home" ? <Home /> : app === "people" ? <People /> : app === "coins" ? <Coins /> : app === "contacts" ? <Contacts /> : app === "messages" ? <Messages /> : app === "chat" ? <Chat /> : app === "ojek" ? <OjekApp /> : app === "vehicles" ? <Vehicles /> : <Houses />}</div>
    </aside>
  );
}
